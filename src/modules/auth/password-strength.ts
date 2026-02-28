export interface PasswordRequirementCheck {
  id: 'length' | 'upper' | 'lower' | 'number' | 'symbol';
  label: string;
  met: boolean;
}

export interface PasswordStrengthResult {
  score: 0 | 1 | 2 | 3 | 4;
  label: 'Very weak' | 'Weak' | 'Fair' | 'Strong' | 'Very strong';
  checks: readonly PasswordRequirementCheck[];
}

/**
 * Pure client-safe evaluator computing password strength score and rule checklist.
 */
export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const checks: PasswordRequirementCheck[] = [
    { id: 'length', label: '8+ characters', met: password.length >= 8 },
    { id: 'upper', label: 'Uppercase letter', met: /[A-Z]/.test(password) },
    { id: 'lower', label: 'Lowercase letter', met: /[a-z]/.test(password) },
    { id: 'number', label: 'Number', met: /[0-9]/.test(password) },
    { id: 'symbol', label: 'Symbol', met: /[^A-Za-z0-9]/.test(password) },
  ];

  const metCount = checks.filter((item) => item.met).length;
  const bonusLength = password.length >= 12 ? 1 : 0;

  let score: 0 | 1 | 2 | 3 | 4 = 0;
  if (password.length === 0) {
    score = 0;
  } else if (metCount <= 2) {
    score = 1;
  } else if (metCount <= 4) {
    score = 2;
  } else if (metCount === 5 && bonusLength === 0) {
    score = 3;
  } else {
    score = 4;
  }

  const labelMap: Record<PasswordStrengthResult['score'], PasswordStrengthResult['label']> = {
    0: 'Very weak',
    1: 'Weak',
    2: 'Fair',
    3: 'Strong',
    4: 'Very strong',
  };

  return {
    score,
    label: labelMap[score],
    checks,
  };
}
