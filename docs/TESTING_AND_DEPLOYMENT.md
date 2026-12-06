# Testing Strategy, Test Cases, Deployment & Future Enhancements

## 1. Testing Strategy
- **Unit & Domain Tests (Vitest)**: Verify mathematical accuracy of effort-weighted progress, PERT/CPM forward/backward pass, float, critical path identification, cycle detection, risk scoring, and SDLC templates.
- **API & Build Verification**: TypeScript strict compilation (`next build`), Prisma migration & seed verification against live PostgreSQL.

## 2. Key Test Cases
| ID | Module | Scenario | Expected Result |
|---|---|---|---|
| TC-01 | Progress Engine | Effort-weighted rollup across tasks | Matches $\sum(C_i \cdot E_i) / \sum E_i$ |
| TC-02 | Progress Engine | Equal-weight fallback when effort = 0 | Arithmetic mean of task completion |
| TC-03 | PERT/CPM | Forward & backward pass on DAG | Accurate ES, EF, LS, LF, Float, Critical Path |
| TC-04 | PERT/CPM | Circular dependency input | Throws circular dependency error |
| TC-05 | PERT/CPM | Invalid $O > M > P$ estimates | Rejected with validation error |
| TC-06 | Risk Matrix | Score $P \times I$ & severity mapping | Low (1–4), Med (5–9), High (10–16), Crit (17–25) |
| TC-07 | SDLC | Waterfall methodology creation | Generates 7 sequential phases with gates |

## 3. Deployment Instructions
1. Provision PostgreSQL 16 (via `docker compose up -d` or managed PostgreSQL).
2. Configure `.env` with `DATABASE_URL` and `AUTH_SECRET`.
3. Run `npx prisma migrate deploy` and `npx prisma db seed`.
4. Build and start: `npm run build && npm start`.

## 4. Future Enhancements
- Real-time WebSocket collaboration across Kanban and WBS views.
- Earned Value Management (EVM: CPI, SPI, EAC) module.
- GitHub/GitLab commit & PR linking to Tasks.
