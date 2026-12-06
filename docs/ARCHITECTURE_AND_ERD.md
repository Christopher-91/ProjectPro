# System Architecture, ERD, Use Case & Data Flow Diagrams

## 1. System Architecture Diagram
```mermaid
flowchart TB
  User["Browser Client (Next.js App Router + Tailwind + shadcn/ui)"]
  Auth["Auth.js (Credentials + JWT Session)"]
  API["Next.js API Route Handlers (Zod + RBAC)"]
  Domain["Domain Engines (Progress, WBS, PERT/CPM, SDLC, Risk)"]
  Prisma["Prisma ORM (Transactions)"]
  DB[("PostgreSQL 16 Database")]

  User --> Auth
  User --> API
  API --> Auth
  API --> Domain
  Domain --> Prisma
  Prisma --> DB
```

## 2. Entity Relationship Diagram (ERD)
```mermaid
erDiagram
  User ||--o{ Project : manages
  User ||--o{ ProjectMember : joins
  Project ||--o{ ProjectMember : has
  SDLCMethodology ||--o{ Project : defines
  Project ||--o{ SDLCPhase : contains
  Project ||--o{ WBSNode : decomposes
  WBSNode ||--o{ WBSNode : parent_of
  SDLCPhase ||--o{ Task : groups
  WBSNode ||--o{ Task : tracks
  Project ||--o{ Milestone : targets
  Project ||--o{ Risk : monitors
  Project ||--o{ Expense : records
  Project ||--o{ PERTActivity : schedules
  Task ||--o{ TaskComment : has
  Project ||--o{ ActivityLog : logs
  User ||--o{ Notification : receives
```

## 3. Use Case Diagram
```mermaid
flowchart LR
  PM(["Project Manager"])
  TM(["Team Member"])
  VW(["Viewer"])

  PM --> UC1["Create/Edit/Delete Projects"]
  PM --> UC2["Approve SDLC Phase Gates"]
  PM --> UC3["Manage WBS Hierarchy"]
  PM --> UC4["Manage Risks, Budget & PERT"]
  TM --> UC5["Update Task Status & Kanban"]
  TM --> UC6["Log Actual Hours & Comments"]
  VW --> UC7["View Dashboards & Export Reports"]
```

## 4. Data Flow Diagram (Progress Propagation)
```mermaid
flowchart LR
  TaskUpdate["Task Status / Hours Updated"] --> Tx["Prisma Transaction"]
  Tx --> WBS["Recalculate WBS Nodes (Bottom-Up)"]
  WBS --> Phase["Recalculate SDLC Phase %"]
  Phase --> Proj["Recalculate Project Overall %"]
  Proj --> Log["Write ActivityLog & Notifications"]
  Log --> UI["Dashboard, Gantt, WBS & Reports Reflect Truth"]
```
