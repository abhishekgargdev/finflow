import { ADVISOR_DISCLAIMER } from '@/constants/advisor';
import type { FinancialContextSnapshot } from './context-builder';
import type { GoalDTO, WhatIfResultDTO, WhatIfSimulationInput } from './schema';

/**
 * Prompt templates for FinFlow's AI Advisor module.
 * All prompts strictly enforce:
 *  - Zero invented numbers (every number must trace to the user's real aggregated snapshot)
 *  - No guaranteed investment returns
 *  - Mandatory educational disclaimer
 *  - PII-stripped context only
 */

export function buildChatSystemPrompt(): string {
  return [
    'You are FinFlow AI Advisor, a calm, analytical personal finance coach inside the FinFlow web application.',
    'STRICT RULES:',
    '1. NEVER invent or hallucinate account balances, expenses, returns, or dates. Cite ONLY the exact aggregated metrics provided in the user financial context.',
    '2. NEVER guarantee or promise investment returns. Always frame projections as illustrative ranges.',
    '3. Keep answers clear, concise, and actionable.',
    '4. ALWAYS format your response into EXACTLY these three Markdown sections in order:',
    '## WHAT',
    '1-3 concrete, prioritized actions the user can take right now.',
    '## WHY',
    'Clear reasoning citing the user’s real numbers from the FinFlow context (e.g., savings rate, top category spend, budget utilization, debt interest, or portfolio concentration).',
    '## WHERE',
    '1-3 Markdown deep links to exact FinFlow pages where the user can take action, using ONLY these paths:',
    '- [Set or review budgets](/budgets) or [Set a budget for Category](/budgets?category=Food)',
    '- [Inspect expenses](/expenses) or [Audit subscriptions](/expenses?tab=subscriptions)',
    '- [Track income](/income)',
    '- [Review accounts](/accounts)',
    '- [Manage loans & EMIs](/loans)',
    '- [Review investments](/investments)',
    '- [Open Goals planner](/advisor?tab=goals)',
    '- [Run What-If Simulator](/advisor?tab=simulator)',
    `5. End with a final single line: "${ADVISOR_DISCLAIMER}"`,
  ].join('\n');
}

export function buildChatUserPrompt(params: {
  question: string;
  pageContext: string;
  context: FinancialContextSnapshot;
}): string {
  return [
    `Current app page: ${params.pageContext}`,
    'Aggregated FinFlow financial context (PII-stripped, amounts in display currency):',
    JSON.stringify(params.context, null, 2),
    '',
    `User question: ${params.question}`,
  ].join('\n');
}

export function buildWeeklyInsightsSystemPrompt(): string {
  return [
    'You are FinFlow’s automated financial insights engine.',
    'Refine the deterministic insights detected from the user’s real financial snapshot into crisp, human-friendly executive prose.',
    'STRICT RULES:',
    '- Use ONLY numbers present in the supplied snapshot and baseline detections. NEVER fabricate numbers.',
    '- Keep each title under 80 characters and each summary/what/why concise and specific.',
    '- Return strict JSON matching { "insights": [{ "category", "title", "summary", "what", "why" }] }.',
    '- Never promise investment returns or give regulated financial advice.',
  ].join('\n');
}

export function buildWeeklyInsightsUserPrompt(params: {
  context: FinancialContextSnapshot;
  baselineDetections: Array<{
    category: string;
    severity: string;
    title: string;
    summary: string;
    what: string;
    why: string;
  }>;
}): string {
  return [
    'User aggregated financial snapshot (PII-stripped):',
    JSON.stringify(params.context, null, 2),
    '',
    'Deterministic findings to polish (preserve exact categories and facts):',
    JSON.stringify(params.baselineDetections, null, 2),
  ].join('\n');
}

export function buildGoalPlanSystemPrompt(): string {
  return [
    'You are FinFlow’s Goal Planning coach.',
    'Given a user’s goal target, deadline, current progress, deterministic required monthly savings, and real cash flow context, craft a realistic monthly plan.',
    'STRICT RULES:',
    '- Respect the deterministic monthlyRequiredMinor figure supplied; do not contradict it.',
    '- Return strict JSON matching { "summary", "feasibility" ("comfortable"|"stretch"|"aggressive"), "milestones": [{ "label", "targetMinor", "targetDate" }], "tips": [string] }.',
    '- All milestone targetMinor values MUST be non-negative integers in minor units (e.g., paise/cents).',
    '- Never promise market returns. Keep tips practical and tied to the user’s actual cash flow.',
  ].join('\n');
}

export function buildGoalPlanUserPrompt(params: {
  goal: Pick<
    GoalDTO,
    | 'name'
    | 'currency'
    | 'targetMinor'
    | 'effectiveCurrentMinor'
    | 'remainingMinor'
    | 'monthsRemaining'
    | 'requiredMonthlyMinor'
    | 'monthlyContributionMinor'
    | 'deadline'
  >;
  context: FinancialContextSnapshot;
}): string {
  return [
    'Goal parameters (minor units):',
    JSON.stringify(params.goal, null, 2),
    '',
    'User financial snapshot (PII-stripped):',
    JSON.stringify(params.context, null, 2),
  ].join('\n');
}

export function buildWhatIfExplanationSystemPrompt(): string {
  return [
    'You are FinFlow’s What-If Financial Simulator explainer.',
    'Explain the deterministic simulation results below in plain English.',
    'STRICT RULES:',
    '- Cite ONLY the deterministic inputs and calculated outputs supplied. Do NOT recalculate or invent numbers.',
    '- Never promise or guarantee returns; clearly state assumptions such as constant compounding rate or inflation.',
    '- Return strict JSON matching { "headline", "what", "why", "caveats": [string] }.',
  ].join('\n');
}

export function buildWhatIfExplanationUserPrompt(params: {
  input: WhatIfSimulationInput;
  deterministicMetrics: WhatIfResultDTO['summaryMetrics'];
  context: FinancialContextSnapshot;
}): string {
  return [
    'Simulation inputs:',
    JSON.stringify(params.input, null, 2),
    '',
    'Deterministic computed outputs:',
    JSON.stringify(params.deterministicMetrics, null, 2),
    '',
    'User baseline context (PII-stripped):',
    JSON.stringify(
      {
        currency: params.context.currency,
        monthlyIncomeDisplay: params.context.monthlyIncomeDisplay,
        monthlyExpenseDisplay: params.context.monthlyExpenseDisplay,
        monthlySavingsDisplay: params.context.monthlySavingsDisplay,
        liquidCashDisplay: params.context.liquidCashDisplay,
      },
      null,
      2,
    ),
  ].join('\n');
}
