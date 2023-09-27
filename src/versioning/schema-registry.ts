/**
 * Schema Registry
 * Manages schema versions and composition
 */

import { SchemaVersion, BreakingChange } from '../common/types';
import { createLogger } from '../observability/logger';
import crypto from 'crypto';

const logger = createLogger('schema-registry');

interface StoredSchema {
  version: string;
  hash: string;
  sdl: string;
  publishedAt: Date;
  publishedBy: string;
  changeLog: string;
  breakingChanges: BreakingChange[];
  isActive: boolean;
}

// In-memory schema store (would be database in production)
const schemas = new Map<string, StoredSchema>();
const subgraphSchemas = new Map<string, Map<string, StoredSchema>>();

function computeSchemaHash(sdl: string): string {
  return crypto.createHash('sha256').update(sdl).digest('hex').substring(0, 12);
}

export class SchemaRegistry {
  private readonly serviceName: string;

  constructor(serviceName: string = 'supergraph') {
    this.serviceName = serviceName;
    if (!subgraphSchemas.has(serviceName)) {
      subgraphSchemas.set(serviceName, new Map());
    }
  }

  /**
   * Publish a new schema version
   */
  async publish(
    sdl: string,
    publishedBy: string,
    changeLog: string,
    breakingChanges: BreakingChange[] = []
  ): Promise<SchemaVersion> {
    const hash = computeSchemaHash(sdl);
    const existingByHash = this.findByHash(hash);
    
    if (existingByHash) {
      logger.info({ hash }, 'Schema already exists with same hash');
      return this.toSchemaVersion(existingByHash);
    }

    const version = this.generateNextVersion();
    const schema: StoredSchema = {
      version,
      hash,
      sdl,
      publishedAt: new Date(),
      publishedBy,
      changeLog,
      breakingChanges,
      isActive: false,
    };

    const store = subgraphSchemas.get(this.serviceName)!;
    store.set(version, schema);

    logger.info({ version, hash, serviceName: this.serviceName }, 'Schema published');
    return this.toSchemaVersion(schema);
  }

  /**
   * Activate a schema version (make it the current active version)
   */
  async activate(version: string): Promise<boolean> {
    const store = subgraphSchemas.get(this.serviceName)!;
    const schema = store.get(version);
    
    if (!schema) {
      logger.warn({ version, serviceName: this.serviceName }, 'Schema version not found');
      return false;
    }

    // Deactivate all other versions
    for (const [, s] of store) {
      s.isActive = false;
    }

    schema.isActive = true;
    logger.info({ version, serviceName: this.serviceName }, 'Schema activated');
    return true;
  }

  /**
   * Get the currently active schema
   */
  getActive(): StoredSchema | null {
    const store = subgraphSchemas.get(this.serviceName)!;
    for (const [, schema] of store) {
      if (schema.isActive) {
        return schema;
      }
    }
    return null;
  }

  /**
   * Get a specific schema version
   */
  getVersion(version: string): StoredSchema | null {
    const store = subgraphSchemas.get(this.serviceName)!;
    return store.get(version) || null;
  }

  /**
   * List all schema versions
   */
  listVersions(): SchemaVersion[] {
    const store = subgraphSchemas.get(this.serviceName)!;
    return Array.from(store.values())
      .sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime())
      .map(this.toSchemaVersion);
  }

  /**
   * Check compatibility between two schema versions
   */
  async checkCompatibility(
    fromVersion: string,
    toVersion: string
  ): Promise<{ compatible: boolean; breakingChanges: BreakingChange[] }> {
    const store = subgraphSchemas.get(this.serviceName)!;
    const fromSchema = store.get(fromVersion);
    const toSchema = store.get(toVersion);

    if (!fromSchema || !toSchema) {
      throw new Error('Schema versions not found');
    }

    // Simple compatibility check - in production would use graphql-inspector
    const breakingChanges = toSchema.breakingChanges;
    return {
      compatible: breakingChanges.length === 0,
      breakingChanges,
    };
  }

  /**
   * Rollback to a previous schema version
   */
  async rollback(version: string): Promise<boolean> {
    return this.activate(version);
  }

  private findByHash(hash: string): StoredSchema | null {
    const store = subgraphSchemas.get(this.serviceName)!;
    for (const [, schema] of store) {
      if (schema.hash === hash) {
        return schema;
      }
    }
    return null;
  }

  private generateNextVersion(): string {
    const store = subgraphSchemas.get(this.serviceName)!;
    const versions = Array.from(store.keys())
      .map(v => parseInt(v.replace('v', ''), 10))
      .filter(n => !isNaN(n));
    
    const maxVersion = versions.length > 0 ? Math.max(...versions) : 0;
    return `v${maxVersion + 1}`;
  }

  private toSchemaVersion(schema: StoredSchema): SchemaVersion {
    return {
      version: schema.version,
      hash: schema.hash,
      publishedAt: schema.publishedAt,
      publishedBy: schema.publishedBy,
      changeLog: schema.changeLog,
      breakingChanges: schema.breakingChanges,
    };
  }
}

// Factory function for creating registries
export function createSchemaRegistry(serviceName: string): SchemaRegistry {
  return new SchemaRegistry(serviceName);
}
