import mongoose, { Schema, type Model } from 'mongoose';
import { connectToDatabase } from '@/lib/mongoose';
import type { DomainEventEnvelope, DomainEventName } from '@/lib/events/types';

export type OutboxStatus = 'pending' | 'processing' | 'completed' | 'failed';

export interface OutboxEventDocument {
  _id: mongoose.Types.ObjectId;
  eventId: string;
  name: DomainEventName;
  workspaceId: string | null;
  payload: Record<string, unknown>;
  status: OutboxStatus;
  attempts: number;
  maxAttempts: number;
  nextRetryAt: Date;
  processedAt: Date | null;
  lastError: string | null;
  correlationId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const OutboxEventSchema = new Schema<OutboxEventDocument>(
  {
    eventId: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true, index: true },
    workspaceId: { type: String, default: null, index: true },
    payload: { type: Schema.Types.Mixed, required: true },
    status: {
      type: String,
      enum: ['pending', 'processing', 'completed', 'failed'],
      default: 'pending',
      index: true,
    },
    attempts: { type: Number, default: 0, min: 0 },
    maxAttempts: { type: Number, default: 5, min: 1 },
    nextRetryAt: { type: Date, default: () => new Date(), index: true },
    processedAt: { type: Date, default: null },
    lastError: { type: String, default: null },
    correlationId: { type: String, default: null },
  },
  { timestamps: true },
);

OutboxEventSchema.index({ status: 1, nextRetryAt: 1 });

export const OutboxEventModel: Model<OutboxEventDocument> =
  (mongoose.models.OutboxEvent as Model<OutboxEventDocument> | undefined) ??
  mongoose.model<OutboxEventDocument>('OutboxEvent', OutboxEventSchema);

export async function enqueueOutboxEvent<TEvent extends DomainEventName>(
  envelope: DomainEventEnvelope<TEvent>,
): Promise<OutboxEventDocument> {
  await connectToDatabase();
  const payloadObj = envelope.payload as unknown as Record<string, unknown>;
  const workspaceId =
    typeof payloadObj.workspaceId === 'string' ? payloadObj.workspaceId : null;

  const doc = await OutboxEventModel.create({
    eventId: envelope.eventId,
    name: envelope.name,
    workspaceId,
    payload: payloadObj,
    status: 'pending',
    attempts: 0,
    maxAttempts: 5,
    nextRetryAt: new Date(),
    correlationId: envelope.correlationId ?? null,
  });

  return doc.toObject() as OutboxEventDocument;
}

export async function claimPendingOutboxBatch(limit = 50): Promise<OutboxEventDocument[]> {
  await connectToDatabase();
  const now = new Date();
  const candidates = await OutboxEventModel.find({
    status: 'pending',
    nextRetryAt: { $lte: now },
  })
    .sort({ nextRetryAt: 1, createdAt: 1 })
    .limit(Math.max(1, Math.min(200, limit)))
    .lean<OutboxEventDocument[]>()
    .exec();

  const claimed: OutboxEventDocument[] = [];
  for (const item of candidates) {
    const locked = await OutboxEventModel.findOneAndUpdate(
      { _id: item._id, status: 'pending' },
      { $set: { status: 'processing' }, $inc: { attempts: 1 } },
      { returnDocument: 'after' },
    )
      .lean<OutboxEventDocument>()
      .exec();
    if (locked) {
      claimed.push(locked);
    }
  }

  return claimed;
}

export async function markOutboxCompleted(id: string): Promise<void> {
  await connectToDatabase();
  await OutboxEventModel.updateOne(
    { _id: id },
    { $set: { status: 'completed', processedAt: new Date(), lastError: null } },
  ).exec();
}

export async function markOutboxFailed(
  doc: Pick<OutboxEventDocument, '_id' | 'attempts' | 'maxAttempts'>,
  errorMessage: string,
): Promise<void> {
  await connectToDatabase();
  const exhausted = doc.attempts >= doc.maxAttempts;
  const backoffSeconds = Math.min(3600, Math.pow(2, Math.max(1, doc.attempts)) * 15);
  await OutboxEventModel.updateOne(
    { _id: doc._id },
    {
      $set: {
        status: exhausted ? 'failed' : 'pending',
        lastError: errorMessage.slice(0, 500),
        nextRetryAt: new Date(Date.now() + backoffSeconds * 1000),
      },
    },
  ).exec();
}
