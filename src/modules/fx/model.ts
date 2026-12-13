import mongoose, { Schema, type Model } from 'mongoose';
import type { CurrencyCode } from '@/constants/currencies';

export interface FxRateDocument {
  _id: mongoose.Types.ObjectId;
  baseCurrency: CurrencyCode;
  dateKey: string; // YYYY-MM-DD (UTC)
  source: string;
  rates: Record<string, number>;
  fetchedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const FxRateSchema = new Schema<FxRateDocument>(
  {
    baseCurrency: { type: String, required: true, uppercase: true, trim: true },
    dateKey: { type: String, required: true, trim: true },
    source: { type: String, required: true, trim: true },
    rates: { type: Schema.Types.Mixed, required: true },
    fetchedAt: { type: Date, required: true, default: () => new Date() },
  },
  { timestamps: true },
);

FxRateSchema.index({ baseCurrency: 1, dateKey: 1 }, { unique: true });

export const FxRateModel: Model<FxRateDocument> =
  (mongoose.models.FxRate as Model<FxRateDocument> | undefined) ??
  mongoose.model<FxRateDocument>('FxRate', FxRateSchema);
