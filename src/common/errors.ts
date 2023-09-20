/**
 * Custom error classes for the GraphQL platform
 */

export class BaseError extends Error {
  public readonly code: string;
  public readonly statusCode: number;
  public readonly isOperational: boolean;
  public readonly context?: Record<string, unknown>;

  constructor(
    message: string,
    code: string,
    statusCode: number = 500,
    isOperational: boolean = true,
    context?: Record<string, unknown>
  ) {
    super(message);
    this.name = this.constructor.name;
    this.code = code;
    this.statusCode = statusCode;
    this.isOperational = isOperational;
    this.context = context;
    Error.captureStackTrace(this, this.constructor);
  }
}

export class AuthenticationError extends BaseError {
  constructor(message: string = 'Authentication required', context?: Record<string, unknown>) {
    super(message, 'UNAUTHENTICATED', 401, true, context);
  }
}

export class AuthorizationError extends BaseError {
  constructor(message: string = 'Insufficient permissions', context?: Record<string, unknown>) {
    super(message, 'FORBIDDEN', 403, true, context);
  }
}

export class RateLimitError extends BaseError {
  public readonly retryAfter: number;

  constructor(retryAfter: number, context?: Record<string, unknown>) {
    super('Rate limit exceeded', 'RATE_LIMIT_EXCEEDED', 429, true, context);
    this.retryAfter = retryAfter;
  }
}

export class ValidationError extends BaseError {
  public readonly validationErrors: ValidationIssue[];

  constructor(validationErrors: ValidationIssue[], context?: Record<string, unknown>) {
    super('Validation failed', 'VALIDATION_ERROR', 400, true, context);
    this.validationErrors = validationErrors;
  }
}

export interface ValidationIssue {
  field: string;
  message: string;
  code: string;
}

export class CircuitBreakerError extends BaseError {
  constructor(serviceName: string, context?: Record<string, unknown>) {
    super(
      `Service ${serviceName} is temporarily unavailable`,
      'CIRCUIT_OPEN',
      503,
      true,
      context
    );
  }
}

export class QueryComplexityError extends BaseError {
  public readonly complexity: number;
  public readonly maxComplexity: number;

  constructor(complexity: number, maxComplexity: number, context?: Record<string, unknown>) {
    super(
      `Query complexity ${complexity} exceeds maximum allowed ${maxComplexity}`,
      'QUERY_TOO_COMPLEX',
      400,
      true,
      context
    );
    this.complexity = complexity;
    this.maxComplexity = maxComplexity;
  }
}

export class QueryDepthError extends BaseError {
  public readonly depth: number;
  public readonly maxDepth: number;

  constructor(depth: number, maxDepth: number, context?: Record<string, unknown>) {
    super(
      `Query depth ${depth} exceeds maximum allowed ${maxDepth}`,
      'QUERY_TOO_DEEP',
      400,
      true,
      context
    );
    this.depth = depth;
    this.maxDepth = maxDepth;
  }
}

export class ServiceUnavailableError extends BaseError {
  constructor(serviceName: string, context?: Record<string, unknown>) {
    super(
      `Service ${serviceName} is unavailable`,
      'SERVICE_UNAVAILABLE',
      503,
      true,
      context
    );
  }
}

export class TimeoutError extends BaseError {
  constructor(operation: string, timeoutMs: number, context?: Record<string, unknown>) {
    super(
      `Operation ${operation} timed out after ${timeoutMs}ms`,
      'TIMEOUT',
      504,
      true,
      context
    );
  }
}

export function isOperationalError(error: Error): boolean {
  if (error instanceof BaseError) {
    return error.isOperational;
  }
  return false;
}
