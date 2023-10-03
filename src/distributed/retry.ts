/**
 * Retry Module
 * Exponential backoff with jitter for resilient operations
 */

import { RetryConfig } from '../common/types';
import { createLogger } from '../observability/logger';
import { retryAttempts, retrySuccesses, retryFailures } from '../observability/metrics';

const logger = createLogger('retry');

const defaultConfig: RetryConfig = {
  maxAttempts: 3,
  baseDelayMs: 100,
  maxDelayMs: 10000,
  jitterFactor: 0.3,
  retryableErrors: [
    'ECONNRESET',
    'ETIMEDOUT',
    'ECONNREFUSED',
    'NETWORK_ERROR',
    'SERVICE_UNAVAILABLE',
  ],
};

interface RetryState {
  attempt: number;
  totalDelayMs: number;
  errors: Error[];
}

/**
 * Calculate delay with exponential backoff and jitter
 */
function calculateDelay(attempt: number, config: RetryConfig): number {
  // Exponential backoff: baseDelay * 2^attempt
  const exponentialDelay = config.baseDelayMs * Math.pow(2, attempt);
  
  // Cap at max delay
  const cappedDelay = Math.min(exponentialDelay, config.maxDelayMs);
  
  // Add jitter to prevent thundering herd
  const jitter = cappedDelay * config.jitterFactor * (Math.random() * 2 - 1);
  
  return Math.max(0, cappedDelay + jitter);
}

/**
 * Check if an error is retryable
 */
function isRetryable(error: Error, config: RetryConfig): boolean {
  const errorCode = (error as any).code || '';
  const errorName = error.name;
  
  return config.retryableErrors.some(
    code => errorCode === code || errorName === code || error.message.includes(code)
  );
}

/**
 * Sleep for specified milliseconds
 */
function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Execute a function with retry logic
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  config: Partial<RetryConfig> = {},
  operationName: string = 'unknown'
): Promise<T> {
  const mergedConfig = { ...defaultConfig, ...config };
  const state: RetryState = {
    attempt: 0,
    totalDelayMs: 0,
    errors: [],
  };

  while (state.attempt < mergedConfig.maxAttempts) {
    try {
      const result = await fn();
      
      if (state.attempt > 0) {
        retrySuccesses.inc({ operation: operationName, attempt: state.attempt });
        logger.info(
          { operationName, attempt: state.attempt, totalDelayMs: state.totalDelayMs },
          'Operation succeeded after retry'
        );
      }
      
      return result;
    } catch (error) {
      state.errors.push(error as Error);
      state.attempt++;

      retryAttempts.inc({ operation: operationName, attempt: state.attempt });

      // Check if we should retry
      if (state.attempt >= mergedConfig.maxAttempts) {
        logger.error(
          { 
            operationName, 
            attempt: state.attempt, 
            error: (error as Error).message,
            errors: state.errors.map(e => e.message)
          },
          'Max retry attempts reached'
        );
        retryFailures.inc({ operation: operationName });
        throw error;
      }

      if (!isRetryable(error as Error, mergedConfig)) {
        logger.warn(
          { operationName, error: (error as Error).message },
          'Non-retryable error encountered'
        );
        retryFailures.inc({ operation: operationName });
        throw error;
      }

      // Calculate delay and wait
      const delay = calculateDelay(state.attempt - 1, mergedConfig);
      state.totalDelayMs += delay;

      logger.debug(
        { 
          operationName, 
          attempt: state.attempt, 
          delay, 
          error: (error as Error).message 
        },
        'Retrying after delay'
      );

      await sleep(delay);
    }
  }

  // Should never reach here
  throw state.errors[state.errors.length - 1];
}

/**
 * Retry decorator
 */
export function retry(config: Partial<RetryConfig> = {}) {
  return function <T extends (...args: any[]) => Promise<any>>(
    target: any,
    propertyKey: string,
    descriptor: TypedPropertyDescriptor<T>
  ): TypedPropertyDescriptor<T> {
    const originalMethod = descriptor.value!;
    
    descriptor.value = async function (...args: any[]) {
      return withRetry(
        () => originalMethod.apply(this, args),
        config,
        propertyKey
      );
    } as T;
    
    return descriptor;
  };
}

/**
 * Retry with idempotency key
 */
export async function withIdempotentRetry<T>(
  fn: (idempotencyKey: string) => Promise<T>,
  idempotencyKey: string,
  config: Partial<RetryConfig> = {},
  operationName: string = 'unknown'
): Promise<T> {
  return withRetry(
    () => fn(idempotencyKey),
    config,
    operationName
  );
}

/**
 * Create a retryable function wrapper
 */
export function createRetryable<T extends (...args: any[]) => Promise<any>>(
  fn: T,
  config: Partial<RetryConfig> = {},
  operationName?: string
): T {
  return (async (...args: any[]) => {
    return withRetry(
      () => fn(...args),
      config,
      operationName || fn.name
    );
  }) as T;
}
