import { connectToDatabase } from '@/lib/mongoose';
import { UserModel } from '@/modules/auth/model';
import {
  ContactMessageModel,
  SubscriberModel,
  type ContactMessageDocument,
  type SubscriberDocument,
} from './model';

export class MarketingRepository {
  async createContactMessage(input: {
    name: string;
    email: string;
    subject: string;
    message: string;
    ipAddress: string;
    userAgent: string;
  }): Promise<ContactMessageDocument> {
    await connectToDatabase();
    const doc = await ContactMessageModel.create({
      ...input,
      status: 'new',
      acknowledgementSent: false,
      ownerNotified: false,
      deletedAt: null,
    });
    return doc.toObject();
  }

  async markContactEmailDelivery(
    id: string,
    delivery: { acknowledgementSent: boolean; ownerNotified: boolean },
  ): Promise<void> {
    await connectToDatabase();
    await ContactMessageModel.updateOne(
      { _id: id },
      {
        $set: {
          acknowledgementSent: delivery.acknowledgementSent,
          ownerNotified: delivery.ownerNotified,
        },
      },
    ).exec();
  }

  async findSubscriberByEmail(email: string): Promise<SubscriberDocument | null> {
    await connectToDatabase();
    return SubscriberModel.findOne({ email: email.toLowerCase(), deletedAt: null }).lean().exec();
  }

  async upsertPendingSubscriber(input: {
    email: string;
    source: 'footer' | 'landing' | 'blog';
    confirmTokenHash: string;
    confirmTokenExpiresAt: Date;
    unsubscribeTokenHash: string;
  }): Promise<SubscriberDocument> {
    await connectToDatabase();
    const doc = await SubscriberModel.findOneAndUpdate(
      { email: input.email.toLowerCase() },
      {
        $set: {
          email: input.email.toLowerCase(),
          status: 'pending',
          source: input.source,
          confirmTokenHash: input.confirmTokenHash,
          confirmTokenExpiresAt: input.confirmTokenExpiresAt,
          unsubscribeTokenHash: input.unsubscribeTokenHash,
          unsubscribedAt: null,
          deletedAt: null,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    )
      .lean()
      .exec();

    return doc as SubscriberDocument;
  }

  async confirmSubscriberByTokenHash(tokenHash: string): Promise<SubscriberDocument | null> {
    await connectToDatabase();
    const now = new Date();
    return SubscriberModel.findOneAndUpdate(
      {
        confirmTokenHash: tokenHash,
        confirmTokenExpiresAt: { $gt: now },
        deletedAt: null,
      },
      {
        $set: {
          status: 'active',
          confirmedAt: now,
          confirmTokenHash: null,
          confirmTokenExpiresAt: null,
          unsubscribedAt: null,
        },
      },
      { new: true },
    )
      .lean()
      .exec();
  }

  async unsubscribeByTokenHash(tokenHash: string): Promise<SubscriberDocument | null> {
    await connectToDatabase();
    return SubscriberModel.findOneAndUpdate(
      { unsubscribeTokenHash: tokenHash, deletedAt: null },
      {
        $set: {
          status: 'unsubscribed',
          unsubscribedAt: new Date(),
          confirmTokenHash: null,
          confirmTokenExpiresAt: null,
        },
      },
      { new: true },
    )
      .lean()
      .exec();
  }

  async getAdminSummary() {
    await connectToDatabase();
    const [
      totalUsers,
      verifiedUsers,
      activeSubscribers,
      pendingSubscribers,
      contactMessagesTotal,
      unreadContactMessages,
      recentContacts,
      recentSubscribers,
    ] = await Promise.all([
      UserModel.countDocuments({ deletedAt: null }).exec(),
      UserModel.countDocuments({ deletedAt: null, emailVerified: { $ne: null } }).exec(),
      SubscriberModel.countDocuments({ deletedAt: null, status: 'active' }).exec(),
      SubscriberModel.countDocuments({ deletedAt: null, status: 'pending' }).exec(),
      ContactMessageModel.countDocuments({ deletedAt: null }).exec(),
      ContactMessageModel.countDocuments({ deletedAt: null, status: 'new' }).exec(),
      ContactMessageModel.find({ deletedAt: null })
        .sort({ createdAt: -1 })
        .limit(10)
        .select('name email subject status createdAt')
        .lean()
        .exec(),
      SubscriberModel.find({ deletedAt: null })
        .sort({ createdAt: -1 })
        .limit(10)
        .select('email status source createdAt')
        .lean()
        .exec(),
    ]);

    return {
      stats: {
        totalUsers,
        verifiedUsers,
        activeSubscribers,
        pendingSubscribers,
        contactMessagesTotal,
        unreadContactMessages,
      },
      recentContacts: recentContacts.map((item) => ({
        id: String(item._id),
        name: item.name,
        email: item.email,
        subject: item.subject,
        status: item.status,
        createdAt: item.createdAt.toISOString(),
      })),
      recentSubscribers: recentSubscribers.map((item) => ({
        id: String(item._id),
        email: item.email,
        status: item.status,
        source: item.source,
        createdAt: item.createdAt.toISOString(),
      })),
    };
  }
}

export const marketingRepository = new MarketingRepository();
