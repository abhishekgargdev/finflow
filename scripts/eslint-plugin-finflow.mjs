/**
 * Custom FinFlow ESLint plugin rules.
 * Blocks rendered `TODO-VERIFY` markers inside JSX nodes and `src/content/**` modules.
 */

const FORBIDDEN_MARKER = 'TODO-VERIFY';

function normalizeFilename(filename) {
  return String(filename || '').replace(/\\/g, '/');
}

function isContentModule(filename) {
  const normalized = normalizeFilename(filename);
  return normalized.includes('/src/content/') && !normalized.includes('/__tests__/');
}

export const finflowPlugin = {
  meta: {
    name: 'eslint-plugin-finflow',
    version: '1.0.0',
  },
  rules: {
    'no-todo-verify-in-rendered': {
      meta: {
        type: 'problem',
        docs: {
          description:
            'Disallow TODO-VERIFY placeholder strings inside rendered JSX or src/content/* files.',
        },
        schema: [],
        messages: {
          forbiddenMarker:
            'Do not render "TODO-VERIFY" in JSX or content modules. Move internal reminders into source comments instead.',
        },
      },
      create(context) {
        const filename = context.filename ?? context.getFilename();
        const inContentFile = isContentModule(filename);

        function checkText(node, raw) {
          if (typeof raw === 'string' && raw.includes(FORBIDDEN_MARKER)) {
            context.report({ node, messageId: 'forbiddenMarker' });
          }
        }

        return {
          JSXText(node) {
            checkText(node, node.value);
          },
          JSXAttribute(node) {
            if (node.value && node.value.type === 'Literal') {
              checkText(node.value, node.value.value);
            }
          },
          JSXExpressionContainer(node) {
            if (node.expression.type === 'Literal') {
              checkText(node.expression, node.expression.value);
            } else if (node.expression.type === 'TemplateLiteral') {
              for (const quasi of node.expression.quasis) {
                checkText(quasi, quasi.value.raw);
              }
            }
          },
          Literal(node) {
            if (inContentFile && typeof node.value === 'string') {
              checkText(node, node.value);
            }
          },
          TemplateElement(node) {
            if (inContentFile) {
              checkText(node, node.value.raw);
            }
          },
        };
      },
    },
  },
};

export default finflowPlugin;
