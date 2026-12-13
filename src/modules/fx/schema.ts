import { z } from 'zod';
import { DEFAULT_CURRENCY, SUPPORTED_CURRENCY_CODES } from '@/constants/currencies';

export const currencyCodeSchema = z.enum(SUPPORTED_CURRENCY_CODES);

export const fxRateQuerySchema = z.object({
  base: currencyCodeSchema.default(DEFAULT_CURRENCY),
  quote: currencyCodeSchema.optional(),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  amountMinor: z.coerce.number().int().optional(),
});

export type FxRateQuery = z.infer<typeof fxRateQuerySchema>;
