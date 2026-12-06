# Software Requirements Specification (SRS) — OpenPro

## 1. Problem Statement
Academic and enterprise IT teams frequently manage software projects across disconnected spreadsheets, static Gantt tools, and generic task trackers that lack integrated support for Software Development Life Cycle (SDLC) governance, hierarchical Work Breakdown Structures (WBS), PERT/CPM network scheduling, risk matrices, and effort-weighted progress rollups. **OpenPro** unifies these core IT Project Management disciplines into a single, persistent, PostgreSQL-backed web platform.

## 2. Project Objectives
- Provide a real-time, single-source-of-truth IT Project Management platform built on Next.js, TypeScript, Prisma, and PostgreSQL.
- Support multiple SDLC methodologies (Waterfall with approval gates, Agile, Spiral, V-Model, Iterative).
- Implement an interactive hierarchical WBS (100% rule, automatic numbering, cycle prevention, PNG export).
- Deliver interconnected Task Management, Kanban, Gantt Chart, PERT/CPM network analysis, Milestone, Team, Risk, Budget, and Reporting modules.
- Enforce server-side Role-Based Access Control (`PROJECT_MANAGER`, `TEAM_MEMBER`, `VIEWER`) and project-level data isolation.

## 3. Project Scope
- **In Scope**: Authentication & RBAC, Multi-project management, SDLC lifecycle governance, WBS tree & table, Task management with dependencies & comments, Drag-and-drop Kanban, Interactive Gantt, PERT/CPM calculations & AON diagram, Milestones, Team workload & capacity, 5×5 Risk Register, Budget & INR expense tracking, PDF/CSV Reports, Activity Logs, and In-app Notifications.
- **Out of Scope**: Native mobile apps, external Jira/GitHub two-way webhooks, and multi-currency live FX conversion.

## 4. Functional Requirements
- **FR1 (Auth & RBAC)**: Register, login, bcrypt password hashing, JWT sessions, backend role enforcement.
- **FR2 (Projects & SDLC)**: Create projects with methodology templates, manage phase status, enforce Waterfall predecessor approval gates.
- **FR3 (WBS)**: Add, edit, move, delete WBS nodes; auto-recalculate hierarchical codes (`1.0`, `1.1`, `1.1.1`); prevent circular hierarchies; export PNG.
- **FR4 (Tasks, Kanban & Gantt)**: CRUD tasks, drag-and-drop status updates, interactive schedule editing, effort-weighted progress propagation.
- **FR5 (PERT/CPM)**: Compute $T_e = (O + 4M + P)/6$, variance $((P-O)/6)^2$, ES/EF/LS/LF, Total Float, and Critical Path.
- **FR6 (Risk & Budget)**: 5×5 Risk Matrix, `Decimal(14,2)` monetary tracking, overrun alerts.
- **FR7 (Reports)**: Generate 9 report types with CSV, PDF, and Print exports.

## 5. Non-Functional Requirements
- **Security**: Passwords hashed with `bcryptjs` (cost 12); all API routes validate session, project membership, and Zod schemas.
- **Performance**: Indexed PostgreSQL foreign keys and single-transaction progress rollups.
- **Usability**: Responsive Linear/Jira-inspired UI with dark/light mode, loading skeletons, and Sonner toast feedback.

## 6. Feasibility Study
- **Technical**: Built on mature open-source technologies (Next.js 16, PostgreSQL 16, Prisma 6, React Flow, Recharts, dnd-kit).
- **Operational**: Zero-cost local deployment via Docker Compose or Homebrew PostgreSQL; intuitive role-based workflows.
- **Economic**: Eliminates commercial licensing costs for academic and small-to-medium IT teams.
