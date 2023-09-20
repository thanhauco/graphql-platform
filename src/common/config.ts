/**
 * Environment configuration with validation
 */

export interface Config {
  // Server
  port: number;
  nodeEnv: 'development' | 'production' | 'test';
  
  // Subgraphs
  usersServiceUrl: string;
  productsServiceUrl: string;
  ordersServiceUrl: string;
  
  // Redis
  redisUrl: string;
  redisPassword?: string;
  
  // Auth
  jwtSecret: string;
  jwtIssuer: string;
  jwtAudience: string;
  jwksUri?: string;
  
  // Rate limiting
  rateLimitWindowMs: number;
  rateLimitMaxRequests: number;
  
  // Circuit breaker
  circuitBreakerThreshold: number;
  circuitBreakerTimeout: number;
  
  // Observability
  jaegerEndpoint: string;
  metricsPort: number;
  logLevel: 'debug' | 'info' | 'warn' | 'error';
  
  // Security
  maxQueryDepth: number;
  maxQueryComplexity: number;
  corsOrigins: string[];
}

function getEnvString(key: string, defaultValue?: string): string {
  const value = process.env[key];
  if (value === undefined) {
    if (defaultValue !== undefined) {
      return defaultValue;
    }
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

function getEnvNumber(key: string, defaultValue?: number): number {
  const value = process.env[key];
  if (value === undefined) {
    if (defaultValue !== undefined) {
      return defaultValue;
    }
    throw new Error(`Missing required environment variable: ${key}`);
  }
  const parsed = parseInt(value, 10);
  if (isNaN(parsed)) {
    throw new Error(`Environment variable ${key} must be a number`);
  }
  return parsed;
}

function getEnvArray(key: string, defaultValue: string[] = []): string[] {
  const value = process.env[key];
  if (!value) {
    return defaultValue;
  }
  return value.split(',').map(s => s.trim());
}

export function loadConfig(): Config {
  return {
    // Server
    port: getEnvNumber('PORT', 4000),
    nodeEnv: getEnvString('NODE_ENV', 'development') as Config['nodeEnv'],
    
    // Subgraphs
    usersServiceUrl: getEnvString('USERS_SERVICE_URL', 'http://localhost:4001/graphql'),
    productsServiceUrl: getEnvString('PRODUCTS_SERVICE_URL', 'http://localhost:4002/graphql'),
    ordersServiceUrl: getEnvString('ORDERS_SERVICE_URL', 'http://localhost:4003/graphql'),
    
    // Redis
    redisUrl: getEnvString('REDIS_URL', 'redis://localhost:6379'),
    redisPassword: process.env['REDIS_PASSWORD'],
    
    // Auth
    jwtSecret: getEnvString('JWT_SECRET', 'dev-secret-key'),
    jwtIssuer: getEnvString('JWT_ISSUER', 'nebular-sagan'),
    jwtAudience: getEnvString('JWT_AUDIENCE', 'nebular-sagan-api'),
    jwksUri: process.env['JWKS_URI'],
    
    // Rate limiting
    rateLimitWindowMs: getEnvNumber('RATE_LIMIT_WINDOW_MS', 60000),
    rateLimitMaxRequests: getEnvNumber('RATE_LIMIT_MAX_REQUESTS', 100),
    
    // Circuit breaker
    circuitBreakerThreshold: getEnvNumber('CIRCUIT_BREAKER_THRESHOLD', 5),
    circuitBreakerTimeout: getEnvNumber('CIRCUIT_BREAKER_TIMEOUT', 30000),
    
    // Observability
    jaegerEndpoint: getEnvString('JAEGER_ENDPOINT', 'http://localhost:14268/api/traces'),
    metricsPort: getEnvNumber('METRICS_PORT', 9090),
    logLevel: getEnvString('LOG_LEVEL', 'info') as Config['logLevel'],
    
    // Security
    maxQueryDepth: getEnvNumber('MAX_QUERY_DEPTH', 10),
    maxQueryComplexity: getEnvNumber('MAX_QUERY_COMPLEXITY', 1000),
    corsOrigins: getEnvArray('CORS_ORIGINS', ['http://localhost:3000']),
  };
}

// Singleton config instance
let configInstance: Config | null = null;

export function getConfig(): Config {
  if (!configInstance) {
    configInstance = loadConfig();
  }
  return configInstance;
}
