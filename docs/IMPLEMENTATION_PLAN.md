# Nebular Sagan: Production GraphQL Platform

A comprehensive GraphQL platform demonstrating enterprise-grade patterns for schema federation, security, distributed systems, observability, and reliability engineering.

## Architecture Overview

```mermaid
graph TB
    subgraph "Client Layer"
        Web[Web App]
        Mobile[Mobile App]
        API[API Consumers]
    end

    subgraph "Gateway Layer"
        LB[Load Balancer]
        GW1[GraphQL Gateway 1]
        GW2[GraphQL Gateway 2]
    end

    subgraph "Security Layer"
        Auth[Auth Middleware]
        RateLimit[Rate Limiter]
        Abuse[Abuse Prevention]
    end

    subgraph "Federation Layer"
        Registry[Schema Registry]
        Users[Users Subgraph]
        Products[Products Subgraph]
        Orders[Orders Subgraph]
    end

    subgraph "Observability"
        Traces[Jaeger Tracing]
        Metrics[Prometheus]
        Logs[Structured Logs]
        Dash[Grafana Dashboard]
    end

    subgraph "Infrastructure"
        Redis[(Redis)]
        DB[(PostgreSQL)]
        Cache[Query Cache]
    end

    Web & Mobile & API --> LB
    LB --> GW1 & GW2
    GW1 & GW2 --> Auth --> RateLimit --> Abuse
    Abuse --> Registry
    Registry --> Users & Products & Orders
    Users & Products & Orders --> DB
    GW1 & GW2 --> Redis
    GW1 & GW2 --> Cache
    GW1 & GW2 --> Traces & Metrics & Logs
    Traces & Metrics --> Dash
```

---

## Task Breakdown

### Phase 1: Foundation & Architecture
- [ ] Create project structure and core dependencies
- [ ] Implement base GraphQL gateway with Apollo Federation
- [ ] Set up TypeScript configuration and build system

### Phase 2: Schema Federation
- [ ] Implement federated subgraph architecture (Users, Products, Orders)
- [ ] Create schema versioning strategy with deprecation handling
- [ ] Build schema registry for federated graph composition

### Phase 3: Security Layer
- [ ] Implement fine-grained authorization (field-level permissions)
- [ ] Add IAM integration layer with JWT/OAuth2 support
- [ ] Build rate limiting middleware with token bucket algorithm
- [ ] Create abuse prevention system (query complexity, depth limiting)

### Phase 4: Distributed Systems
- [ ] Implement high-availability service patterns
- [ ] Add fault tolerance (circuit breakers, retries, fallbacks)
- [ ] Build horizontal scalability with Redis-based session sharing

### Phase 5: Observability
- [ ] Integrate OpenTelemetry for distributed tracing
- [ ] Add Prometheus metrics collection
- [ ] Implement structured logging with correlation IDs
- [ ] Create operational dashboard configurations

### Phase 6: Reliability Engineering
- [ ] Define SLIs/SLOs for the platform
- [ ] Implement error budget tracking
- [ ] Create incident response runbooks
- [ ] Build postmortem template and analysis tools

### Phase 7: CI/CD & Containerization
- [ ] Add GitHub Actions CI/CD pipeline
- [ ] Create Docker containerization
- [ ] Configure build and release workflows

---

## Proposed Changes

### Core Platform

#### [NEW] [package.json](file:///Users/jordan_mbp/.gemini/antigravity/playground/nebular-sagan/package.json)

- Node.js project with TypeScript, Apollo Server, and federation dependencies
- Scripts for development, testing, and production builds

#### [NEW] [tsconfig.json](file:///Users/jordan_mbp/.gemini/antigravity/playground/nebular-sagan/tsconfig.json)

- Strict TypeScript configuration for type safety

---

### GraphQL Gateway

#### [NEW] [src/gateway/server.ts](file:///Users/jordan_mbp/.gemini/antigravity/playground/nebular-sagan/src/gateway/server.ts)

- Apollo Gateway with supergraph composition
- Health checks and graceful shutdown

#### [NEW] [src/gateway/supergraph.ts](file:///Users/jordan_mbp/.gemini/antigravity/playground/nebular-sagan/src/gateway/supergraph.ts)

- Supergraph configuration and subgraph routing

---

### Federation Subgraphs

#### [NEW] [src/subgraphs/users/](file:///Users/jordan_mbp/.gemini/antigravity/playground/nebular-sagan/src/subgraphs/users)

- User service with federated schema
- User authentication entities

#### [NEW] [src/subgraphs/products/](file:///Users/jordan_mbp/.gemini/antigravity/playground/nebular-sagan/src/subgraphs/products)

- Product catalog service
- Inventory and pricing queries

#### [NEW] [src/subgraphs/orders/](file:///Users/jordan_mbp/.gemini/antigravity/playground/nebular-sagan/src/subgraphs/orders)

- Order management service
- Cross-entity federation with Users and Products

---

### Security Components

#### [NEW] [src/security/authorization.ts](file:///Users/jordan_mbp/.gemini/antigravity/playground/nebular-sagan/src/security/authorization.ts)

- Field-level permissions with role-based access
- Custom directives: `@auth`, `@hasRole`, `@requiresScope`

#### [NEW] [src/security/iam.ts](file:///Users/jordan_mbp/.gemini/antigravity/playground/nebular-sagan/src/security/iam.ts)

- JWT validation and OAuth2 integration
- IAM provider abstraction

#### [NEW] [src/security/rate-limiter.ts](file:///Users/jordan_mbp/.gemini/antigravity/playground/nebular-sagan/src/security/rate-limiter.ts)

- Token bucket rate limiting with Redis backend
- Per-user and per-operation limits

#### [NEW] [src/security/abuse-prevention.ts](file:///Users/jordan_mbp/.gemini/antigravity/playground/nebular-sagan/src/security/abuse-prevention.ts)

- Query complexity analysis and limits
- Depth limiting and field count restrictions
- Batching attack prevention

---

### Distributed Systems

#### [NEW] [src/distributed/circuit-breaker.ts](file:///Users/jordan_mbp/.gemini/antigravity/playground/nebular-sagan/src/distributed/circuit-breaker.ts)

- Circuit breaker pattern with state machine
- Configurable thresholds and recovery

#### [NEW] [src/distributed/retry.ts](file:///Users/jordan_mbp/.gemini/antigravity/playground/nebular-sagan/src/distributed/retry.ts)

- Exponential backoff with jitter
- Idempotency key handling

#### [NEW] [src/distributed/session-manager.ts](file:///Users/jordan_mbp/.gemini/antigravity/playground/nebular-sagan/src/distributed/session-manager.ts)

- Redis-backed session sharing for horizontal scaling

---

### Observability Stack

#### [NEW] [src/observability/tracing.ts](file:///Users/jordan_mbp/.gemini/antigravity/playground/nebular-sagan/src/observability/tracing.ts)

- OpenTelemetry integration for distributed tracing
- Span context propagation across services

#### [NEW] [src/observability/metrics.ts](file:///Users/jordan_mbp/.gemini/antigravity/playground/nebular-sagan/src/observability/metrics.ts)

- Prometheus metrics for latency, errors, throughput
- Custom GraphQL operation metrics

#### [NEW] [src/observability/logger.ts](file:///Users/jordan_mbp/.gemini/antigravity/playground/nebular-sagan/src/observability/logger.ts)

- Structured JSON logging with correlation IDs
- Log levels and redaction for sensitive data

#### [NEW] [dashboards/grafana/](file:///Users/jordan_mbp/.gemini/antigravity/playground/nebular-sagan/dashboards/grafana)

- Pre-built Grafana dashboards for operational visibility

---

### Reliability Engineering

#### [NEW] [sre/sli-slo.yaml](file:///Users/jordan_mbp/.gemini/antigravity/playground/nebular-sagan/sre/sli-slo.yaml)

- SLI definitions (availability, latency, error rate)
- SLO targets and error budgets

#### [NEW] [sre/error-budget-tracker.ts](file:///Users/jordan_mbp/.gemini/antigravity/playground/nebular-sagan/sre/error-budget-tracker.ts)

- Error budget consumption tracking
- Burn rate alerts

#### [NEW] [sre/runbooks/](file:///Users/jordan_mbp/.gemini/antigravity/playground/nebular-sagan/sre/runbooks)

- Incident response runbooks
- On-call procedures

#### [NEW] [sre/postmortem-template.md](file:///Users/jordan_mbp/.gemini/antigravity/playground/nebular-sagan/sre/postmortem-template.md)

- Blameless postmortem template
- Action item tracking

---

### Schema Versioning

#### [NEW] [src/versioning/schema-registry.ts](file:///Users/jordan_mbp/.gemini/antigravity/playground/nebular-sagan/src/versioning/schema-registry.ts)

- Schema version storage and retrieval
- Compatibility checking (backward/forward)

#### [NEW] [src/versioning/deprecation.ts](file:///Users/jordan_mbp/.gemini/antigravity/playground/nebular-sagan/src/versioning/deprecation.ts)

- Deprecation directives and sunset headers
- Client migration tracking

---

## Verification Plan

### Automated Tests

```bash
# Run all unit tests
npm test

# Run integration tests with Docker services
npm run test:integration

# Type checking
npm run typecheck

# Lint and format
npm run lint
```

### Manual Verification

1. **Gateway Health**: Start the gateway and verify `/health` endpoint returns 200
2. **Federation**: Execute a cross-service query spanning Users, Products, and Orders
3. **Security**: Test rate limiting by exceeding the configured limit
4. **Observability**: Verify traces appear in Jaeger after executing queries
5. **Metrics**: Check Prometheus `/metrics` endpoint for GraphQL operation metrics
