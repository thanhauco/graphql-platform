/**
 * Authorization Module
 * Field-level permissions with role-based access control
 */

import { GraphQLContext, UserContext, Role } from '../common/types';
import { AuthenticationError, AuthorizationError } from '../common/errors';
import { createLogger } from '../observability/logger';
import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { getConfig } from '../common/config';

const logger = createLogger('authorization');
const config = getConfig();

// Permission definitions for field-level access
interface FieldPermission {
  field: string;
  requiredRoles: Role[];
  requiredScopes?: string[];
}

const fieldPermissions: FieldPermission[] = [
  { field: 'User.email', requiredRoles: [Role.ADMIN, Role.USER], requiredScopes: ['read:user'] },
  { field: 'Order.payment', requiredRoles: [Role.ADMIN], requiredScopes: ['read:payment'] },
  { field: 'Product.cost', requiredRoles: [Role.ADMIN] },
];

/**
 * Check if user has required role
 */
export function hasRole(user: UserContext | undefined, requiredRole: Role): boolean {
  if (!user) return false;
  return user.roles.includes(requiredRole) || user.roles.includes(Role.ADMIN);
}

/**
 * Check if user has any of the required roles
 */
export function hasAnyRole(user: UserContext | undefined, requiredRoles: Role[]): boolean {
  if (!user) return false;
  return requiredRoles.some(role => user.roles.includes(role)) || user.roles.includes(Role.ADMIN);
}

/**
 * Check if user has required scope
 */
export function hasScope(user: UserContext | undefined, requiredScope: string): boolean {
  if (!user) return false;
  return user.scopes.includes(requiredScope) || user.scopes.includes('*');
}

/**
 * Require authentication - throws if not authenticated
 */
export function requireAuth(context: GraphQLContext): UserContext {
  if (!context.user) {
    throw new AuthenticationError('Authentication required');
  }
  return context.user;
}

/**
 * Require specific role - throws if not authorized
 */
export function requireRole(context: GraphQLContext, role: Role): UserContext {
  const user = requireAuth(context);
  if (!hasRole(user, role)) {
    throw new AuthorizationError(`Requires ${role} role`);
  }
  return user;
}

/**
 * Check field-level permission
 */
export function checkFieldPermission(
  fieldPath: string,
  user: UserContext | undefined
): boolean {
  const permission = fieldPermissions.find(p => p.field === fieldPath);
  
  if (!permission) {
    return true; // No restriction defined
  }

  if (!user) {
    return false;
  }

  const hasRequiredRole = hasAnyRole(user, permission.requiredRoles);
  const hasRequiredScope = !permission.requiredScopes || 
    permission.requiredScopes.some(scope => hasScope(user, scope));

  return hasRequiredRole && hasRequiredScope;
}

/**
 * Express middleware for JWT authentication
 */
export async function authMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    (req as any).user = undefined;
    return next();
  }

  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer') {
    res.status(401).json({ error: 'Invalid authorization header format' });
    return;
  }

  const token = parts[1];

  try {
    const decoded = jwt.verify(token, config.jwtSecret, {
      issuer: config.jwtIssuer,
      audience: config.jwtAudience,
    }) as any;

    const user: UserContext = {
      userId: decoded.sub,
      email: decoded.email,
      roles: decoded.roles || [Role.USER],
      scopes: decoded.scopes || [],
      tenantId: decoded.tenant_id,
      sessionId: decoded.session_id || decoded.jti,
      iat: decoded.iat,
      exp: decoded.exp,
    };

    (req as any).user = user;
    logger.debug({ userId: user.userId }, 'User authenticated');
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      res.status(401).json({ error: 'Token expired' });
      return;
    }
    if (error instanceof jwt.JsonWebTokenError) {
      res.status(401).json({ error: 'Invalid token' });
      return;
    }
    logger.error({ error }, 'Authentication error');
    res.status(500).json({ error: 'Authentication failed' });
    return;
  }

  next();
}

/**
 * GraphQL directive transformer for @auth directive
 */
export function createAuthDirective() {
  return {
    authDirectiveTypeDefs: `
      directive @auth(requires: Role!) on FIELD_DEFINITION
      directive @hasRole(roles: [Role!]!) on FIELD_DEFINITION
      directive @requiresScope(scopes: [String!]!) on FIELD_DEFINITION
      
      enum Role {
        ADMIN
        MODERATOR
        USER
        GUEST
        SERVICE
      }
    `,

    authDirectiveTransformer: (schema: any) => {
      // In production, would use @graphql-tools/utils mapSchema
      // This is a simplified placeholder
      return schema;
    },
  };
}

/**
 * Resource ownership check
 */
export function isResourceOwner(
  user: UserContext | undefined,
  resourceOwnerId: string
): boolean {
  if (!user) return false;
  return user.userId === resourceOwnerId;
}

/**
 * Combined owner or admin check
 */
export function canAccessResource(
  user: UserContext | undefined,
  resourceOwnerId: string
): boolean {
  if (!user) return false;
  return isResourceOwner(user, resourceOwnerId) || hasRole(user, Role.ADMIN);
}
