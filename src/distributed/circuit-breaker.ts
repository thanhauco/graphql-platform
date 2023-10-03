/**
 * Circuit Breaker
 * Protects services from cascading failures
 */

import { CircuitState, GraphQLContext } from '../common/types';
import { CircuitBreakerError } from '../common/errors';
import { createLogger } from '../observability/logger';
import { circuitBreakerState, circuitBreakerFailures } from '../observability/metrics';

const logger = createLogger('circuit-breaker');

interface CircuitBreakerConfig {
  /** Number of failures before opening circuit */
  failureThreshold: number;
  /** Time in ms before attempting to close circuit */
  resetTimeout: number;
  /** Number of successful calls in half-open to close */
  successThreshold: number;
  /** Time window for counting failures */
  failureWindowMs: number;
}

interface CircuitStats {
  state: CircuitState;
  failures: number[];
  successes: number;
  lastFailure?: Date;
  lastStateChange: Date;
}

const defaultConfig: CircuitBreakerConfig = {
  failureThreshold: 5,
  resetTimeout: 30000,
  successThreshold: 3,
  failureWindowMs: 60000,
};

// Circuit state per service
const circuits = new Map<string, CircuitStats>();

export class CircuitBreaker {
  private readonly serviceName: string;
  private readonly config: CircuitBreakerConfig;

  constructor(serviceName: string, config: Partial<CircuitBreakerConfig> = {}) {
    this.serviceName = serviceName;
    this.config = { ...defaultConfig, ...config };
    
    if (!circuits.has(serviceName)) {
      circuits.set(serviceName, {
        state: CircuitState.CLOSED,
        failures: [],
        successes: 0,
        lastStateChange: new Date(),
      });
    }
  }

  /**
   * Execute a function with circuit breaker protection
   */
  async execute<T>(fn: () => Promise<T>): Promise<T> {
    const stats = circuits.get(this.serviceName)!;

    // Check if circuit is open
    if (stats.state === CircuitState.OPEN) {
      const timeSinceOpen = Date.now() - stats.lastStateChange.getTime();
      
      if (timeSinceOpen < this.config.resetTimeout) {
        circuitBreakerFailures.inc({ service: this.serviceName, reason: 'circuit_open' });
        throw new CircuitBreakerError(this.serviceName, {
          state: stats.state,
          timeSinceOpen,
          resetTimeout: this.config.resetTimeout,
        });
      }

      // Move to half-open state
      this.transitionTo(CircuitState.HALF_OPEN);
    }

    try {
      const result = await fn();
      this.recordSuccess();
      return result;
    } catch (error) {
      this.recordFailure(error as Error);
      throw error;
    }
  }

  /**
   * Record a successful call
   */
  private recordSuccess(): void {
    const stats = circuits.get(this.serviceName)!;

    if (stats.state === CircuitState.HALF_OPEN) {
      stats.successes++;
      
      if (stats.successes >= this.config.successThreshold) {
        this.transitionTo(CircuitState.CLOSED);
      }
    }

    logger.debug({ serviceName: this.serviceName, state: stats.state }, 'Circuit success');
  }

  /**
   * Record a failed call
   */
  private recordFailure(error: Error): void {
    const stats = circuits.get(this.serviceName)!;
    const now = Date.now();

    // Clean old failures outside the window
    stats.failures = stats.failures.filter(
      time => now - time < this.config.failureWindowMs
    );

    stats.failures.push(now);
    stats.lastFailure = new Date();

    circuitBreakerFailures.inc({ service: this.serviceName, reason: 'execution_failed' });

    if (stats.state === CircuitState.HALF_OPEN) {
      // Any failure in half-open opens the circuit
      this.transitionTo(CircuitState.OPEN);
    } else if (stats.failures.length >= this.config.failureThreshold) {
      this.transitionTo(CircuitState.OPEN);
    }

    logger.warn(
      { 
        serviceName: this.serviceName, 
        state: stats.state, 
        failureCount: stats.failures.length,
        error: error.message 
      },
      'Circuit failure recorded'
    );
  }

  /**
   * Transition circuit to new state
   */
  private transitionTo(newState: CircuitState): void {
    const stats = circuits.get(this.serviceName)!;
    const oldState = stats.state;

    stats.state = newState;
    stats.lastStateChange = new Date();
    
    if (newState === CircuitState.CLOSED) {
      stats.failures = [];
      stats.successes = 0;
    } else if (newState === CircuitState.HALF_OPEN) {
      stats.successes = 0;
    }

    circuitBreakerState.set({ service: this.serviceName }, 
      newState === CircuitState.CLOSED ? 0 : newState === CircuitState.HALF_OPEN ? 1 : 2
    );

    logger.info(
      { serviceName: this.serviceName, oldState, newState },
      'Circuit state changed'
    );
  }

  /**
   * Get current circuit state
   */
  getState(): CircuitStats {
    return { ...circuits.get(this.serviceName)! };
  }

  /**
   * Force circuit to open (for manual intervention)
   */
  forceOpen(): void {
    this.transitionTo(CircuitState.OPEN);
  }

  /**
   * Force circuit to close (for manual intervention)
   */
  forceClose(): void {
    this.transitionTo(CircuitState.CLOSED);
  }
}

/**
 * Create a circuit breaker for a service
 */
export function createCircuitBreaker(
  serviceName: string,
  config?: Partial<CircuitBreakerConfig>
): CircuitBreaker {
  return new CircuitBreaker(serviceName, config);
}

/**
 * Decorator for circuit breaker protection
 */
export function withCircuitBreaker(serviceName: string) {
  const breaker = createCircuitBreaker(serviceName);
  
  return function <T extends (...args: any[]) => Promise<any>>(fn: T): T {
    return (async (...args: any[]) => {
      return breaker.execute(() => fn(...args));
    }) as T;
  };
}
