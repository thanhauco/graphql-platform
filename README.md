# Nebular Sagan

> Production-Grade GraphQL Platform

A comprehensive GraphQL platform demonstrating enterprise patterns for schema federation, security, distributed systems, observability, and reliability engineering.

## Features

- **Schema Federation**: Apollo Federation with multi-subgraph architecture
- **Security**: Fine-grained authorization, rate limiting, abuse prevention
- **Distributed Systems**: Circuit breakers, retries, session management
- **Observability**: OpenTelemetry tracing, Prometheus metrics, structured logging
- **Reliability**: SLI/SLO definitions, error budgets, runbooks

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                      Client Layer                           │
│              (Web, Mobile, API Consumers)                   │
└─────────────────────────┬───────────────────────────────────┘
                          │
┌─────────────────────────▼───────────────────────────────────┐
│                    Load Balancer                            │
└─────────────────────────┬───────────────────────────────────┘
                          │
┌─────────────────────────▼───────────────────────────────────┐
│                   GraphQL Gateway                           │
│  ┌─────────────┐ ┌─────────────┐ ┌─────────────────────┐   │
│  │    Auth     │ │ Rate Limit  │ │  Abuse Prevention   │   │
│  └─────────────┘ └─────────────┘ └─────────────────────┘   │
└─────────────────────────┬───────────────────────────────────┘
                          │
┌─────────────────────────▼───────────────────────────────────┐
│                  Schema Registry                            │
└────────┬────────────────┼────────────────┬──────────────────┘
         │                │                │
┌────────▼───────┐ ┌──────▼──────┐ ┌───────▼──────┐
│ Users Subgraph │ │  Products   │ │    Orders    │
└────────────────┘ └─────────────┘ └──────────────┘
```

## Getting Started

### Prerequisites

- Node.js >= 18
- Redis (for rate limiting and sessions)
- Docker (optional, for containerized deployment)

### Installation

```bash
npm install
```

### Development

```bash
# Start all services
npm run dev

# Start gateway only
npm run dev:gateway

# Start specific subgraph
npm run dev:users
npm run dev:products
npm run dev:orders
```

### Testing

```bash
# Unit tests
npm test

# Integration tests
npm run test:integration

# Type checking
npm run typecheck
```

## Project Structure

```
nebular-sagan/
├── src/
│   ├── gateway/           # Apollo Gateway
│   ├── subgraphs/         # Federated services
│   │   ├── users/
│   │   ├── products/
│   │   └── orders/
│   ├── security/          # Auth, rate limiting
│   ├── distributed/       # Circuit breaker, retry
│   ├── observability/     # Tracing, metrics, logging
│   └── versioning/        # Schema registry
├── sre/                   # Reliability engineering
│   ├── runbooks/
│   └── sli-slo.yaml
├── dashboards/            # Grafana dashboards
└── docker/                # Container configs
```

## License

MIT
