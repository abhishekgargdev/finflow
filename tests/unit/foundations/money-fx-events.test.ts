import { beforeEach, describe, expect, it } from 'vitest';
import { ERROR_CODES } from '@/constants/errors';
import {
  clearDomainEventSubscribersForTests,
  emitDomainEvent,
  subscribeDomainEvent,
} from '@/lib/events';
import { featureFlagService } from '@/lib/feature-flags';
import { formatMessage, getLocalizedErrorMessage, t } from '@/lib/i18n';
import { convertMinorWithRate, formatIndianGrouping, formatMoney, fromMinor, toMinor } from '@/lib/money';

describe('Money Formatting, FX Minor Conversion, Domain Events, Feature Flags & I18n', () => {
  beforeEach(() => {
    clearDomainEventSubscribersForTests();
  });

  it('handles exact integer minor units, Indian lakh/crore grouping, and cross-precision FX math', () => {
    expect(toMinor('1234.56', 'INR')).toBe(123456);
    expect(fromMinor(123456, 'INR')).toBe(1234.56);
    expect(formatIndianGrouping('12345678')).toBe('1,23,45,678');

    const formattedInr = formatMoney(123456700, { currency: 'INR', hideDecimals: true });
    expect(formattedInr).toContain('12,34,567');

    // Cross-precision conversion: USD (2 decimals) <-> JPY (0 decimals)
    // $10.00 (1000 minor) at 152.5 JPY/USD => 1525 JPY (1525 minor)
    expect(convertMinorWithRate(1000, 'USD', 'JPY', 152.5)).toBe(1525);
    // 1000 JPY (1000 minor) at 0.56 INR/JPY => ₹560.00 (56000 minor)
    expect(convertMinorWithRate(1000, 'JPY', 'INR', 0.56)).toBe(56000);
  });

  it('dispatches typed in-process domain events to exact and wildcard subscribers', async () => {
    const received: string[] = [];

    const unsubExact = subscribeDomainEvent('transaction.created', (event) => {
      received.push(`exact:${event.name}:${event.payload.kind}:${event.payload.amountMinor}`);
    });
    const unsubWild = subscribeDomainEvent('*', (event) => {
      received.push(`wild:${event.name}`);
    });

    await emitDomainEvent('transaction.created', {
      workspaceId: 'ws-1',
      userId: 'user-1',
      transactionId: 'tx-1',
      kind: 'expense',
      accountId: 'acc-1',
      amountMinor: 49900,
      currency: 'INR',
    });

    expect(received).toContain('exact:transaction.created:expense:49900');
    expect(received).toContain('wild:transaction.created');

    unsubExact();
    unsubWild();
  });

  it('exposes unified feature flags and i18n message formatting with error code localization', async () => {
    const flags = await featureFlagService.getAll();
    expect(typeof flags.fxMultiCurrency).toBe('boolean');
    expect(typeof flags.insightsStudio).toBe('boolean');
    expect(await featureFlagService.isEnabled('fxMultiCurrency')).toBe(true);

    expect(formatMessage('Welcome to {app}, {name}', { app: 'FinFlow', name: 'Workspace' })).toBe(
      'Welcome to FinFlow, Workspace',
    );
    expect(t('workspace.fxRecalcQueued')).toBe(
      'Base currency updated. Balance recalculation queued.',
    );
    expect(getLocalizedErrorMessage(ERROR_CODES.NOT_FOUND)).toBe(
      'The requested record could not be found.',
    );
  });
});
