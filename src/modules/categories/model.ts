import mongoose, { Schema, type Model, type Types } from 'mongoose';
import {
  CATEGORY_COLOR_KEYS,
  CATEGORY_ICON_KEYS,
  type CategoryIconKey,
  type CategoryTone,
  type CategoryType,
} from '@/constants/categories';
import type { SoftDeletableDocument } from '@/lib/base-repository';

export interface CategoryDocument extends SoftDeletableDocument {
  _id: Types.ObjectId;
  userId: string;
  name: string;
  normalizedName: string;
  type: CategoryType;
  icon: CategoryIconKey;
  color: CategoryTone;
  parentId: string | null;
  /** Optional monthly budget in integer minor units (e.g. paise/cents). */
  budget: number | null;
  isDefault: boolean;
  isArchived: boolean;
  sortOrder: number;
  isDemo?: boolean;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const categorySchema = new Schema<CategoryDocument>(
  {
    userId: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 48 },
    normalizedName: { type: String, required: true, trim: true, lowercase: true },
    type: { type: String, enum: ['income', 'expense'], required: true },
    icon: { type: String, enum: CATEGORY_ICON_KEYS, required: true, default: 'folder' },
    color: { type: String, enum: CATEGORY_COLOR_KEYS, required: true, default: 'sky' },
    parentId: { type: String, default: null },
    budget: { type: Number, default: null, min: 0 },
    isDefault: { type: Boolean, default: false },
    isArchived: { type: Boolean, default: false },
    sortOrder: { type: Number, default: 0, min: 0 },
    isDemo: { type: Boolean, default: false },
    deletedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'categories',
  },
);

categorySchema.index(
  { userId: 1, type: 1, normalizedName: 1 },
  { unique: true, partialFilterExpression: { deletedAt: null } },
);
categorySchema.index({ userId: 1, type: 1, isArchived: 1, sortOrder: 1 });
categorySchema.index({ userId: 1, parentId: 1, deletedAt: 1 });
categorySchema.index({ userId: 1, isDemo: 1, deletedAt: 1 });

export const CategoryModel: Model<CategoryDocument> =
  (mongoose.models.Category as Model<CategoryDocument> | undefined) ??
  mongoose.model<CategoryDocument>('Category', categorySchema);

export interface TagDocument extends SoftDeletableDocument {
  _id: Types.ObjectId;
  userId: string;
  name: string;
  normalizedName: string;
  color: CategoryTone;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const tagSchema = new Schema<TagDocument>(
  {
    userId: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 32 },
    normalizedName: { type: String, required: true, trim: true, lowercase: true },
    color: { type: String, enum: CATEGORY_COLOR_KEYS, required: true, default: 'sky' },
    deletedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'tags',
  },
);

tagSchema.index(
  { userId: 1, normalizedName: 1 },
  { unique: true, partialFilterExpression: { deletedAt: null } },
);
tagSchema.index({ userId: 1, deletedAt: 1, name: 1 });

export const TagModel: Model<TagDocument> =
  (mongoose.models.Tag as Model<TagDocument> | undefined) ??
  mongoose.model<TagDocument>('Tag', tagSchema);
