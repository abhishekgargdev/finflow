/**
 * Safe recursive-descent arithmetic expression parser and evaluator for
 * user-defined Insights Studio calculated fields.
 * Never uses eval(), new Function(), or dynamic code execution.
 */

export type ExprToken =
  | { type: 'number'; value: number; pos: number }
  | { type: 'ident'; value: string; pos: number }
  | { type: 'op'; value: '+' | '-' | '*' | '/'; pos: number }
  | { type: 'lparen'; pos: number }
  | { type: 'rparen'; pos: number }
  | { type: 'comma'; pos: number }
  | { type: 'eof'; pos: number };

export type ExprNode =
  | { kind: 'number'; value: number }
  | { kind: 'ident'; name: string }
  | { kind: 'unary'; op: '+' | '-'; operand: ExprNode }
  | { kind: 'binary'; op: '+' | '-' | '*' | '/'; left: ExprNode; right: ExprNode }
  | { kind: 'call'; fn: AllowedMathFn; args: ExprNode[] };

const ALLOWED_FUNCTIONS = ['abs', 'min', 'max', 'round', 'floor', 'ceil', 'safe_div'] as const;
type AllowedMathFn = (typeof ALLOWED_FUNCTIONS)[number];
const ALLOWED_FN_SET = new Set<string>(ALLOWED_FUNCTIONS);

const MAX_EXPRESSION_LENGTH = 240;
const MAX_AST_NODES = 80;

export class ExpressionParseError extends Error {
  public readonly position: number;

  constructor(message: string, position = 0) {
    super(message);
    this.name = 'ExpressionParseError';
    this.position = position;
  }
}

export function tokenizeExpression(input: string): ExprToken[] {
  if (input.length > MAX_EXPRESSION_LENGTH) {
    throw new ExpressionParseError(
      `Formula exceeds maximum length of ${MAX_EXPRESSION_LENGTH} characters`,
      MAX_EXPRESSION_LENGTH,
    );
  }

  const tokens: ExprToken[] = [];
  let i = 0;

  while (i < input.length) {
    const ch = input[i];

    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }

    if (/[0-9.]/.test(ch)) {
      const start = i;
      let dotCount = 0;
      while (i < input.length && /[0-9.]/.test(input[i])) {
        if (input[i] === '.') dotCount += 1;
        i += 1;
      }
      const raw = input.slice(start, i);
      const parsed = Number(raw);
      if (dotCount > 1 || !Number.isFinite(parsed)) {
        throw new ExpressionParseError(`Invalid number "${raw}"`, start);
      }
      tokens.push({ type: 'number', value: parsed, pos: start });
      continue;
    }

    if (/[a-zA-Z_]/.test(ch)) {
      const start = i;
      while (i < input.length && /[a-zA-Z0-9_]/.test(input[i])) {
        i += 1;
      }
      const ident = input.slice(start, i);
      tokens.push({ type: 'ident', value: ident, pos: start });
      continue;
    }

    if (ch === '+' || ch === '-' || ch === '*' || ch === '/') {
      tokens.push({ type: 'op', value: ch, pos: i });
      i += 1;
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'lparen', pos: i });
      i += 1;
      continue;
    }

    if (ch === ')') {
      tokens.push({ type: 'rparen', pos: i });
      i += 1;
      continue;
    }

    if (ch === ',') {
      tokens.push({ type: 'comma', pos: i });
      i += 1;
      continue;
    }

    throw new ExpressionParseError(`Unexpected character "${ch}" in formula`, i);
  }

  tokens.push({ type: 'eof', pos: input.length });
  return tokens;
}

class Parser {
  private readonly tokens: ExprToken[];
  private cursor = 0;
  private nodeCount = 0;

  constructor(tokens: ExprToken[]) {
    this.tokens = tokens;
  }

  private peek(): ExprToken {
    return this.tokens[this.cursor] ?? { type: 'eof', pos: 0 };
  }

  private advance(): ExprToken {
    const tok = this.peek();
    if (this.cursor < this.tokens.length - 1) {
      this.cursor += 1;
    }
    return tok;
  }

  private bumpNodes(pos: number): void {
    this.nodeCount += 1;
    if (this.nodeCount > MAX_AST_NODES) {
      throw new ExpressionParseError('Formula is too complex', pos);
    }
  }

  public parse(): ExprNode {
    const expr = this.parseAddSub();
    const trailing = this.peek();
    if (trailing.type !== 'eof') {
      throw new ExpressionParseError(`Unexpected token near position ${trailing.pos}`, trailing.pos);
    }
    return expr;
  }

  private parseAddSub(): ExprNode {
    let left = this.parseMulDiv();
    while (true) {
      const tok = this.peek();
      if (tok.type === 'op' && (tok.value === '+' || tok.value === '-')) {
        this.advance();
        const right = this.parseMulDiv();
        this.bumpNodes(tok.pos);
        left = { kind: 'binary', op: tok.value, left, right };
      } else {
        break;
      }
    }
    return left;
  }

  private parseMulDiv(): ExprNode {
    let left = this.parseUnary();
    while (true) {
      const tok = this.peek();
      if (tok.type === 'op' && (tok.value === '*' || tok.value === '/')) {
        this.advance();
        const right = this.parseUnary();
        this.bumpNodes(tok.pos);
        left = { kind: 'binary', op: tok.value, left, right };
      } else {
        break;
      }
    }
    return left;
  }

  private parseUnary(): ExprNode {
    const tok = this.peek();
    if (tok.type === 'op' && (tok.value === '+' || tok.value === '-')) {
      this.advance();
      const operand = this.parseUnary();
      this.bumpNodes(tok.pos);
      return { kind: 'unary', op: tok.value, operand };
    }
    return this.parsePrimary();
  }

  private parsePrimary(): ExprNode {
    const tok = this.peek();

    if (tok.type === 'number') {
      this.advance();
      this.bumpNodes(tok.pos);
      return { kind: 'number', value: tok.value };
    }

    if (tok.type === 'ident') {
      this.advance();
      if (this.peek().type === 'lparen') {
        const fnName = tok.value.toLowerCase();
        if (!ALLOWED_FN_SET.has(fnName)) {
          throw new ExpressionParseError(
            `Function "${tok.value}" is not permitted. Allowed functions: ${ALLOWED_FUNCTIONS.join(', ')}`,
            tok.pos,
          );
        }
        this.advance(); // consume '('
        const args: ExprNode[] = [];
        if (this.peek().type !== 'rparen') {
          args.push(this.parseAddSub());
          while (this.peek().type === 'comma') {
            this.advance();
            args.push(this.parseAddSub());
          }
        }
        const close = this.peek();
        if (close.type !== 'rparen') {
          throw new ExpressionParseError('Missing closing parenthesis ")"', close.pos);
        }
        this.advance();
        if (args.length === 0 || args.length > 4) {
          throw new ExpressionParseError(`Function "${fnName}" expects 1 to 4 arguments`, tok.pos);
        }
        this.bumpNodes(tok.pos);
        return { kind: 'call', fn: fnName as AllowedMathFn, args };
      }

      this.bumpNodes(tok.pos);
      return { kind: 'ident', name: tok.value };
    }

    if (tok.type === 'lparen') {
      this.advance();
      const inner = this.parseAddSub();
      const close = this.peek();
      if (close.type !== 'rparen') {
        throw new ExpressionParseError('Missing closing parenthesis ")"', close.pos);
      }
      this.advance();
      return inner;
    }

    throw new ExpressionParseError('Expected a metric name, number, or "("', tok.pos);
  }
}

export function parseFormula(formula: string): ExprNode {
  const trimmed = formula.trim();
  if (!trimmed) {
    throw new ExpressionParseError('Formula cannot be empty', 0);
  }
  const tokens = tokenizeExpression(trimmed);
  return new Parser(tokens).parse();
}

export function extractFormulaIdentifiers(node: ExprNode, out = new Set<string>()): Set<string> {
  switch (node.kind) {
    case 'ident':
      out.add(node.name);
      return out;
    case 'unary':
      return extractFormulaIdentifiers(node.operand, out);
    case 'binary':
      extractFormulaIdentifiers(node.left, out);
      extractFormulaIdentifiers(node.right, out);
      return out;
    case 'call':
      for (const arg of node.args) {
        extractFormulaIdentifiers(arg, out);
      }
      return out;
    case 'number':
      return out;
  }
}

/**
 * Validates formula syntax and ensures every identifier references a whitelisted metric.
 */
export function validateFormula(
  formula: string,
  allowedIdentifiers: ReadonlySet<string>,
): { valid: true; ast: ExprNode; identifiers: string[] } | { valid: false; error: string } {
  try {
    const ast = parseFormula(formula);
    const ids = Array.from(extractFormulaIdentifiers(ast));
    const unknown = ids.filter((id) => !allowedIdentifiers.has(id));
    if (unknown.length > 0) {
      return {
        valid: false,
        error: `Unknown metric identifier(s): ${unknown.join(', ')}. Available: ${Array.from(allowedIdentifiers).join(', ') || 'none'}`,
      };
    }
    return { valid: true, ast, identifiers: ids };
  } catch (error) {
    return {
      valid: false,
      error: error instanceof Error ? error.message : 'Invalid formula syntax',
    };
  }
}

/**
 * Evaluates a parsed AST safely against a numeric context map.
 * Division by zero gracefully yields 0 so charts never render NaN/Infinity.
 */
export function evaluateFormulaAst(node: ExprNode, context: Readonly<Record<string, number>>): number {
  switch (node.kind) {
    case 'number':
      return node.value;
    case 'ident': {
      const val = context[node.name];
      return typeof val === 'number' && Number.isFinite(val) ? val : 0;
    }
    case 'unary': {
      const inner = evaluateFormulaAst(node.operand, context);
      return node.op === '-' ? -inner : inner;
    }
    case 'binary': {
      const l = evaluateFormulaAst(node.left, context);
      const r = evaluateFormulaAst(node.right, context);
      switch (node.op) {
        case '+':
          return l + r;
        case '-':
          return l - r;
        case '*':
          return l * r;
        case '/':
          return r === 0 ? 0 : l / r;
      }
    }
    case 'call': {
      const vals = node.args.map((arg) => evaluateFormulaAst(arg, context));
      switch (node.fn) {
        case 'abs':
          return Math.abs(vals[0] ?? 0);
        case 'round':
          return Math.round(vals[0] ?? 0);
        case 'floor':
          return Math.floor(vals[0] ?? 0);
        case 'ceil':
          return Math.ceil(vals[0] ?? 0);
        case 'min':
          return Math.min(...vals);
        case 'max':
          return Math.max(...vals);
        case 'safe_div': {
          const num = vals[0] ?? 0;
          const den = vals[1] ?? 0;
          const fallback = vals[2] ?? 0;
          return den === 0 ? fallback : num / den;
        }
      }
    }
  }
}
