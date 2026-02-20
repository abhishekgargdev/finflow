import type { UserRole } from '@/constants/admin';
import type { RbacAction, RbacResource, WorkspaceRole } from '@/constants/tenancy';
import { ForbiddenError, UnauthorizedError } from '@/lib/errors';

export interface RoleSubject {
  id?: string;
  userId?: string;
  role?: UserRole | string;
}

const ROLE_WEIGHT: Record<UserRole, number> = {
  user: 1,
  admin: 2,
};

const WORKSPACE_ROLE_PERMISSIONS: Record<
  WorkspaceRole,
  Readonly<Record<RbacResource, readonly RbacAction[]>>
> = {
  owner: {
    workspace: ['create', 'read', 'update', 'delete', 'manage', 'export'],
    workspace_member: ['create', 'read', 'update', 'delete', 'manage', 'invite'],
    account: ['create', 'read', 'update', 'delete', 'manage', 'export'],
    transaction: ['create', 'read', 'update', 'delete', 'manage', 'export'],
    expense: ['create', 'read', 'update', 'delete', 'manage', 'export'],
    income: ['create', 'read', 'update', 'delete', 'manage', 'export'],
    transfer: ['create', 'read', 'update', 'delete', 'manage', 'export'],
    category: ['create', 'read', 'update', 'delete', 'manage'],
    budget: ['create', 'read', 'update', 'delete', 'manage'],
    bill: ['create', 'read', 'update', 'delete', 'manage'],
    group: ['create', 'read', 'update', 'delete', 'manage', 'invite'],
    loan: ['create', 'read', 'update', 'delete', 'manage', 'export'],
    investment: ['create', 'read', 'update', 'delete', 'manage', 'export'],
    holding: ['create', 'read', 'update', 'delete', 'manage', 'export'],
    net_worth: ['create', 'read', 'update', 'delete', 'manage', 'export'],
    document: ['create', 'read', 'update', 'delete', 'manage', 'export'],
    media: ['create', 'read', 'update', 'delete', 'manage'],
    report: ['create', 'read', 'update', 'delete', 'manage', 'export'],
    insight: ['create', 'read', 'update', 'delete', 'manage', 'export'],
    goal: ['create', 'read', 'update', 'delete', 'manage'],
    ai: ['create', 'read', 'update', 'delete', 'manage'],
    import_export: ['create', 'read', 'update', 'delete', 'manage', 'export'],
    fx: ['read', 'update', 'manage'],
    notification: ['create', 'read', 'update', 'delete', 'manage'],
    settings: ['read', 'update', 'manage', 'export'],
  },
  editor: {
    workspace: ['read'],
    workspace_member: ['read'],
    account: ['create', 'read', 'update'],
    transaction: ['create', 'read', 'update', 'delete', 'export'],
    expense: ['create', 'read', 'update', 'delete', 'export'],
    income: ['create', 'read', 'update', 'delete', 'export'],
    transfer: ['create', 'read', 'update', 'delete'],
    category: ['create', 'read', 'update'],
    budget: ['create', 'read', 'update', 'delete'],
    bill: ['create', 'read', 'update', 'delete'],
    group: ['create', 'read', 'update', 'invite'],
    loan: ['create', 'read', 'update'],
    investment: ['create', 'read', 'update', 'export'],
    holding: ['create', 'read', 'update', 'export'],
    net_worth: ['create', 'read', 'update', 'export'],
    document: ['create', 'read', 'update'],
    media: ['create', 'read', 'update'],
    report: ['create', 'read', 'export'],
    insight: ['create', 'read', 'update', 'export'],
    goal: ['create', 'read', 'update'],
    ai: ['create', 'read'],
    import_export: ['create', 'read', 'export'],
    fx: ['read'],
    notification: ['read', 'update'],
    settings: ['read', 'update'],
  },
  viewer: {
    workspace: ['read'],
    workspace_member: ['read'],
    account: ['read'],
    transaction: ['read'],
    expense: ['read'],
    income: ['read'],
    transfer: ['read'],
    category: ['read'],
    budget: ['read'],
    bill: ['read'],
    group: ['read'],
    loan: ['read'],
    investment: ['read'],
    holding: ['read'],
    net_worth: ['read'],
    document: ['read'],
    media: ['read'],
    report: ['read'],
    insight: ['read'],
    goal: ['read'],
    ai: ['read'],
    import_export: ['read'],
    fx: ['read'],
    notification: ['read'],
    settings: ['read'],
  },
};

/**
 * Evaluates workspace RBAC permissions for a member role on a target resource.
 */
export function can(
  role: WorkspaceRole | null | undefined,
  action: RbacAction,
  resource: RbacResource,
): boolean {
  if (!role) return false;
  const resourcePermissions = WORKSPACE_ROLE_PERMISSIONS[role]?.[resource];
  if (!resourcePermissions) return false;
  return resourcePermissions.includes(action);
}

/**
 * Enforces a workspace permission and throws UnauthorizedError or ForbiddenError when denied.
 */
export function assertCan(
  role: WorkspaceRole | null | undefined,
  action: RbacAction,
  resource: RbacResource,
): void {
  if (!role) {
    throw new UnauthorizedError('Workspace membership required');
  }
  if (!can(role, action, resource)) {
    throw new ForbiddenError(`Role "${role}" cannot ${action} ${resource}`);
  }
}

/**
 * Edge-safe predicate checking whether a session subject holds at least the required role.
 * Used in Next.js middleware, server layouts, and API route guards.
 */
export function hasRole(subject: RoleSubject | null | undefined, requiredRole: UserRole): boolean {
  if (!subject) return false;
  const normalized: UserRole = subject.role === 'admin' ? 'admin' : 'user';
  return ROLE_WEIGHT[normalized] >= ROLE_WEIGHT[requiredRole];
}

/**
 * Enforces role-based access control on authenticated sessions.
 * Throws UnauthorizedError (401) if unauthenticated or ForbiddenError (403) if role is insufficient.
 */
export function requireRole<T extends RoleSubject>(
  subject: T | null | undefined,
  requiredRole: UserRole,
): T {
  if (!subject) {
    throw new UnauthorizedError('Authentication required');
  }
  if (!hasRole(subject, requiredRole)) {
    throw new ForbiddenError('Owner administrator role required');
  }
  return subject;
}

/**
 * Determines whether a user email matches the configured ADMIN_EMAIL bootstrap variable.
 */
export function isConfiguredAdminEmail(
  email: string,
  adminEmailEnv: string | undefined = process.env.ADMIN_EMAIL,
): boolean {
  if (!adminEmailEnv) return false;
  const normalizedTarget = adminEmailEnv.trim().toLowerCase();
  if (!normalizedTarget || !normalizedTarget.includes('@')) return false;
  return email.trim().toLowerCase() === normalizedTarget;
}

/**
 * Resolves initial or promoted role for a user based on ADMIN_EMAIL configuration.
 */
export function resolveBootstrapRole(
  email: string,
  existingRole: UserRole = 'user',
  adminEmailEnv: string | undefined = process.env.ADMIN_EMAIL,
): UserRole {
  if (existingRole === 'admin') return 'admin';
  return isConfiguredAdminEmail(email, adminEmailEnv) ? 'admin' : 'user';
}
