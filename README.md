# OpenPro — IT Project Management System

OpenPro is a full-stack, PostgreSQL-backed **IT Project Management System** built with Next.js (App Router + TypeScript), Prisma ORM, Auth.js, Tailwind CSS, shadcn/ui, React Flow, Recharts, and dnd-kit.

It demonstrates practical academic and enterprise implementation of **SDLC Governance**, **Work Breakdown Structure (WBS)**, **Task & Kanban Execution**, **Gantt Scheduling**, **PERT & Critical Path Method (CPM)**, **Milestones**, **Team Workload**, **5×5 Risk Management**, **Budget Tracking (INR)**, and **PDF/CSV Reporting**.

## Tech Stack
- **Frontend**: Next.js 16 (App Router, TypeScript), Tailwind CSS, shadcn/ui, Lucide Icons, Recharts, `@xyflow/react`, `@dnd-kit/core`, Zod + React Hook Form, Sonner
- **Backend**: Next.js Route Handlers, Auth.js (Credentials + bcryptjs + JWT), server-side RBAC (`PROJECT_MANAGER`, `TEAM_MEMBER`, `VIEWER`)
- **Database**: PostgreSQL 16 + Prisma ORM

## Local Setup Instructions

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure environment variables**:
   ```bash
   cp .env.example .env
   ```
   Ensure `DATABASE_URL` and `AUTH_SECRET` are set in `.env`.

3. **Start PostgreSQL (Docker Compose or local PostgreSQL)**:
   ```bash
   docker compose up -d
   ```

4. **Run Prisma migrations**:
   ```bash
   npx prisma migrate dev
   ```

5. **Seed the database with the academic demonstration project**:
   ```bash
   npx prisma db seed
   ```
   This seeds the **E-commerce Website Development** project with 7 Waterfall SDLC phases, hierarchical WBS, 26 interconnected tasks, 6 milestones, 6 risks, INR budget expenses, and 8 PERT/CPM activities.

6. **Launch the application**:
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

## Demo Credentials (Development Only)
- **Project Manager**: `arjun.mehta@openpro.dev` / `OpenPro@2026`
- **Team Member**: `priya.nair@openpro.dev` / `OpenPro@2026`
- **Viewer**: `vikram.singh@openpro.dev` / `OpenPro@2026`

## Running Tests & Production Build
```bash
npm test
npm run build
```

## Academic Documentation
See the [`docs/`](./docs) directory for the SRS, System Architecture, ERD, Use Case & Data Flow Mermaid diagrams, SDLC/WBS documentation, and Testing/Deployment guides.
# ProjectPro
