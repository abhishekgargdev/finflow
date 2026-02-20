import { z, type ZodType } from 'zod';
import { APP_CONFIG } from '@/constants/app';
import { API_ROUTES } from '@/constants/routes';
import { loginSchema, resetPasswordSchema, signupSchema } from '@/modules/auth/schema';
import { createExpenseSchema } from '@/modules/expenses/schema';
import { createIncomeSchema } from '@/modules/income/schema';
import { registerMediaUploadSchema, signMediaUploadSchema } from '@/modules/media/schema';
import { updateWorkspaceSchema, workspaceDtoSchema } from '@/modules/workspaces/schema';

export interface OpenApiRouteSpec {
  path: string;
  method: 'get' | 'post' | 'patch' | 'delete';
  summary: string;
  tags: string[];
  requestBodySchema?: ZodType;
  responseSchema?: ZodType;
  requiresAuth?: boolean;
  idempotent?: boolean;
}

const HEALTH_RESPONSE_SCHEMA = z.object({
  status: z.enum(['ok', 'degraded']),
  version: z.string(),
});

const FX_CONVERSION_QUERY_SCHEMA = z.object({
  from: z.string().length(3),
  to: z.string().length(3),
  amountMinor: z.number().int(),
  date: z.string().optional(),
});

const FOUNDATION_OPENAPI_ROUTES: readonly OpenApiRouteSpec[] = [
  {
    path: API_ROUTES.HEALTH,
    method: 'get',
    summary: 'Application liveness health check',
    tags: ['System'],
    responseSchema: HEALTH_RESPONSE_SCHEMA,
    requiresAuth: false,
  },
  {
    path: API_ROUTES.AUTH_SIGNUP,
    method: 'post',
    summary: 'Register a new user and provision a personal workspace',
    tags: ['Auth'],
    requestBodySchema: signupSchema,
    requiresAuth: false,
  },
  {
    path: API_ROUTES.AUTH_LOGIN,
    method: 'post',
    summary: 'Authenticate credentials and issue workspace-scoped session cookies',
    tags: ['Auth'],
    requestBodySchema: loginSchema,
    requiresAuth: false,
  },
  {
    path: API_ROUTES.AUTH_RESET_PASSWORD,
    method: 'post',
    summary: 'Reset account password using a single-use token',
    tags: ['Auth'],
    requestBodySchema: resetPasswordSchema,
    requiresAuth: false,
  },
  {
    path: '/api/workspaces/current',
    method: 'get',
    summary: 'Get the active workspace details and current member role',
    tags: ['Workspaces'],
    responseSchema: workspaceDtoSchema,
    requiresAuth: true,
  },
  {
    path: '/api/workspaces/current',
    method: 'patch',
    summary: 'Update active workspace settings with optimistic concurrency and idempotency',
    tags: ['Workspaces'],
    requestBodySchema: updateWorkspaceSchema,
    responseSchema: workspaceDtoSchema,
    requiresAuth: true,
    idempotent: true,
  },
  {
    path: API_ROUTES.EXPENSES,
    method: 'post',
    summary: 'Record a new expense transaction',
    tags: ['Expenses'],
    requestBodySchema: createExpenseSchema,
    requiresAuth: true,
    idempotent: true,
  },
  {
    path: API_ROUTES.INCOME,
    method: 'post',
    summary: 'Record a new income transaction',
    tags: ['Income'],
    requestBodySchema: createIncomeSchema,
    requiresAuth: true,
    idempotent: true,
  },
  {
    path: '/api/fx/rates',
    method: 'get',
    summary: 'Fetch workspace FX rates or convert minor units at a dated rate',
    tags: ['FX'],
    responseSchema: FX_CONVERSION_QUERY_SCHEMA,
    requiresAuth: true,
  },
  {
    path: API_ROUTES.MEDIA_SIGN,
    method: 'post',
    summary: 'Generate a workspace-scoped Cloudinary direct upload signature',
    tags: ['Media'],
    requestBodySchema: signMediaUploadSchema,
    requiresAuth: true,
  },
  {
    path: API_ROUTES.MEDIA_REGISTER,
    method: 'post',
    summary: 'Verify and register a completed media upload in MongoDB',
    tags: ['Media'],
    requestBodySchema: registerMediaUploadSchema,
    requiresAuth: true,
    idempotent: true,
  },
  {
    path: API_ROUTES.MEDIA_USAGE,
    method: 'get',
    summary: 'Retrieve workspace storage utilization and Cloudinary plan quota',
    tags: ['Media'],
    requiresAuth: true,
  },
];

function safeZodToJsonSchema(schema: ZodType): Record<string, unknown> {
  try {
    return z.toJSONSchema(schema, { unrepresentable: 'any' }) as Record<string, unknown>;
  } catch {
    return { type: 'object' };
  }
}

/**
 * Generates an OpenAPI 3.1.0 specification from Zod module schemas.
 */
export function buildOpenApiDocument(routes: readonly OpenApiRouteSpec[] = FOUNDATION_OPENAPI_ROUTES) {
  const paths: Record<string, Record<string, unknown>> = {};

  for (const route of routes) {
    if (!paths[route.path]) {
      paths[route.path] = {};
    }

    const operation: Record<string, unknown> = {
      summary: route.summary,
      tags: route.tags,
      ...(route.requiresAuth ? { security: [{ cookieAuth: [] }] } : {}),
      ...(route.idempotent
        ? {
            parameters: [
              {
                name: 'Idempotency-Key',
                in: 'header',
                required: false,
                schema: { type: 'string', minLength: 8, maxLength: 128 },
                description: 'Optional key enabling 24-hour idempotent response replay',
              },
            ],
          }
        : {}),
      responses: {
        '200': {
          description: 'Standard FinFlow API envelope',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean' },
                  data: route.responseSchema
                    ? safeZodToJsonSchema(route.responseSchema)
                    : { type: 'object', nullable: true },
                  error: { type: 'object', nullable: true },
                  meta: { type: 'object' },
                },
              },
            },
          },
        },
        ...(route.method === 'patch' || route.idempotent
          ? {
              '409': {
                description: 'Optimistic concurrency version conflict or idempotency payload mismatch',
              },
            }
          : {}),
      },
    };

    if (route.requestBodySchema) {
      operation.requestBody = {
        required: true,
        content: {
          'application/json': {
            schema: safeZodToJsonSchema(route.requestBodySchema),
          },
        },
      };
    }

    paths[route.path][route.method] = operation;
  }

  return {
    openapi: '3.1.0',
    info: {
      title: `${APP_CONFIG.NAME} API`,
      version: APP_CONFIG.VERSION,
      description: 'Auto-generated OpenAPI specification derived from Zod validation schemas.',
    },
    servers: [{ url: '/' }],
    components: {
      securitySchemes: {
        cookieAuth: {
          type: 'apiKey',
          in: 'cookie',
          name: APP_CONFIG.SESSION_COOKIE_NAME,
        },
      },
    },
    paths,
  };
}
