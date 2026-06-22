import { describe, expect, test } from 'bun:test';
import { z } from 'zod';
import { ADVISOR_DISCLAIMER } from '@/constants/advisor';
import { AiService, stripPiiForAi, type AIProvider, type AiJsonRequest } from '@/lib/ai';
import {
  calculateGoalMetrics,
  detectDeterministicInsights,
  parseThreeSectionAnswer,
  runWhatIfSimulation,
  sanitizeInternalHref,
} from '@/modules/advisor/calculations';
import {
  chatRequestSchema,
  createGoalSchema,
  whatIfSimulationSchema,
} from '@/modules/advisor/schema';

describe('Advisor PII Sanitization & Internal Deep Links', () => {
  test('strips emails, UPI IDs, PAN, phone/account numbers, and JWTs while preserving short amounts', () => {
    const raw =
      'Paid 4500 via rahul.sharma@okaxis and john.doe@gmail.com, phone +91 98765 43210, PAN ABCDE1234F, Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTYifQ.abcdefghijklmnop';
    const cleaned = stripPiiForAi(raw);
    expect(cleaned).toContain('4500');
    expect(cleaned).not.toContain('john.doe@gmail.com');
    expect(cleaned).not.toContain('rahul.sharma@okaxis');
    expect(cleaned).not.toContain('98765 43210');
    expect(cleaned).not.toContain('ABCDE1234F');
    expect(cleaned).not.toContain('eyJhbGci');
  });

  test('validates safe internal deep links and rejects external or script URLs', () => {
    expect(sanitizeInternalHref('/budgets?category=Food')).toBe('/budgets?category=Food');
    expect(sanitizeInternalHref('/advisor?tab=goals')).toBe('/advisor?tab=goals');
    expect(sanitizeInternalHref('https://evil.example/phish')).toBeNull();
    expect(sanitizeInternalHref('//evil.example')).toBeNull();
    expect(sanitizeInternalHref('javascript:alert(1)')).toBeNull();
  });

  test('parses 3-section WHAT / WHY / WHERE markdown and extracts validated links', () => {
    const md = [
      '## WHAT',
      'Set a monthly Food cap of ₹8,000 and pause unused subscriptions.',
      '## WHY',
      'Food reached 94% of budget while recurring bills equal 15% of spending.',
      '## WHERE',
      '- [Set a budget for Food](/budgets?category=Food)',
      '- [Malicious Link](https://attacker.test)',
      '- [Audit Subscriptions](/expenses?tab=subscriptions)',
      ADVISOR_DISCLAIMER,
    ].join('\n');

    const parsed = parseThreeSectionAnswer(md);
    expect(parsed.what).toContain('Food cap');
    expect(parsed.why).toContain('94%');
    expect(parsed.where).toHaveLength(2);
    expect(parsed.where[0]?.href).toBe('/budgets?category=Food');
    expect(parsed.where[0]?.module).toBe('Budgets');
    expect(parsed.where[1]?.href).toBe('/expenses?tab=subscriptions');
  });
});

describe('Advisor Deterministic Calculations', () => {
  test('computes goal progress, remaining minor units, and required monthly savings', () => {
    const now = new Date('2026-01-01T00:00:00.000Z');
    const deadline = new Date('2026-11-01T00:00:00.000Z'); // ~10 months
    const metrics = calculateGoalMetrics({
      targetMinor: 200_000_00,
      effectiveCurrentMinor: 50_000_00,
      monthlyContributionMinor: 16_000_00,
      deadline,
      now,
    });

    expect(metrics.remainingMinor).toBe(150_000_00);
    expect(metrics.progressPercent).toBe(25);
    expect(metrics.monthsRemaining).toBe(10);
    expect(metrics.requiredMonthlyMinor).toBe(15_000_00);
    expect(metrics.onTrack).toBe(true);
  });

  test('runs SIP wealth and loan prepayment what-if simulations deterministically in integer minor units', () => {
    const sip = runWhatIfSimulation({
      scenario: 'sip_wealth',
      currency: 'INR',
      initialAmountMinor: 100_000_00,
      monthlyAmountMinor: 10_000_00,
      annualRatePercent: 12,
      years: 5,
      annualStepUpPercent: 0,
      baselineMonthlyMinor: 0,
      includeAiExplanation: false,
    });

    expect(sip.series).toHaveLength(6); // Now + Yr 1..5
    const finalPoint = sip.series[sip.series.length - 1];
    expect(Number.isInteger(finalPoint.projectedMinor)).toBe(true);
    expect(finalPoint.projectedMinor).toBeGreaterThan(finalPoint.contributedMinor);
    expect(sip.disclaimer).toBe(ADVISOR_DISCLAIMER);

    const prepay = runWhatIfSimulation({
      scenario: 'loan_prepay',
      currency: 'INR',
      initialAmountMinor: 1_000_000_00, // ₹10L
      monthlyAmountMinor: 5_000_00, // ₹5k extra/mo
      annualRatePercent: 11,
      years: 5,
      annualStepUpPercent: 0,
      baselineMonthlyMinor: 0,
      includeAiExplanation: false,
    });

    const interestSavedMetric = prepay.summaryMetrics[0];
    expect(interestSavedMetric.valueMinor ?? 0).toBeGreaterThan(0);
    expect(prepay.summaryMetrics[1].formattedValue).not.toBe('0 mo');
  });

  test('detects all 7 deterministic insight categories when thresholds trigger', () => {
    const drafts = detectDeterministicInsights({
      currency: 'INR',
      monthlyIncomeMinor: 100_000_00,
      monthlyExpenseMinor: 92_000_00,
      savingsRatePercent: 8,
      liquidCashMinor: 150_000_00, // ~1.6 months runway -> emergency fund gap
      investedValueMinor: 500_000_00,
      subscriptionMonthlyMinor: 15_000_00, // >12% of expense -> subscription creep
      subscriptionCount: 6,
      overBudgetCategories: [{ name: 'Dining', percentUsed: 112 }],
      highInterestBorrowedLoans: [
        {
          counterpartyName: 'Personal Loan',
          interestRate: 15.5,
          outstandingMinor: 250_000_00,
          overdue: true,
        },
      ],
      topHoldingWeightPercent: 52,
      topHoldingSymbol: 'RELIANCE',
      topAssetClassWeightPercent: 70,
      topAssetClassName: 'Stocks',
      healthScore: 44,
    });

    const categories = new Set(drafts.map((d) => d.category));
    expect(categories.has('overspending')).toBe(true);
    expect(categories.has('subscription_creep')).toBe(true);
    expect(categories.has('emergency_fund_gap')).toBe(true);
    expect(categories.has('high_interest_debt')).toBe(true);
    expect(categories.has('savings_rate')).toBe(true);
    expect(categories.has('investment_concentration')).toBe(true);
  });

  test('detects unused_cash when liquid reserves exceed 10 months and outpace investments', () => {
    const drafts = detectDeterministicInsights({
      currency: 'INR',
      monthlyIncomeMinor: 150_000_00,
      monthlyExpenseMinor: 50_000_00,
      savingsRatePercent: 66.7,
      liquidCashMinor: 750_000_00, // 15 months runway
      investedValueMinor: 200_000_00,
      subscriptionMonthlyMinor: 2_000_00,
      subscriptionCount: 2,
      overBudgetCategories: [],
      highInterestBorrowedLoans: [],
      topHoldingWeightPercent: 20,
      topHoldingSymbol: 'NIFTYBEES',
      topAssetClassWeightPercent: 50,
      topAssetClassName: 'ETF',
      healthScore: 86,
    });

    const categories = new Set(drafts.map((d) => d.category));
    expect(categories.has('unused_cash')).toBe(true);
    expect(categories.has('savings_rate')).toBe(true);
  });
});

describe('Provider-Agnostic AiService Fallback & Zod Retry', () => {
  test('falls back from Gemini to Grok and retries once on invalid JSON schema', async () => {
    let grokAttempts = 0;

    const failingGemini: AIProvider = {
      name: 'gemini',
      defaultModel: 'gemini-4-hydrogen',
      isConfigured: () => true,
      async generate() {
        throw new Error('429 RESOURCE_EXHAUSTED');
      },
      async *stream() {
        throw new Error('429 RESOURCE_EXHAUSTED');
      },
      async generateJSON() {
        throw new Error('429 RESOURCE_EXHAUSTED');
      },
    };

    const flakyThenValidGrok: AIProvider = {
      name: 'grok',
      defaultModel: 'grok-2-latest',
      isConfigured: () => true,
      async generate() {
        return { text: 'ok', provider: 'grok', model: 'grok-2-latest' };
      },
      async *stream() {
        yield { delta: 'hello', provider: 'grok', model: 'grok-2-latest', done: false };
        yield { delta: '', provider: 'grok', model: 'grok-2-latest', done: true };
      },
      async generateJSON<T>(req: AiJsonRequest<T>) {
        grokAttempts += 1;
        if (grokAttempts === 1) {
          throw new SyntaxError('Unexpected token in JSON');
        }
        const data = req.schema.parse({ summary: 'Valid on retry', score: 82 });
        return {
          data,
          rawText: JSON.stringify(data),
          provider: 'grok',
          model: 'grok-2-latest',
        };
      },
    };

    const service = new AiService([failingGemini, flakyThenValidGrok]);
    const result = await service.generateJSON({
      systemInstruction: 'Return JSON',
      userPrompt: 'Analyze savings',
      schema: z.object({ summary: z.string(), score: z.number() }),
      useCache: false,
      skipOptOutCheck: true,
      skipRateLimit: true,
    });

    expect(result.provider).toBe('grok');
    expect(result.data.score).toBe(82);
    expect(grokAttempts).toBe(2);
  });
});

describe('Advisor Zod Schemas', () => {
  test('validates chat, goal creation, and what-if simulation payloads', () => {
    expect(chatRequestSchema.safeParse({ message: 'How is my savings rate?' }).success).toBe(true);
    expect(chatRequestSchema.safeParse({ message: 'a' }).success).toBe(false);

    const validGoal = createGoalSchema.safeParse({
      name: 'Emergency Fund',
      targetMinor: 300_000_00,
      currentMinor: 50_000_00,
      deadline: new Date(Date.now() + 86_400_000 * 180).toISOString(),
    });
    expect(validGoal.success).toBe(true);

    const invalidSim = whatIfSimulationSchema.safeParse({
      scenario: 'sip_wealth',
      annualRatePercent: 99, // exceeds 35% cap
    });
    expect(invalidSim.success).toBe(false);
  });
});
