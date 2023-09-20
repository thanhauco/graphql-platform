/**
 * Common type definitions for the GraphQL platform
 */

// User context from JWT/authentication
export interface UserContext {
  userId: string;
  email: string;
  roles: Role[];
  scopes: string[];
  tenantId?: string;
  sessionId: string;
  iat: number;
  exp: number;
}

export enum Role {
  ADMIN = 'admin',
  USER = 'user',
  MODERATOR = 'moderator',
  SERVICE = 'service',
  GUEST = 'guest'
}

// GraphQL context passed through resolvers
export interface GraphQLContext {
  user?: UserContext;
  requestId: string;
  startTime: number;
  clientIp: string;
  userAgent: string;
  operationName?: string;
}

// Service health status
export interface HealthStatus {
  status: 'healthy' | 'degraded' | 'unhealthy';
  version: string;
  uptime: number;
  checks: HealthCheck[];
}

export interface HealthCheck {
  name: string;
  status: 'pass' | 'fail' | 'warn';
  latencyMs?: number;
  message?: string;
}

// Rate limiting configuration
export interface RateLimitConfig {
  windowMs: number;
  maxRequests: number;
  keyPrefix: string;
  skipFailedRequests: boolean;
}

// Circuit breaker states
export enum CircuitState {
  CLOSED = 'closed',
  OPEN = 'open',
  HALF_OPEN = 'half_open'
}

// Retry configuration
export interface RetryConfig {
  maxAttempts: number;
  baseDelayMs: number;
  maxDelayMs: number;
  jitterFactor: number;
  retryableErrors: string[];
}

// Metrics labels for Prometheus
export interface MetricLabels {
  operation: string;
  service: string;
  status: 'success' | 'error';
  errorType?: string;
}

// Span attributes for tracing
export interface SpanAttributes {
  'graphql.operation.name': string;
  'graphql.operation.type': 'query' | 'mutation' | 'subscription';
  'graphql.document': string;
  'user.id'?: string;
  'tenant.id'?: string;
}

// Schema version metadata
export interface SchemaVersion {
  version: string;
  hash: string;
  publishedAt: Date;
  publishedBy: string;
  changeLog: string;
  breakingChanges: BreakingChange[];
}

export interface BreakingChange {
  type: 'FIELD_REMOVED' | 'TYPE_REMOVED' | 'ARG_REMOVED' | 'TYPE_CHANGED';
  path: string;
  description: string;
}

// Subgraph configuration
export interface SubgraphConfig {
  name: string;
  url: string;
  healthCheckPath: string;
  timeout: number;
  retryConfig: RetryConfig;
}
