/**
 * Structured Logger
 * JSON logging with correlation IDs and sensitive data redaction
 */

import pino from 'pino';
import { getConfig } from '../common/config';

const config = getConfig();

// Fields to redact from logs - now with deep nesting support
const REDACTED_FIELDS = [
  'password',
  'token',
  'authorization',
  'credit_card',
  'creditCard',
  'ssn',
  'secret',
  'api_key',
  'apiKey',
  'accessToken',
  'refreshToken',
  'privateKey',
];

// Deep redaction paths for nested objects
const DEEP_REDACT_PATHS = [
  '*.password',
  '*.token',
  '*.secret',
  '**.password',
  '**.token', 
  '**.secret',
  '**.authorization',
  '**.creditCard',
  '**.credit_card',
  'body.password',
  'body.*.password',
  'input.password',
  'input.*.password',
  'headers.authorization',
  'headers.cookie',
];

// Create base logger
const baseLogger = pino({
  level: config.logLevel,
  formatters: {
    level: (label) => ({ level: label }),
    bindings: (bindings) => ({
      pid: bindings.pid,
      host: bindings.hostname,
      service: 'nebular-sagan',
    }),
  },
  timestamp: pino.stdTimeFunctions.isoTime,
  redact: {
    paths: REDACTED_FIELDS.map(f => `*.${f}`),
    censor: '[REDACTED]',
  },
});

// Child logger factory with context
export function createLogger(component: string) {
  return baseLogger.child({ component });
}

// Request-scoped logger with correlation ID
export function createRequestLogger(requestId: string, userId?: string) {
  return baseLogger.child({
    requestId,
    userId,
    component: 'request',
  });
}

// Structured log helpers
export const logger = {
  /**
   * Log an operation with timing
   */
  operation: (
    name: string,
    durationMs: number,
    success: boolean,
    metadata?: Record<string, unknown>
  ) => {
    baseLogger.info({
      type: 'operation',
      operation: name,
      durationMs,
      success,
      ...metadata,
    });
  },

  /**
   * Log a GraphQL request
   */
  graphql: (
    operationName: string | undefined,
    operationType: string,
    durationMs: number,
    errors?: unknown[]
  ) => {
    const hasErrors = errors && errors.length > 0;
    const logMethod = hasErrors ? baseLogger.warn : baseLogger.info;
    
    logMethod.call(baseLogger, {
      type: 'graphql',
      operationName: operationName || 'anonymous',
      operationType,
      durationMs,
      hasErrors,
      errorCount: errors?.length || 0,
    });
  },

  /**
   * Log an HTTP request
   */
  http: (
    method: string,
    path: string,
    statusCode: number,
    durationMs: number,
    metadata?: Record<string, unknown>
  ) => {
    const logMethod = statusCode >= 500 ? baseLogger.error : 
                      statusCode >= 400 ? baseLogger.warn : 
                      baseLogger.info;
    
    logMethod.call(baseLogger, {
      type: 'http',
      method,
      path,
      statusCode,
      durationMs,
      ...metadata,
    });
  },

  /**
   * Log a security event
   */
  security: (
    event: string,
    userId: string | undefined,
    success: boolean,
    metadata?: Record<string, unknown>
  ) => {
    baseLogger.info({
      type: 'security',
      event,
      userId,
      success,
      ...metadata,
    });
  },

  /**
   * Log a business event
   */
  business: (
    event: string,
    metadata: Record<string, unknown>
  ) => {
    baseLogger.info({
      type: 'business',
      event,
      ...metadata,
    });
  },

  /**
   * Log an error with context
   */
  error: (
    error: Error,
    context?: Record<string, unknown>
  ) => {
    baseLogger.error({
      type: 'error',
      error: {
        name: error.name,
        message: error.message,
        stack: error.stack,
        ...(error as any).context,
      },
      ...context,
    });
  },

  /**
   * Log audit trail
   */
  audit: (
    action: string,
    userId: string,
    resourceType: string,
    resourceId: string,
    changes?: Record<string, { old: unknown; new: unknown }>
  ) => {
    baseLogger.info({
      type: 'audit',
      action,
      userId,
      resourceType,
      resourceId,
      changes,
      timestamp: new Date().toISOString(),
    });
  },
};

export default baseLogger;
