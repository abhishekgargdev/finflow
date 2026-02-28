import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { evaluatePasswordStrength } from '@/modules/auth/password-strength';
import { generateSecureTokenPair, hashPassword, hashToken, verifyPassword } from '@/modules/auth/password';
import {
  changePasswordSchema,
  loginSchema,
  resetPasswordSchema,
  signupSchema,
} from '@/modules/auth/schema';

describe('Auth password & token utilities', () => {
  it('scores password strength across weak, fair, strong, and very strong tiers', () => {
    assert.equal(evaluatePasswordStrength('').score, 0);
    assert.equal(evaluatePasswordStrength('abc').score, 1);
    assert.equal(evaluatePasswordStrength('Abcdef12').score, 2);
    assert.equal(evaluatePasswordStrength('Abcdef1!').score, 3);
    assert.equal(evaluatePasswordStrength('FinFlow!2026Secure').score, 4);
    assert.equal(
      evaluatePasswordStrength('FinFlow!2026Secure').checks.every((check) => check.met),
      true,
    );
  });

  it('hashes and verifies passwords with bcrypt and rejects wrong passwords', async () => {
    const hash = await hashPassword('FinFlow!2026');
    assert.notEqual(hash, 'FinFlow!2026');
    assert.equal(await verifyPassword('FinFlow!2026', hash), true);
    assert.equal(await verifyPassword('WrongPass!2026', hash), false);
    assert.equal(await verifyPassword('FinFlow!2026', null), false);
  });

  it('produces unique random tokens with deterministic SHA-256 hashes', () => {
    const first = generateSecureTokenPair();
    const second = generateSecureTokenPair();
    assert.notEqual(first.rawToken, second.rawToken);
    assert.equal(first.tokenHash, hashToken(first.rawToken));
    assert.equal(first.tokenHash.length, 64);
  });
});

describe('Auth Zod schemas', () => {
  it('validates signup payloads and enforces password policy & match', () => {
    const valid = signupSchema.safeParse({
      name: 'Aarav Sharma',
      email: 'AARAV@Example.com',
      password: 'FinFlow!2026',
      confirmPassword: 'FinFlow!2026',
      currency: 'INR',
    });
    assert.equal(valid.success, true);
    if (valid.success) {
      assert.equal(valid.data.email, 'aarav@example.com');
    }

    const shortName = signupSchema.safeParse({
      name: 'A',
      email: 'a@example.com',
      password: 'FinFlow!2026',
      confirmPassword: 'FinFlow!2026',
    });
    assert.equal(shortName.success, false);

    const mismatch = signupSchema.safeParse({
      name: 'Aarav Sharma',
      email: 'aarav@example.com',
      password: 'FinFlow!2026',
      confirmPassword: 'FinFlow!2027',
    });
    assert.equal(mismatch.success, false);

    const weakPassword = signupSchema.safeParse({
      name: 'Aarav Sharma',
      email: 'aarav@example.com',
      password: 'weakpassword',
      confirmPassword: 'weakpassword',
    });
    assert.equal(weakPassword.success, false);
  });

  it('normalizes login emails and validates reset/change password schemas', () => {
    const login = loginSchema.safeParse({
      email: '  USER@Example.COM ',
      password: 'any-non-empty-password',
      rememberMe: true,
    });
    assert.equal(login.success, true);
    if (login.success) {
      assert.equal(login.data.email, 'user@example.com');
      assert.equal(login.data.rememberMe, true);
    }

    const badReset = resetPasswordSchema.safeParse({
      token: 'short',
      password: 'FinFlow!2026',
      confirmPassword: 'FinFlow!2026',
    });
    assert.equal(badReset.success, false);

    const sameChange = changePasswordSchema.safeParse({
      currentPassword: 'FinFlow!2026',
      newPassword: 'FinFlow!2026',
      confirmNewPassword: 'FinFlow!2026',
    });
    assert.equal(sameChange.success, false);
  });
});
