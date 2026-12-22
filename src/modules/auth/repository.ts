import type { ClientSession } from 'mongoose';
import { BaseRepository } from '@/lib/base-repository';
import { connectToDatabase } from '@/lib/mongoose';
import {
  AuthTokenModel,
  LoginHistoryModel,
  UserModel,
  type AuthTokenDocument,
  type AuthTokenType,
  type LoginHistoryDocument,
  type UserDocument,
} from '@/modules/auth/model';

/**
 * User repository handling lookup, creation, password rotation, and lockout state.
 */
export class UserRepository {
  async findByEmail(email: string, includePasswordHash = false): Promise<UserDocument | null> {
    await connectToDatabase();
    const query = UserModel.findOne({ email: email.toLowerCase(), deletedAt: null });
    if (includePasswordHash) {
      query.select('+passwordHash');
    }
    return query.lean<UserDocument>().exec();
  }

  async findById(userId: string, includePasswordHash = false): Promise<UserDocument | null> {
    await connectToDatabase();
    const query = UserModel.findOne({ _id: userId, deletedAt: null });
    if (includePasswordHash) {
      query.select('+passwordHash');
    }
    return query.lean<UserDocument>().exec();
  }

  async findByGoogleId(googleId: string): Promise<UserDocument | null> {
    await connectToDatabase();
    return UserModel.findOne({ googleId, deletedAt: null }).lean<UserDocument>().exec();
  }

  async createUser(
    data: {
      name: string;
      email: string;
      passwordHash: string | null;
      role?: 'user' | 'admin';
      emailVerified?: Date | null;
      avatar?: string | null;
      googleId?: string | null;
      currency: string;
      timezone: string;
    },
    session?: ClientSession,
  ): Promise<UserDocument> {
    await connectToDatabase();
    const doc = new UserModel({
      name: data.name,
      email: data.email.toLowerCase(),
      passwordHash: data.passwordHash,
      role: data.role ?? 'user',
      emailVerified: data.emailVerified ?? null,
      avatar: data.avatar ?? null,
      googleId: data.googleId ?? null,
      currency: data.currency,
      timezone: data.timezone,
    });
    const saved = await doc.save(session ? { session } : undefined);
    return saved.toObject();
  }

  async markEmailVerified(userId: string): Promise<UserDocument | null> {
    await connectToDatabase();
    return UserModel.findOneAndUpdate(
      { _id: userId, deletedAt: null },
      { $set: { emailVerified: new Date() } },
      { returnDocument: 'after' },
    )
      .lean<UserDocument>()
      .exec();
  }

  async linkGoogleAccount(
    userId: string,
    googleId: string,
    avatar: string | null,
  ): Promise<UserDocument | null> {
    await connectToDatabase();
    return UserModel.findOneAndUpdate(
      { _id: userId, deletedAt: null },
      {
        $set: {
          googleId,
          emailVerified: new Date(),
          ...(avatar ? { avatar } : {}),
        },
      },
      { returnDocument: 'after' },
    )
      .lean<UserDocument>()
      .exec();
  }

  async recordFailedLogin(
    userId: string,
    maxAttempts: number,
    lockoutMs: number,
  ): Promise<{ locked: boolean; attempts: number }> {
    await connectToDatabase();
    const user = await UserModel.findOneAndUpdate(
      { _id: userId, deletedAt: null },
      { $inc: { failedLoginAttempts: 1 } },
      { returnDocument: 'after' },
    )
      .lean<UserDocument>()
      .exec();

    const attempts = user?.failedLoginAttempts ?? 1;
    if (attempts >= maxAttempts) {
      await UserModel.updateOne(
        { _id: userId },
        { $set: { lockoutUntil: new Date(Date.now() + lockoutMs) } },
      ).exec();
      return { locked: true, attempts };
    }
    return { locked: false, attempts };
  }

  async resetLoginFailures(userId: string): Promise<void> {
    await connectToDatabase();
    await UserModel.updateOne(
      { _id: userId },
      { $set: { failedLoginAttempts: 0, lockoutUntil: null } },
    ).exec();
  }

  async updatePasswordAndBumpVersion(
    userId: string,
    passwordHash: string,
  ): Promise<UserDocument | null> {
    await connectToDatabase();
    return UserModel.findOneAndUpdate(
      { _id: userId, deletedAt: null },
      {
        $set: {
          passwordHash,
          failedLoginAttempts: 0,
          lockoutUntil: null,
        },
        $inc: { tokenVersion: 1 },
      },
      { returnDocument: 'after' },
    )
      .lean<UserDocument>()
      .exec();
  }

  async updateRole(userId: string, role: 'user' | 'admin'): Promise<UserDocument | null> {
    await connectToDatabase();
    return UserModel.findOneAndUpdate(
      { _id: userId, deletedAt: null },
      { $set: { role } },
      { returnDocument: 'after' },
    )
      .lean<UserDocument>()
      .exec();
  }
}

/**
 * AuthToken repository persisting ONLY SHA-256 hashed tokens with atomic single-use consumption.
 */
export class AuthTokenRepository {
  async createToken(data: {
    userId: string;
    type: AuthTokenType;
    tokenHash: string;
    expiresAt: Date;
    rememberMe?: boolean;
    tokenVersion?: number;
    ipAddress?: string;
    userAgent?: string;
  }): Promise<AuthTokenDocument> {
    await connectToDatabase();
    const doc = new AuthTokenModel({
      userId: data.userId,
      type: data.type,
      tokenHash: data.tokenHash,
      expiresAt: data.expiresAt,
      usedAt: null,
      rememberMe: data.rememberMe ?? false,
      tokenVersion: data.tokenVersion ?? 0,
      ipAddress: data.ipAddress ?? '127.0.0.1',
      userAgent: data.userAgent ?? '',
    });
    const saved = await doc.save();
    return saved.toObject();
  }

  /**
   * Atomically marks a single-use token as consumed only if unused and unexpired.
   */
  async consumeToken(tokenHash: string, type: AuthTokenType): Promise<AuthTokenDocument | null> {
    await connectToDatabase();
    const now = new Date();
    return AuthTokenModel.findOneAndUpdate(
      {
        tokenHash,
        type,
        usedAt: null,
        expiresAt: { $gt: now },
      },
      { $set: { usedAt: now } },
      { returnDocument: 'after' },
    )
      .lean<AuthTokenDocument>()
      .exec();
  }

  async findByHashAndType(
    tokenHash: string,
    type: AuthTokenType,
  ): Promise<AuthTokenDocument | null> {
    await connectToDatabase();
    return AuthTokenModel.findOne({ tokenHash, type }).lean<AuthTokenDocument>().exec();
  }

  async revokeByHash(tokenHash: string, type: AuthTokenType): Promise<void> {
    await connectToDatabase();
    await AuthTokenModel.updateOne(
      { tokenHash, type, usedAt: null },
      { $set: { usedAt: new Date() } },
    ).exec();
  }

  async revokeAllForUser(userId: string, type: AuthTokenType): Promise<void> {
    await connectToDatabase();
    await AuthTokenModel.updateMany(
      { userId, type, usedAt: null },
      { $set: { usedAt: new Date() } },
    ).exec();
  }
}

/**
 * LoginHistory repository extending BaseRepository for user-scoped paginated audit logs.
 */
export class LoginHistoryRepository extends BaseRepository<LoginHistoryDocument> {
  constructor() {
    super(LoginHistoryModel, {
      allowedSortFields: ['createdAt', 'status', 'provider'],
      defaultSortField: 'createdAt',
      requireWorkspace: false,
    });
  }

  async recordAttempt(
    userId: string,
    entry: {
      provider: 'credentials' | 'google' | 'refresh';
      status: 'success' | 'failed' | 'locked';
      ipAddress: string;
      userAgent: string;
      deviceLabel: string;
    },
  ): Promise<LoginHistoryDocument> {
    return this.create(userId, entry);
  }
  async findRecentSuccessful(
    userId: string,
    limit = 20,
  ): Promise<{ ipAddress: string; deviceLabel: string }[]> {
    await connectToDatabase();
    return LoginHistoryModel.find({
      userId,
      status: 'success',
      deletedAt: null,
    })
      .sort({ createdAt: -1 })
      .limit(limit)
      .select({ ipAddress: 1, deviceLabel: 1, _id: 0 })
      .lean<{ ipAddress: string; deviceLabel: string }[]>()
      .exec();
  }
}

export const userRepository = new UserRepository();
export const authTokenRepository = new AuthTokenRepository();
export const loginHistoryRepository = new LoginHistoryRepository();
