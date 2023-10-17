/**
 * Abuse Prevention
 * Query complexity, depth limiting, and batching attack prevention
 */

import { GraphQLError } from 'graphql';
import { ApolloServerPlugin } from '@apollo/server';
import { GraphQLContext } from '../common/types';
import { QueryComplexityError, QueryDepthError } from '../common/errors';
import { createLogger } from '../observability/logger';

const logger = createLogger('abuse-prevention');

interface AbusePreventionConfig {
  maxDepth: number;
  maxComplexity: number;
  maxAliases: number;
  maxDirectives: number;
  maxArrayLength: number;
}

const defaultConfig: AbusePreventionConfig = {
  maxDepth: 10,
  maxComplexity: 1000,
  maxAliases: 20,
  maxDirectives: 50,
  maxArrayLength: 100,
};

/**
 * Calculate query depth
 */
function calculateDepth(selectionSet: any, depth: number = 0): number {
  if (!selectionSet?.selections) {
    return depth;
  }

  let maxDepth = depth;
  for (const selection of selectionSet.selections) {
    if (selection.selectionSet) {
      const childDepth = calculateDepth(selection.selectionSet, depth + 1);
      maxDepth = Math.max(maxDepth, childDepth);
    }
  }
  return maxDepth;
}

/**
 * Calculate query complexity based on field weights
 */
function calculateComplexity(selectionSet: any, multiplier: number = 1): number {
  if (!selectionSet?.selections) {
    return 0;
  }

  let complexity = 0;
  for (const selection of selectionSet.selections) {
    // Base cost per field
    let fieldCost = 1;

    // Check for list arguments that multiply complexity
    if (selection.arguments) {
      for (const arg of selection.arguments) {
        if (arg.name.value === 'first' || arg.name.value === 'limit') {
          if (arg.value.kind === 'IntValue') {
            fieldCost *= parseInt(arg.value.value, 10);
          }
        }
      }
    }

    complexity += fieldCost * multiplier;

    // Recurse into nested selections
    if (selection.selectionSet) {
      complexity += calculateComplexity(selection.selectionSet, fieldCost);
    }
  }

  return complexity;
}

/**
 * Count aliases in query
 */
function countAliases(selectionSet: any): number {
  if (!selectionSet?.selections) {
    return 0;
  }

  let count = 0;
  for (const selection of selectionSet.selections) {
    if (selection.alias) {
      count++;
    }
    if (selection.selectionSet) {
      count += countAliases(selection.selectionSet);
    }
  }
  return count;
}

/**
 * Count directives in query
 */
function countDirectives(node: any): number {
  let count = node.directives?.length || 0;
  
  if (node.selectionSet?.selections) {
    for (const selection of node.selectionSet.selections) {
      count += countDirectives(selection);
    }
  }
  
  return count;
}

/**
 * Check for batching attacks (multiple identical queries)
 */
function detectBatchingAttack(document: any): boolean {
  const operations = document.definitions.filter(
    (def: any) => def.kind === 'OperationDefinition'
  );
  
  // More than 10 operations in a single request is suspicious
  if (operations.length > 10) {
    return true;
  }

  // Check for duplicate operation signatures
  const signatures = new Set<string>();
  for (const op of operations) {
    const sig = JSON.stringify(op.selectionSet);
    if (signatures.has(sig)) {
      return true; // Duplicate found
    }
    signatures.add(sig);
  }

  return false;
}

/**
 * Apollo Server plugin for abuse prevention
 */
export function createAbusePrevention(
  maxDepth: number = defaultConfig.maxDepth,
  maxComplexity: number = defaultConfig.maxComplexity
): ApolloServerPlugin<GraphQLContext> {
  return {
    async requestDidStart() {
      return {
        async didResolveOperation({ document, operationName, context }) {
          const operation = document.definitions.find(
            (def: any) => 
              def.kind === 'OperationDefinition' &&
              (!operationName || def.name?.value === operationName)
          ) as any;

          if (!operation) {
            return;
          }

          // Check depth
          const depth = calculateDepth(operation.selectionSet);
          if (depth > maxDepth) {
            logger.warn({ depth, maxDepth, operationName, requestId: context.requestId }, 'Query too deep');
            throw new QueryDepthError(depth, maxDepth, { operationName });
          }

          // Check complexity
          const complexity = calculateComplexity(operation.selectionSet);
          if (complexity > maxComplexity) {
            logger.warn({ complexity, maxComplexity, operationName, requestId: context.requestId }, 'Query too complex');
            throw new QueryComplexityError(complexity, maxComplexity, { operationName });
          }

          // Check aliases
          const aliasCount = countAliases(operation.selectionSet);
          if (aliasCount > defaultConfig.maxAliases) {
            logger.warn({ aliasCount, operationName, requestId: context.requestId }, 'Too many aliases');
            throw new GraphQLError(`Query has too many aliases (${aliasCount}), maximum is ${defaultConfig.maxAliases}`);
          }

          // Check directives
          const directiveCount = countDirectives(operation);
          if (directiveCount > defaultConfig.maxDirectives) {
            logger.warn({ directiveCount, operationName, requestId: context.requestId }, 'Too many directives');
            throw new GraphQLError(`Query has too many directives (${directiveCount}), maximum is ${defaultConfig.maxDirectives}`);
          }

          // Check for batching attacks
          if (detectBatchingAttack(document)) {
            logger.warn({ operationName, requestId: context.requestId }, 'Potential batching attack detected');
            throw new GraphQLError('Request appears to be a batching attack and has been blocked');
          }

          logger.debug({ depth, complexity, aliasCount, operationName }, 'Query analysis passed');
        },

        async willSendResponse({ response }) {
          // Fixed: Properly add security headers in Apollo Server 4
          if (response.http?.headers) {
            response.http.headers.set('X-Content-Type-Options', 'nosniff');
            response.http.headers.set('X-Frame-Options', 'DENY');
            response.http.headers.set('X-XSS-Protection', '1; mode=block');
            response.http.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
          }
        },
      };
    },
  };
}

/**
 * Validation rule for introspection limiting in production
 */
export function createIntrospectionRule(allowIntrospection: boolean) {
  return (context: any) => ({
    Field(node: any) {
      if (!allowIntrospection && (node.name.value === '__schema' || node.name.value === '__type')) {
        context.reportError(
          new GraphQLError('Introspection is disabled in production')
        );
      }
    },
  });
}
