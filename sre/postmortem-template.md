# Postmortem Template

## Incident Summary

| Field | Value |
|-------|-------|
| **Incident ID** | INC-YYYY-NNN |
| **Date** | YYYY-MM-DD |
| **Duration** | X hours Y minutes |
| **Severity** | SEV-1 / SEV-2 / SEV-3 |
| **Author** | Name |
| **Status** | Draft / In Review / Complete |

## Executive Summary
*2-3 sentences describing what happened, impact, and resolution*

## Impact

### User Impact
- [ ] Complete outage
- [ ] Partial degradation
- [ ] Specific feature affected
- [ ] Performance degradation

### Metrics
| Metric | Before | During | After |
|--------|--------|--------|-------|
| Availability | 99.9% | X% | 99.9% |
| Error Rate | 0.1% | X% | 0.1% |
| p99 Latency | 100ms | Xms | 100ms |
| Affected Users | 0 | X | 0 |

### Error Budget Impact
- Monthly budget before: X%
- Budget consumed by incident: X%
- Monthly budget after: X%

## Timeline
*All times in UTC*

| Time | Event |
|------|-------|
| HH:MM | Detection - Alert fired |
| HH:MM | Response - On-call paged |
| HH:MM | Diagnosis - Root cause identified |
| HH:MM | Mitigation - Temporary fix applied |
| HH:MM | Resolution - Full fix deployed |
| HH:MM | Recovery - Metrics returned to normal |

## Root Cause Analysis

### What Happened
*Detailed technical description of the failure*

### Why It Happened
*5 Whys analysis*

1. **Why did the incident occur?**
   - Answer

2. **Why did that happen?**
   - Answer

3. **Why did that happen?**
   - Answer

4. **Why did that happen?**
   - Answer

5. **Why did that happen?**
   - Root cause

### Contributing Factors
- [ ] Code change
- [ ] Configuration change
- [ ] Infrastructure change
- [ ] External dependency
- [ ] Capacity/scaling
- [ ] Human error

## Detection

### How Was It Detected?
- [ ] Automated alerting
- [ ] Customer report
- [ ] Internal observation
- [ ] External monitoring

### Detection Gap Analysis
- Time to detect: X minutes
- Could we have detected sooner? Yes/No
- Missing monitoring/alerts:

## Response

### What Went Well
1. 
2. 
3. 

### What Could Have Gone Better
1. 
2. 
3. 

### Where We Got Lucky
1. 
2. 

## Action Items

### Immediate (This Week)
| ID | Action | Owner | Due Date | Status |
|----|--------|-------|----------|--------|
| 1 | | | | |
| 2 | | | | |

### Short-term (This Month)
| ID | Action | Owner | Due Date | Status |
|----|--------|-------|----------|--------|
| 1 | | | | |
| 2 | | | | |

### Long-term (This Quarter)
| ID | Action | Owner | Due Date | Status |
|----|--------|-------|----------|--------|
| 1 | | | | |
| 2 | | | | |

## Lessons Learned

### Technical
1. 
2. 

### Process
1. 
2. 

### Communication
1. 
2. 

## Appendix

### Relevant Graphs
*Insert screenshots of dashboards during incident*

### Log Snippets
```
Relevant log entries
```

### Related Incidents
- INC-YYYY-XXX - Similar issue from YYYY-MM-DD

---

## Review Sign-off

| Role | Name | Date | Approved |
|------|------|------|----------|
| Author | | | ☐ |
| SRE Lead | | | ☐ |
| Engineering Lead | | | ☐ |
