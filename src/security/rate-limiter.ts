/**
 * Rate Limiter
 * Token bucket rate limiting with Redis backend
 */

import Redis from 'ioredis';
import { Request, Response, NextFunction } from 'express';
import { RateLimitError } from '../common/errors';
import { RateLimitConfig, GraphQLContext } from '../common/types';
import { getConfig } from '../common/config';
import { createLogger } from '../observability/logger';
import { rateLimitCounter, rateLimitRejections } from './metrics';

const logger = createLogger('rate-limiter');
const config = getConfig();

// Redis client (lazy initialization)
let redis: Redis | null = null;

function getRedis(): Redis {
  if (!redis) {
    redis = new Redis(config.redisUrl, {
      password: config.redisPassword,
      maxRetriesPerRequest: 3,
      retryStrategy: (times) => Math.min(times * 100, 3000),
    });
    
    redis.on('error', (err) => {
      logger.error({ error: err }, 'Redis connection error');
    });
  }
  return redis;
}

interface TokenBucket {
  tokens: number;
  lastRefill: number;
}

const defaultConfig: RateLimitConfig = {
  windowMs: config.rateLimitWindowMs,
  maxRequests: config.rateLimitMaxRequests,
  keyPrefix: 'rl:',
  skipFailedRequests: false,
};

/**
 * Token bucket rate limiting algorithm
 */
async function checkRateLimit(
  key: string,
  maxTokens: number,
  refillRate: number, // tokens per second
  windowMs: number
): Promise<{ allowed: boolean; remaining: number; resetTime: number }> {
  const redis = getRedis();
  const now = Date.now();
  const bucketKey = `${defaultConfig.keyPrefix}${key}`;

  try {
    // Get current bucket state
    const data = await redis.get(bucketKey);
    let bucket: TokenBucket;

    if (data) {
      bucket = JSON.parse(data);
    } else {
      bucket = { tokens: maxTokens, lastRefill: now };
    }

    // Calculate token refill
    const timePassed = (now - bucket.lastRefill) / 1000;
    const tokensToAdd = timePassed * refillRate;
    bucket.tokens = Math.min(maxTokens, bucket.tokens + tokensToAdd);
    bucket.lastRefill = now;

    // Check if request allowed
    if (bucket.tokens >= 1) {
      bucket.tokens -= 1;
      await redis.setex(bucketKey, Math.ceil(windowMs / 1000), JSON.stringify(bucket));
      
      return {
        allowed: true,
        remaining: Math.floor(bucket.tokens),
        resetTime: now + windowMs,
      };
    }

    // Rate limited
    const waitTime = (1 - bucket.tokens) / refillRate * 1000;
    return {
      allowed: false,
      remaining: 0,
      resetTime: now + waitTime,
    };
  } catch (error) {
    logger.error({ error, key }, 'Rate limit check failed');
    // Fail open - allow request if Redis is unavailable
    return { allowed: true, remaining: maxTokens, resetTime: now + windowMs };
  }
}

/**
 * Get rate limit key from request
 */
function getRateLimitKey(req: Request): string {
  // Use user ID if authenticated, otherwise IP
  const user = (req as any).user;
  if (user?.userId) {
    return `user:${user.userId}`;
  }
  return `ip:${req.ip || req.socket.remoteAddress || 'unknown'}`;
}

/**
 * Express middleware for rate limiting
 */
export async function rateLimitMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const key = getRateLimitKey(req);
  const refillRate = defaultConfig.maxRequests / (defaultConfig.windowMs / 1000);

  const result = await checkRateLimit(
    key,
    defaultConfig.maxRequests,
    refillRate,
    defaultConfig.windowMs
  );

  // Set rate limit headers
  res.setHeader('X-RateLimit-Limit', defaultConfig.maxRequests);
  res.setHeader('X-RateLimit-Remaining', result.remaining);
  res.setHeader('X-RateLimit-Reset', Math.ceil(result.resetTime / 1000));

  rateLimitCounter.inc({ key_type: key.startsWith('user:') ? 'user' : 'ip' });

  if (!result.allowed) {
    const retryAfter = Math.ceil((result.resetTime - Date.now()) / 1000);
    res.setHeader('Retry-After', retryAfter);
    
    rateLimitRejections.inc({ key_type: key.startsWith('user:') ? 'user' : 'ip' });
    logger.warn({ key, retryAfter }, 'Rate limit exceeded');
    
    res.status(429).json({
      error: 'Rate limit exceeded',
      retryAfter,
    });
    return;
  }

  next();
}

/**
 * Per-operation rate limiting for expensive queries
 */
export async function checkOperationRateLimit(
  context: GraphQLContext,
  operationName: string,
  limits: { maxRequests: number; windowMs: number }
): Promise<void> {
  if (!context.user) {
    return; // Only apply to authenticated users
  }

  const key = `op:${context.user.userId}:${operationName}`;
  const refillRate = limits.maxRequests / (limits.windowMs / 1000);

  const result = await checkRateLimit(
    key,
    limits.maxRequests,
    refillRate,
    limits.windowMs
  );

  if (!result.allowed) {
    const retryAfter = Math.ceil((result.resetTime - Date.now()) / 1000);
    throw new RateLimitError(retryAfter, { operationName, userId: context.user.userId });
  }
}

/**
 * Cleanup Redis connection
 */
export async function closeRateLimiter(): Promise<void> {
  if (redis) {
    await redis.quit();
    redis = null;
  }
}
