/**
 * Prometheus Metrics
 * Custom metrics for GraphQL operations and infrastructure
 */

import { Registry, Counter, Histogram, Gauge, collectDefaultMetrics } from 'prom-client';
import { ApolloServerPlugin } from '@apollo/server';
import { GraphQLContext } from '../common/types';

// Create a custom registry
export const metricsRegistry = new Registry();

// Collect default Node.js metrics
collectDefaultMetrics({ register: metricsRegistry });

// ============================================================================
// HTTP Metrics
// ============================================================================

export const httpRequestsTotal = new Counter({
  name: 'http_requests_total',
  help: 'Total number of HTTP requests',
  labelNames: ['method', 'path', 'status'],
  registers: [metricsRegistry],
});

export const httpRequestDuration = new Histogram({
  name: 'http_request_duration_seconds',
  help: 'HTTP request duration in seconds',
  labelNames: ['method', 'path', 'status'],
  buckets: [0.001, 0.005, 0.01, 0.05, 0.1, 0.5, 1, 5],
  registers: [metricsRegistry],
});

// ============================================================================
// GraphQL Metrics
// ============================================================================

export const graphqlRequestsTotal = new Counter({
  name: 'graphql_requests_total',
  help: 'Total number of GraphQL requests',
  labelNames: ['operation_type', 'operation_name', 'status'],
  registers: [metricsRegistry],
});

export const graphqlRequestDuration = new Histogram({
  name: 'graphql_request_duration_seconds',
  help: 'GraphQL request duration in seconds',
  labelNames: ['operation_type', 'operation_name'],
  buckets: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
  registers: [metricsRegistry],
});

export const graphqlErrors = new Counter({
  name: 'graphql_errors_total',
  help: 'Total number of GraphQL errors',
  labelNames: ['operation_name', 'error_type'],
  registers: [metricsRegistry],
});

export const graphqlFieldResolutions = new Counter({
  name: 'graphql_field_resolutions_total',
  help: 'Total number of field resolutions',
  labelNames: ['type', 'field'],
  registers: [metricsRegistry],
});

// ============================================================================
// Rate Limiting Metrics
// ============================================================================

export const rateLimitCounter = new Counter({
  name: 'rate_limit_requests_total',
  help: 'Total number of rate-limited requests',
  labelNames: ['key_type'],
  registers: [metricsRegistry],
});

export const rateLimitRejections = new Counter({
  name: 'rate_limit_rejections_total',
  help: 'Total number of rejected requests due to rate limiting',
  labelNames: ['key_type'],
  registers: [metricsRegistry],
});

// ============================================================================
// Circuit Breaker Metrics
// ============================================================================

export const circuitBreakerState = new Gauge({
  name: 'circuit_breaker_state',
  help: 'Current state of circuit breaker (0=closed, 1=half-open, 2=open)',
  labelNames: ['service'],
  registers: [metricsRegistry],
});

export const circuitBreakerFailures = new Counter({
  name: 'circuit_breaker_failures_total',
  help: 'Total number of circuit breaker failures',
  labelNames: ['service', 'reason'],
  registers: [metricsRegistry],
});

// ============================================================================
// Retry Metrics
// ============================================================================

export const retryAttempts = new Counter({
  name: 'retry_attempts_total',
  help: 'Total number of retry attempts',
  labelNames: ['operation', 'attempt'],
  registers: [metricsRegistry],
});

export const retrySuccesses = new Counter({
  name: 'retry_successes_total',
  help: 'Total number of successful retries',
  labelNames: ['operation', 'attempt'],
  registers: [metricsRegistry],
});

export const retryFailures = new Counter({
  name: 'retry_failures_total',
  help: 'Total number of failed operations after all retries',
  labelNames: ['operation'],
  registers: [metricsRegistry],
});

// ============================================================================
// Business Metrics
// ============================================================================

export const ordersCreated = new Counter({
  name: 'orders_created_total',
  help: 'Total number of orders created',
  labelNames: ['status'],
  registers: [metricsRegistry],
});

export const orderValue = new Histogram({
  name: 'order_value_dollars',
  help: 'Order value distribution in dollars',
  buckets: [10, 50, 100, 250, 500, 1000, 5000],
  registers: [metricsRegistry],
});

// ============================================================================
// Apollo Server Plugin
// ============================================================================

export const metricsPlugin: ApolloServerPlugin<GraphQLContext> = {
  async requestDidStart() {
    const startTime = Date.now();

    return {
      async willSendResponse({ operation, operationName, response, context }) {
        const durationSec = (Date.now() - startTime) / 1000;
        const opType = operation?.operation || 'unknown';
        const opName = operationName || 'anonymous';
        const hasErrors = response.body.kind === 'single' && 
          (response.body.singleResult.errors?.length || 0) > 0;

        graphqlRequestsTotal.inc({
          operation_type: opType,
          operation_name: opName,
          status: hasErrors ? 'error' : 'success',
        });

        graphqlRequestDuration.observe(
          { operation_type: opType, operation_name: opName },
          durationSec
        );

        if (hasErrors && response.body.kind === 'single') {
          for (const error of response.body.singleResult.errors || []) {
            graphqlErrors.inc({
              operation_name: opName,
              error_type: error.extensions?.['code'] as string || 'UNKNOWN',
            });
          }
        }
      },
    };
  },
};

/**
 * Get all metrics as Prometheus text format
 */
export async function getMetrics(): Promise<string> {
  return metricsRegistry.metrics();
}
