import mongoose, { Schema, type Model, type Types } from 'mongoose';
import {
  AUDIT_ACTIONS,
  AUDIT_ENTITIES,
  type AuditAction,
  type AuditEntityType,
} from '@/constants/activity';

export interface AuditFieldChangeRecord {
  field: string;
  label: string;
  before: string | null;
  after: string | null;
}

export interface AuditLogDocument {
  _id: Types.ObjectId;
  userId: string;
  entity: AuditEntityType;
  entityId: string;
  entityLabel: string;
  action: AuditAction;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  changes: AuditFieldChangeRecord[];
  ipHash: string;
  userAgent: string;
  createdAt: Date;
}

const fieldChangeSubSchema = new Schema<AuditFieldChangeRecord>(
  {
    field: { type: String, required: true, trim: true, maxlength: 80 },
    label: { type: String, required: true, trim: true, maxlength: 80 },
    before: { type: String, default: null, maxlength: 300 },
    after: { type: String, default: null, maxlength: 300 },
  },
  { _id: false },
);

const auditLogSchema = new Schema<AuditLogDocument>(
  {
    userId: { type: String, required: true, index: true },
    entity: { type: String, enum: AUDIT_ENTITIES, required: true },
    entityId: { type: String, required: true, trim: true, maxlength: 80 },
    entityLabel: { type: String, required: true, trim: true, maxlength: 160 },
    action: { type: String, enum: AUDIT_ACTIONS, required: true },
    before: { type: Schema.Types.Mixed, default: null },
    after: { type: Schema.Types.Mixed, default: null },
    changes: { type: [fieldChangeSubSchema], default: [] },
    ipHash: { type: String, required: true, default: 'unknown', maxlength: 64 },
    userAgent: { type: String, required: true, default: 'unknown', maxlength: 240 },
    createdAt: { type: Date, required: true, default: () => new Date() },
  },
  {
    timestamps: false,
    collection: 'audit_logs',
  },
);

auditLogSchema.index({ userId: 1, createdAt: -1 });
auditLogSchema.index({ userId: 1, entity: 1, entityId: 1, createdAt: -1 });
auditLogSchema.index({ userId: 1, entity: 1, createdAt: -1 });
auditLogSchema.index({ userId: 1, action: 1, createdAt: -1 });

export const AuditLogModel: Model<AuditLogDocument> =
  (mongoose.models.AuditLog as Model<AuditLogDocument> | undefined) ??
  mongoose.model<AuditLogDocument>('AuditLog', auditLogSchema);
