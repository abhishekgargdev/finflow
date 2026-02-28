import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { AUTH_CONFIG } from '@/constants/app';
export {
  evaluatePasswordStrength,
  type PasswordRequirementCheck,
  type PasswordStrengthResult,
} from '@/modules/auth/password-strength';

// Precomputed valid bcrypt hash used to equalize timing when a login email does not exist.
const DUMMY_BCRYPT_HASH = '$2b$12$C6UzMDM.H6dfI/f/IKcEeO6M7nM4L4P3x0uO8Y5vR6K7e9X5w5q2a';

/**
 * Hashes a plaintext password using bcryptjs with the configured cost factor.
 */
export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, AUTH_CONFIG.BCRYPT_ROUNDS);
}

/**
 * Verifies a plaintext password against a stored bcrypt hash.
 * Runs a dummy comparison when hash is absent to prevent user-enumeration timing leaks.
 */
export async function verifyPassword(
  password: string,
  hash: string | null | undefined,
): Promise<boolean> {
  if (!hash) {
    await bcrypt.compare(password, DUMMY_BCRYPT_HASH);
    return false;
  }
  return bcrypt.compare(password, hash);
}

/**
 * Generates a cryptographically random URL-safe token alongside its SHA-256 DB digest.
 * Raw tokens are emailed or set as httpOnly cookies; only hashes are persisted in MongoDB.
 */
export function generateSecureTokenPair(bytes = 32): { rawToken: string; tokenHash: string } {
  const rawToken = crypto.randomBytes(bytes).toString('hex');
  const tokenHash = hashToken(rawToken);
  return { rawToken, tokenHash };
}

/**
 * Computes a deterministic SHA-256 hex digest for single-use DB token lookups.
 */
export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken, 'utf8').digest('hex');
}
