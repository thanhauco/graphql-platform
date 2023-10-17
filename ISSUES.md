# Issue Tracker

## Open Issues

### Issue #2: Rate limiter fails silently when Redis is unavailable
**Status**: Open
**Priority**: High
**Labels**: bug, reliability

When Redis is unavailable, the rate limiter logs an error but continues to allow all requests. This could lead to abuse if Redis goes down.

**Expected behavior**: Should have configurable fallback behavior (fail-open vs fail-closed).

---

### Issue #3: Circuit breaker doesn't persist state across restarts
**Status**: Open
**Priority**: Medium
**Labels**: enhancement, reliability

Circuit breaker state is stored in-memory, which means all circuits reset to closed state when the service restarts, potentially causing cascading failures.

**Expected behavior**: Optionally persist circuit state in Redis.

---

### Issue #4: Missing request timeout configuration
**Status**: Open  
**Priority**: High
**Labels**: bug, performance

There's no global request timeout configured, which could lead to resource exhaustion if downstream services hang.

---

### Issue #5: Tracing context not propagated to subgraphs
**Status**: Open
**Priority**: Medium
**Labels**: bug, observability

Trace context headers (traceparent) are not being forwarded to subgraph services, breaking distributed tracing.

---

## Closed Issues

### Issue #1: Security headers not being applied to responses
**Status**: Closed (Fixed in a002f0e)
**Priority**: High
**Labels**: bug, security

The willSendResponse hook in abuse-prevention.ts was using incorrect Apollo Server 4 API for setting headers.

**Fixed**: Updated to use proper `response.http?.headers` pattern.

---

### Issue #6: Complexity calculation doesn't handle fragments
**Status**: Closed (Fixed in commit pending)
**Priority**: Medium
**Labels**: bug, security

Query complexity calculation ignores fragment spreads, allowing attackers to bypass complexity limits using fragments.

---

### Issue #7: Logger not redacting nested sensitive fields
**Status**: Closed (Fixed in commit pending)
**Priority**: High
**Labels**: bug, security

Pino redaction paths only match top-level sensitive fields, nested password fields in request bodies are still logged.

---

### Issue #8: Missing graceful shutdown for Redis connections
**Status**: Closed (Fixed in commit pending)
**Priority**: Low
**Labels**: enhancement

Redis connections in rate-limiter.ts are not properly closed during graceful shutdown.
