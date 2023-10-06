/**
 * Distributed Tracing
 * OpenTelemetry integration for request tracing
 */

import { NodeSDK } from '@opentelemetry/sdk-node';
import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';
import { Resource } from '@opentelemetry/resources';
import { SemanticResourceAttributes } from '@opentelemetry/semantic-conventions';
import { JaegerExporter } from '@opentelemetry/exporter-jaeger';
import { BatchSpanProcessor } from '@opentelemetry/sdk-trace-base';
import { trace, context, SpanStatusCode, Span } from '@opentelemetry/api';
import { ApolloServerPlugin } from '@apollo/server';
import { GraphQLContext, SpanAttributes } from '../common/types';
import { getConfig } from '../common/config';

const config = getConfig();

// Initialize OpenTelemetry SDK
let sdk: NodeSDK | null = null;

export function initTracing(): void {
  if (sdk) {
    return; // Already initialized
  }

  const jaegerExporter = new JaegerExporter({
    endpoint: config.jaegerEndpoint,
  });

  sdk = new NodeSDK({
    resource: new Resource({
      [SemanticResourceAttributes.SERVICE_NAME]: 'nebular-sagan-gateway',
      [SemanticResourceAttributes.SERVICE_VERSION]: process.env['npm_package_version'] || '1.0.0',
      [SemanticResourceAttributes.DEPLOYMENT_ENVIRONMENT]: config.nodeEnv,
    }),
    spanProcessor: new BatchSpanProcessor(jaegerExporter),
    instrumentations: [
      getNodeAutoInstrumentations({
        '@opentelemetry/instrumentation-fs': { enabled: false },
      }),
    ],
  });

  sdk.start();
  console.log('🔍 Tracing initialized');

  // Graceful shutdown
  process.on('SIGTERM', () => {
    sdk?.shutdown().catch(console.error);
  });
}

// Get tracer instance
export function getTracer(name: string = 'graphql') {
  return trace.getTracer(name);
}

/**
 * Create a span for a GraphQL operation
 */
export function createGraphQLSpan(
  operationName: string,
  operationType: 'query' | 'mutation' | 'subscription',
  document: string
): Span {
  const tracer = getTracer();
  const span = tracer.startSpan(`graphql.${operationType}.${operationName}`);
  
  span.setAttributes({
    'graphql.operation.name': operationName,
    'graphql.operation.type': operationType,
    'graphql.document': document.substring(0, 500), // Truncate large queries
  });

  return span;
}

/**
 * Wrap a function with tracing
 */
export async function withSpan<T>(
  name: string,
  fn: (span: Span) => Promise<T>,
  attributes?: Record<string, string | number | boolean>
): Promise<T> {
  const tracer = getTracer();
  const span = tracer.startSpan(name);

  if (attributes) {
    span.setAttributes(attributes);
  }

  try {
    const result = await context.with(trace.setSpan(context.active(), span), () => fn(span));
    span.setStatus({ code: SpanStatusCode.OK });
    return result;
  } catch (error) {
    span.setStatus({
      code: SpanStatusCode.ERROR,
      message: (error as Error).message,
    });
    span.recordException(error as Error);
    throw error;
  } finally {
    span.end();
  }
}

/**
 * Add attributes to the current span
 */
export function addSpanAttributes(attributes: Record<string, string | number | boolean>): void {
  const span = trace.getActiveSpan();
  if (span) {
    span.setAttributes(attributes);
  }
}

/**
 * Record an error on the current span
 */
export function recordSpanError(error: Error): void {
  const span = trace.getActiveSpan();
  if (span) {
    span.recordException(error);
    span.setStatus({
      code: SpanStatusCode.ERROR,
      message: error.message,
    });
  }
}

/**
 * Apollo Server plugin for tracing
 */
export const tracingPlugin: ApolloServerPlugin<GraphQLContext> = {
  async requestDidStart({ request, context: ctx }) {
    const operationName = request.operationName || 'anonymous';
    const tracer = getTracer();
    const span = tracer.startSpan(`graphql.request.${operationName}`);

    span.setAttributes({
      'graphql.operation.name': operationName,
      'http.request_id': ctx.requestId,
      'user.id': ctx.user?.userId || 'anonymous',
    });

    return {
      async didResolveOperation({ operation }) {
        if (operation) {
          span.setAttribute('graphql.operation.type', operation.operation);
        }
      },

      async willSendResponse({ response }) {
        const hasErrors = response.body.kind === 'single' &&
          (response.body.singleResult.errors?.length || 0) > 0;

        if (hasErrors) {
          span.setStatus({ code: SpanStatusCode.ERROR });
        } else {
          span.setStatus({ code: SpanStatusCode.OK });
        }

        span.end();
      },

      async didEncounterErrors({ errors }) {
        for (const error of errors) {
          span.recordException(error);
        }
        span.setStatus({
          code: SpanStatusCode.ERROR,
          message: errors[0]?.message,
        });
      },
    };
  },
};

/**
 * Shutdown tracing
 */
export async function shutdownTracing(): Promise<void> {
  if (sdk) {
    await sdk.shutdown();
    sdk = null;
  }
}
