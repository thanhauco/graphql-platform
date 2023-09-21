/**
 * Apollo Gateway Server
 * Main entry point for the GraphQL gateway
 */

import crypto from 'crypto';

import { ApolloServer } from '@apollo/server';
import { expressMiddleware } from '@apollo/server/express4';
import { ApolloServerPluginDrainHttpServer } from '@apollo/server/plugin/drainHttpServer';
import { ApolloGateway, IntrospectAndCompose, RemoteGraphQLDataSource } from '@apollo/gateway';
import express from 'express';
import http from 'http';
import cors from 'cors';
import { getConfig } from '../common/config';
import { GraphQLContext } from '../common/types';
import { createLogger } from '../observability/logger';
import { metricsPlugin } from '../observability/metrics';
import { tracingPlugin } from '../observability/tracing';
import { authMiddleware } from '../security/authorization';
import { rateLimitMiddleware } from '../security/rate-limiter';
import { createAbusePrevention } from '../security/abuse-prevention';

const config = getConfig();
const logger = createLogger('gateway');

// Custom data source for authentication propagation
class AuthenticatedDataSource extends RemoteGraphQLDataSource {
  willSendRequest({ request, context }: { request: any; context: GraphQLContext }) {
    // Forward auth headers to subgraphs
    if (context.user) {
      request.http.headers.set('x-user-id', context.user.userId);
      request.http.headers.set('x-user-roles', context.user.roles.join(','));
      request.http.headers.set('x-tenant-id', context.user.tenantId || '');
    }
    request.http.headers.set('x-request-id', context.requestId);
  }
}

async function startGateway() {
  const app = express();
  const httpServer = http.createServer(app);

  // Create Apollo Gateway with subgraph composition
  const gateway = new ApolloGateway({
    supergraphSdl: new IntrospectAndCompose({
      subgraphs: [
        { name: 'users', url: config.usersServiceUrl },
        { name: 'products', url: config.productsServiceUrl },
        { name: 'orders', url: config.ordersServiceUrl },
      ],
    }),
    buildService({ url }) {
      return new AuthenticatedDataSource({ url });
    },
  });

  // Create Apollo Server
  const server = new ApolloServer<GraphQLContext>({
    gateway,
    plugins: [
      ApolloServerPluginDrainHttpServer({ httpServer }),
      metricsPlugin,
      tracingPlugin,
      createAbusePrevention(config.maxQueryDepth, config.maxQueryComplexity),
    ],
  });

  await server.start();

  // Health check endpoint
  app.get('/health', (req, res) => {
    res.json({
      status: 'healthy',
      version: process.env['npm_package_version'] || '1.0.0',
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    });
  });

  // Readiness check
  app.get('/ready', async (req, res) => {
    try {
      // Check if gateway is ready
      res.json({ status: 'ready' });
    } catch (error) {
      res.status(503).json({ status: 'not ready', error: String(error) });
    }
  });

  // Apply middleware
  app.use(
    '/graphql',
    cors<cors.CorsRequest>({ origin: config.corsOrigins }),
    express.json(),
    rateLimitMiddleware,
    authMiddleware,
    expressMiddleware(server, {
      context: async ({ req }): Promise<GraphQLContext> => {
        return {
          user: (req as any).user,
          requestId: (req as any).requestId || crypto.randomUUID(),
          startTime: Date.now(),
          clientIp: req.ip || req.socket.remoteAddress || 'unknown',
          userAgent: req.headers['user-agent'] || 'unknown',
          operationName: req.body?.operationName,
        };
      },
    })
  );

  // Graceful shutdown
  const signals = ['SIGTERM', 'SIGINT'];
  signals.forEach(signal => {
    process.on(signal, async () => {
      logger.info({ signal }, 'Received shutdown signal');
      await server.stop();
      httpServer.close(() => {
        logger.info('HTTP server closed');
        process.exit(0);
      });
    });
  });

  await new Promise<void>(resolve => {
    httpServer.listen({ port: config.port }, resolve);
  });

  logger.info({ port: config.port }, 'Gateway server started');
  console.log(`🚀 Gateway ready at http://localhost:${config.port}/graphql`);
  console.log(`📊 Health check at http://localhost:${config.port}/health`);
}

startGateway().catch(error => {
  logger.error({ error }, 'Failed to start gateway');
  console.error('Failed to start gateway:', error);
  process.exit(1);
});
