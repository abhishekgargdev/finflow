import mongoose, { type ClientSession, type Mongoose, type Schema } from 'mongoose';
import { getEnv, requireEnvKey } from '@/config/env';
import { logger } from '@/lib/logger';

interface MongooseCache {
  conn: Mongoose | null;
  promise: Promise<Mongoose> | null;
  slowQueryPluginRegistered?: boolean;
  supportsTransactions?: boolean;
}

declare global {
  var __finflowMongooseCache: MongooseCache | undefined;
}

const cached: MongooseCache = globalThis.__finflowMongooseCache ?? {
  conn: null,
  promise: null,
  slowQueryPluginRegistered: false,
};

globalThis.__finflowMongooseCache = cached;

const SLOW_QUERY_HOOKS = [
  'find',
  'findOne',
  'findOneAndUpdate',
  'countDocuments',
  'updateOne',
  'updateMany',
] as const;

function registerSlowQueryPlugin(): void {
  if (cached.slowQueryPluginRegistered) return;
  cached.slowQueryPluginRegistered = true;

  mongoose.plugin((schema: Schema) => {
    for (const op of SLOW_QUERY_HOOKS) {
      schema.pre(op, function (this: Record<string, unknown>) {
        this.__ffQueryStartedAt = Date.now();
      });
      schema.post(op, function (this: Record<string, unknown>) {
        const startedAt =
          typeof this.__ffQueryStartedAt === 'number' ? this.__ffQueryStartedAt : null;
        if (!startedAt) return;
        const durationMs = Date.now() - startedAt;
        const threshold = getEnv().SLOW_QUERY_THRESHOLD_MS;
        if (durationMs >= threshold) {
          const modelObj = this.model as { modelName?: string } | undefined;
          logger.warn('Slow MongoDB query detected', {
            metric: 'db.slow_query',
            operation: op,
            model: modelObj?.modelName ?? 'unknown',
            durationMs,
            thresholdMs: threshold,
          });
        }
      });
    }
  });
}

/**
 * Returns a cached Mongoose connection safe for Next.js serverless hot reloads.
 */
export async function connectToDatabase(): Promise<Mongoose> {
  registerSlowQueryPlugin();
  if (mongoose.connection.readyState === mongoose.ConnectionStates.connected) {
    cached.conn = mongoose;
    return mongoose;
  }
  if (cached.conn && mongoose.connection.readyState === mongoose.ConnectionStates.connected) {
    return cached.conn;
  }

  if (!cached.promise) {
    const uri = requireEnvKey('MONGODB_URI');
    cached.promise = mongoose
      .connect(uri, {
        bufferCommands: false,
        maxPoolSize: 10,
        serverSelectionTimeoutMS: 5000,
      })
      .then((instance) => {
        logger.info('MongoDB connection established');
        return instance;
      })
      .catch((error) => {
        cached.promise = null;
        logger.error('MongoDB connection failed', { error });
        throw error;
      });
  }

  cached.conn = await cached.promise;
  return cached.conn;
}

function isStandaloneTransactionError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as { code?: unknown; message?: unknown };
  const msg = typeof err.message === 'string' ? err.message : '';
  return (
    err.code === 20 ||
    msg.includes('Transaction numbers are only allowed on a replica set member or mongos') ||
    msg.includes('Transactions are not supported') ||
    msg.includes('does not support retryable writes')
  );
}

/**
 * Executes a financial mutation inside a MongoDB ACID transaction so
 * balance changes and ledger entries commit or roll back atomically.
 *
 * In non-production environments, falls back to non-transactional execution
 * when connected to a standalone MongoDB deployment that lacks replica-set transactions.
 */
export async function withTransaction<T>(work: (session: ClientSession) => Promise<T>): Promise<T> {
  const conn = await connectToDatabase();
  if (process.env.NODE_ENV !== 'production' && cached.supportsTransactions === false) {
    return work(undefined as unknown as ClientSession);
  }

  const session = await conn.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    cached.supportsTransactions = true;
    return result;
  } catch (error) {
    if (process.env.NODE_ENV !== 'production' && isStandaloneTransactionError(error)) {
      cached.supportsTransactions = false;
      logger.warn(
        'MongoDB deployment does not support multi-document transactions or retryable writes; running without transaction in non-production mode',
      );
      return work(undefined as unknown as ClientSession);
    }
    throw error;
  } finally {
    await session.endSession();
  }
}

/**
 * Recursively strips MongoDB operator keys ($-prefixed) and dotted keys
 * from untrusted input objects to prevent NoSQL operator injection.
 */
export function sanitizeMongoInput<T>(input: T): T {
  if (
    input === null ||
    input === undefined ||
    typeof input !== 'object' ||
    input instanceof Date ||
    input instanceof RegExp ||
    Buffer.isBuffer(input) ||
    typeof (input as { _bsontype?: unknown })._bsontype === 'string'
  ) {
    return input;
  }

  if (Array.isArray(input)) {
    return input.map((item) => sanitizeMongoInput(item)) as unknown as T;
  }

  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    if (key.startsWith('$') || key.includes('.')) {
      continue;
    }
    sanitized[key] = sanitizeMongoInput(value);
  }

  return sanitized as T;
}

/**
 * Escapes user search text before constructing a safe case-insensitive RegExp.
 */
export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
