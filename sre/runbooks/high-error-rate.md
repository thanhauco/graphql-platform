# High Error Rate Runbook

## Overview
This runbook addresses situations where the GraphQL API error rate exceeds the acceptable threshold (1%).

## Alert Trigger
```promql
(sum(rate(graphql_errors_total[5m])) / sum(rate(graphql_requests_total[5m]))) > 0.01
```

## Severity
**Critical** - Impacts user experience and SLO compliance

## Impact Assessment
- [ ] Identify affected operations
- [ ] Determine scope (all users vs. specific segment)
- [ ] Check error budget consumption rate

## Diagnostic Steps

### 1. Identify Error Types
```bash
# Check error distribution
curl -s http://localhost:9090/api/v1/query \
  --data-urlencode 'query=sum by (error_type) (rate(graphql_errors_total[5m]))' | jq
```

### 2. Check Recent Deployments
```bash
# List recent deployments
kubectl get deployments -o wide
kubectl rollout history deployment/gateway
```

### 3. Review Logs
```bash
# Check gateway logs for errors
kubectl logs -l app=gateway --tail=100 | grep -i error

# Check for specific error patterns
kubectl logs -l app=gateway | jq 'select(.level == "error")'
```

### 4. Check Subgraph Health
```bash
# Check each subgraph
curl http://users-service:4001/health
curl http://products-service:4002/health
curl http://orders-service:4003/health
```

### 5. Check External Dependencies
- [ ] Redis connectivity
- [ ] Database connectivity
- [ ] External API status

## Remediation Steps

### If Recent Deployment Caused Issue:
```bash
# Rollback to previous version
kubectl rollout undo deployment/gateway
```

### If Subgraph Issue:
```bash
# Restart affected subgraph
kubectl rollout restart deployment/<subgraph-name>
```

### If Resource Exhaustion:
```bash
# Scale up replicas
kubectl scale deployment/gateway --replicas=<N>
```

### If External Dependency Issue:
1. Enable circuit breaker for affected service
2. Activate fallback/degraded mode
3. Communicate with external service provider

## Post-Incident Actions
- [ ] Document timeline and resolution
- [ ] Update error budget tracker
- [ ] Review monitoring gaps
- [ ] Schedule postmortem if error budget consumed

## Escalation
If unable to resolve within 15 minutes:
1. Page on-call SRE lead
2. Notify platform team lead
3. Open incident channel: #incident-response

## Related Runbooks
- [Circuit Breaker Open](./circuit-breaker.md)
- [High Latency](./high-latency.md)
- [Error Budget Exhausted](./error-budget.md)
