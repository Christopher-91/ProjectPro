import "dotenv/config";
import bcrypt from "bcryptjs";
import {
  ApprovalStatus,
  MilestoneStatus,
  NotificationType,
  PhaseStatus,
  Priority,
  PrismaClient,
  ProjectRole,
  ProjectStatus,
  RiskStatus,
  TaskStatus,
} from "@prisma/client";
import { SDLC_TEMPLATES } from "../src/lib/sdlc";
import { calculateRiskScore, classifyRiskSeverity } from "../src/lib/risk";
import { computePERTandCPM } from "../src/lib/pert";
import { recalculateProjectProgress } from "../src/lib/progress";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding OpenPro PostgreSQL database...");
  const passwordHash = await bcrypt.hash("OpenPro@2026", 12);

  // 1. Seed Users (6 sample team members)
  const usersData = [
    {
      name: "Arjun Mehta",
      email: "arjun.mehta@openpro.dev",
      jobTitle: "Senior IT Project Manager",
      weeklyCapacityHours: 40,
    },
    {
      name: "Priya Nair",
      email: "priya.nair@openpro.dev",
      jobTitle: "Lead Full-Stack Engineer",
      weeklyCapacityHours: 40,
    },
    {
      name: "Rohan Verma",
      email: "rohan.verma@openpro.dev",
      jobTitle: "Backend & Database Architect",
      weeklyCapacityHours: 40,
    },
    {
      name: "Ananya Iyer",
      email: "ananya.iyer@openpro.dev",
      jobTitle: "UI/UX Designer",
      weeklyCapacityHours: 36,
    },
    {
      name: "Karthik Rao",
      email: "karthik.rao@openpro.dev",
      jobTitle: "QA & DevOps Engineer",
      weeklyCapacityHours: 40,
    },
    {
      name: "Vikram Singh",
      email: "vikram.singh@openpro.dev",
      jobTitle: "Executive Stakeholder",
      weeklyCapacityHours: 20,
    },
  ];

  const users = [];
  for (const u of usersData) {
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: { name: u.name, jobTitle: u.jobTitle, passwordHash },
      create: { ...u, passwordHash },
    });
    users.push(user);
  }
  const [arjun, priya, rohan, ananya, karthik, vikram] = users;

  // 2. Seed SDLC Methodologies
  for (const tmpl of Object.values(SDLC_TEMPLATES)) {
    await prisma.sDLCMethodology.upsert({
      where: { key: tmpl.key },
      update: {
        name: tmpl.name,
        description: tmpl.description,
        isIterative: tmpl.isIterative,
      },
      create: {
        key: tmpl.key,
        name: tmpl.name,
        description: tmpl.description,
        isIterative: tmpl.isIterative,
      },
    });
  }

  const waterfall = await prisma.sDLCMethodology.findUniqueOrThrow({
    where: { key: "WATERFALL" },
  });

  // Reset existing demo project if re-seeding
  await prisma.project.deleteMany({
    where: { name: "E-commerce Website Development" },
  });

  const now = new Date();
  const day = (offset: number) =>
    new Date(now.getTime() + offset * 24 * 60 * 60 * 1000);

  // 3. Create Sample Project: E-commerce Website Development
  const project = await prisma.project.create({
    data: {
      name: "E-commerce Website Development",
      description:
        "End-to-end development of a scalable B2C e-commerce platform with catalog, cart, UPI/card checkout, order tracking, and admin analytics.",
      objectives:
        "Launch a high-availability e-commerce storefront supporting 10,000+ concurrent shoppers with sub-300ms API latency and PCI-DSS compliant checkout.",
      scope:
        "Includes storefront UI, product catalog, cart & checkout, payment gateway integration, inventory management, QA automation, and cloud deployment.",
      startDate: day(-45),
      expectedEndDate: day(45),
      estimatedBudget: 1800000,
      currency: "INR",
      priority: Priority.HIGH,
      status: ProjectStatus.IN_PROGRESS,
      methodologyId: waterfall.id,
      managerId: arjun.id,
    },
  });

  // 4. Add Project Members
  const memberRoles = [
    { user: arjun, role: ProjectRole.PROJECT_MANAGER, resp: "Overall governance, SDLC gates, risk & budget", hrs: 40 },
    { user: priya, role: ProjectRole.TEAM_MEMBER, resp: "Frontend & Checkout Engineering", hrs: 40 },
    { user: rohan, role: ProjectRole.TEAM_MEMBER, resp: "PostgreSQL Schema, APIs & Payments", hrs: 40 },
    { user: ananya, role: ProjectRole.TEAM_MEMBER, resp: "UI/UX Wireframes & Design System", hrs: 36 },
    { user: karthik, role: ProjectRole.TEAM_MEMBER, resp: "QA Automation & Cloud Deployment", hrs: 40 },
    { user: vikram, role: ProjectRole.VIEWER, resp: "Executive Sponsor & Stakeholder", hrs: 10 },
  ];
  for (const m of memberRoles) {
    await prisma.projectMember.create({
      data: {
        projectId: project.id,
        userId: m.user.id,
        role: m.role,
        responsibilities: m.resp,
        allocatedHoursPerWeek: m.hrs,
      },
    });
  }

  // 5. Create 7 Waterfall SDLC Phases
  const phaseTemplates = SDLC_TEMPLATES.WATERFALL.phases;
  const phases = [];
  for (let i = 0; i < phaseTemplates.length; i++) {
    const pt = phaseTemplates[i];
    const isCompleted = i < 2;
    const isInProgress = i === 2 || i === 3;
    const ph = await prisma.sDLCPhase.create({
      data: {
        projectId: project.id,
        name: pt.name,
        description: pt.description,
        orderIndex: pt.orderIndex,
        iterationNumber: 1,
        deliverables: pt.deliverables,
        approvalGateRequired: pt.approvalGateRequired,
        status: isCompleted
          ? PhaseStatus.COMPLETED
          : isInProgress
            ? PhaseStatus.IN_PROGRESS
            : PhaseStatus.NOT_STARTED,
        approvalStatus: isCompleted
          ? ApprovalStatus.APPROVED
          : ApprovalStatus.PENDING,
        startDate: day(-45 + i * 12),
        endDate: day(-33 + i * 12),
      },
    });
    phases.push(ph);
    if (i > 0) {
      await prisma.phaseDependency.create({
        data: { phaseId: ph.id, predecessorId: phases[i - 1].id },
      });
    }
  }

  // 6. Create Complete Hierarchical WBS (1.0 -> 1.1..1.7 -> 1.x.y)
  const rootWbs = await prisma.wBSNode.create({
    data: {
      projectId: project.id,
      wbsCode: "1.0",
      title: "E-commerce Website Development",
      description: "Complete project scope baseline (100% Rule)",
      level: 1,
      sortOrder: 1,
      ownerId: arjun.id,
      estimatedHours: 640,
      estimatedCost: 1800000,
      deadline: day(45),
    },
  });

  const wbsStructure = [
    {
      phaseIdx: 0,
      title: "Project Planning",
      children: [
        { title: "Define Project Scope", owner: arjun, hrs: 24, cost: 60000 },
        { title: "Estimate Budget", owner: arjun, hrs: 16, cost: 40000 },
        { title: "Allocate Resources", owner: arjun, hrs: 16, cost: 40000 },
      ],
    },
    {
      phaseIdx: 1,
      title: "Requirement Analysis",
      children: [
        { title: "Functional Requirements", owner: ananya, hrs: 32, cost: 80000 },
        { title: "Non-functional Requirements", owner: rohan, hrs: 24, cost: 65000 },
      ],
    },
    {
      phaseIdx: 2,
      title: "System Design",
      children: [
        { title: "UI/UX Design", owner: ananya, hrs: 48, cost: 130000 },
        { title: "Database Design", owner: rohan, hrs: 40, cost: 120000 },
        { title: "System Architecture", owner: priya, hrs: 32, cost: 100000 },
      ],
    },
    {
      phaseIdx: 3,
      title: "Implementation and Development",
      children: [
        { title: "Frontend Development", owner: priya, hrs: 120, cost: 340000 },
        { title: "Backend Development", owner: rohan, hrs: 120, cost: 360000 },
        { title: "Database Integration", owner: rohan, hrs: 48, cost: 135000 },
      ],
    },
    {
      phaseIdx: 4,
      title: "Testing",
      children: [
        { title: "Unit Testing", owner: karthik, hrs: 32, cost: 80000 },
        { title: "Integration Testing", owner: karthik, hrs: 32, cost: 85000 },
        { title: "System Testing", owner: karthik, hrs: 24, cost: 70000 },
      ],
    },
    {
      phaseIdx: 5,
      title: "Deployment",
      children: [
        { title: "Production Configuration", owner: karthik, hrs: 20, cost: 60000 },
        { title: "Application Deployment", owner: karthik, hrs: 16, cost: 50000 },
      ],
    },
    {
      phaseIdx: 6,
      title: "Maintenance",
      children: [
        { title: "Bug Fixes", owner: priya, hrs: 24, cost: 50000 },
        { title: "Performance Improvements", owner: rohan, hrs: 24, cost: 55000 },
      ],
    },
  ];

  const leafWbsNodes: Array<{ id: string; phaseId: string; title: string }> = [];
  for (let i = 0; i < wbsStructure.length; i++) {
    const group = wbsStructure[i];
    const phase = phases[group.phaseIdx];
    const parentNode = await prisma.wBSNode.create({
      data: {
        projectId: project.id,
        parentId: rootWbs.id,
        sdlcPhaseId: phase.id,
        wbsCode: `1.${i + 1}`,
        title: group.title,
        level: 2,
        sortOrder: i + 1,
        ownerId: arjun.id,
        estimatedHours: group.children.reduce((s, c) => s + c.hrs, 0),
        estimatedCost: group.children.reduce((s, c) => s + c.cost, 0),
        deadline: phase.endDate,
      },
    });

    for (let j = 0; j < group.children.length; j++) {
      const child = group.children[j];
      const leaf = await prisma.wBSNode.create({
        data: {
          projectId: project.id,
          parentId: parentNode.id,
          sdlcPhaseId: phase.id,
          wbsCode: `1.${i + 1}.${j + 1}`,
          title: child.title,
          level: 3,
          sortOrder: j + 1,
          ownerId: child.owner.id,
          estimatedHours: child.hrs,
          estimatedCost: child.cost,
          deadline: phase.endDate,
        },
      });
      leafWbsNodes.push({ id: leaf.id, phaseId: phase.id, title: child.title });
    }
  }

  // 7. Create 26 Interconnected Tasks
  const taskSpecs: Array<{
    title: string;
    wbsIdx: number;
    assignee: typeof arjun;
    priority: Priority;
    status: TaskStatus;
    pct: number;
    est: number;
    act: number;
    sOff: number;
    dOff: number;
  }> = [
    { title: "Finalize Project Charter & Sign-off", wbsIdx: 0, assignee: arjun, priority: Priority.HIGH, status: TaskStatus.COMPLETED, pct: 100, est: 12, act: 11, sOff: -44, dOff: -40 },
    { title: "Stakeholder Scope Baseline Workshop", wbsIdx: 0, assignee: arjun, priority: Priority.MEDIUM, status: TaskStatus.COMPLETED, pct: 100, est: 12, act: 12, sOff: -40, dOff: -37 },
    { title: "Cost & Budget Breakdown (INR)", wbsIdx: 1, assignee: arjun, priority: Priority.HIGH, status: TaskStatus.COMPLETED, pct: 100, est: 16, act: 15, sOff: -38, dOff: -35 },
    { title: "Team RACI & Resource Allocation Plan", wbsIdx: 2, assignee: arjun, priority: Priority.MEDIUM, status: TaskStatus.COMPLETED, pct: 100, est: 16, act: 16, sOff: -36, dOff: -33 },
    { title: "Elicit Customer Storefront User Stories", wbsIdx: 3, assignee: ananya, priority: Priority.HIGH, status: TaskStatus.COMPLETED, pct: 100, est: 16, act: 18, sOff: -33, dOff: -28 },
    { title: "Document Admin & Inventory Requirements", wbsIdx: 3, assignee: ananya, priority: Priority.MEDIUM, status: TaskStatus.COMPLETED, pct: 100, est: 16, act: 14, sOff: -29, dOff: -25 },
    { title: "Define SLA, Security & PCI-DSS NFRs", wbsIdx: 4, assignee: rohan, priority: Priority.CRITICAL, status: TaskStatus.COMPLETED, pct: 100, est: 24, act: 22, sOff: -28, dOff: -21 },
    { title: "Design Storefront Figma Wireframes", wbsIdx: 5, assignee: ananya, priority: Priority.HIGH, status: TaskStatus.COMPLETED, pct: 100, est: 24, act: 26, sOff: -21, dOff: -14 },
    { title: "Build Design System & Component Tokens", wbsIdx: 5, assignee: ananya, priority: Priority.MEDIUM, status: TaskStatus.COMPLETED, pct: 100, est: 24, act: 22, sOff: -16, dOff: -10 },
    { title: "Design Normalized PostgreSQL ERD", wbsIdx: 6, assignee: rohan, priority: Priority.CRITICAL, status: TaskStatus.COMPLETED, pct: 100, est: 20, act: 19, sOff: -20, dOff: -12 },
    { title: "Define API Contracts & OpenAPI Spec", wbsIdx: 6, assignee: rohan, priority: Priority.HIGH, status: TaskStatus.UNDER_REVIEW, pct: 90, est: 20, act: 18, sOff: -14, dOff: -2 }, // Overdue!
    { title: "Cloud Architecture & CDN Topology", wbsIdx: 7, assignee: priya, priority: Priority.HIGH, status: TaskStatus.COMPLETED, pct: 100, est: 32, act: 30, sOff: -15, dOff: -6 },
    { title: "Build Product Catalog & Search UI", wbsIdx: 8, assignee: priya, priority: Priority.HIGH, status: TaskStatus.COMPLETED, pct: 100, est: 40, act: 42, sOff: -8, dOff: 2 },
    { title: "Implement Shopping Cart & Wishlist", wbsIdx: 8, assignee: priya, priority: Priority.HIGH, status: TaskStatus.IN_PROGRESS, pct: 75, est: 40, act: 28, sOff: -5, dOff: 8 },
    { title: "Build Checkout & Order Summary Flow", wbsIdx: 8, assignee: priya, priority: Priority.CRITICAL, status: TaskStatus.IN_PROGRESS, pct: 50, est: 40, act: 20, sOff: -2, dOff: 12 },
    { title: "Implement Auth & JWT Session APIs", wbsIdx: 9, assignee: rohan, priority: Priority.CRITICAL, status: TaskStatus.COMPLETED, pct: 100, est: 32, act: 30, sOff: -10, dOff: -1 },
    { title: "Develop Catalog, Cart & Order APIs", wbsIdx: 9, assignee: rohan, priority: Priority.HIGH, status: TaskStatus.IN_PROGRESS, pct: 65, est: 48, act: 32, sOff: -4, dOff: 10 },
    { title: "Integrate Razorpay / UPI Payment Gateway", wbsIdx: 9, assignee: rohan, priority: Priority.CRITICAL, status: TaskStatus.TODO, pct: 10, est: 40, act: 4, sOff: 2, dOff: 16 },
    { title: "Configure Prisma Migrations & Connection Pool", wbsIdx: 10, assignee: rohan, priority: Priority.HIGH, status: TaskStatus.COMPLETED, pct: 100, est: 24, act: 22, sOff: -9, dOff: -2 },
    { title: "Optimize Product Search Indexes", wbsIdx: 10, assignee: rohan, priority: Priority.MEDIUM, status: TaskStatus.TODO, pct: 0, est: 24, act: 0, sOff: 4, dOff: 15 },
    { title: "Write Vitest Unit Tests for Cart & Pricing", wbsIdx: 11, assignee: karthik, priority: Priority.HIGH, status: TaskStatus.TODO, pct: 0, est: 32, act: 0, sOff: 12, dOff: 22 },
    { title: "Execute API & Payment Integration Tests", wbsIdx: 12, assignee: karthik, priority: Priority.CRITICAL, status: TaskStatus.BACKLOG, pct: 0, est: 32, act: 0, sOff: 18, dOff: 28 },
    { title: "Run Load Testing & UAT Sign-off", wbsIdx: 13, assignee: karthik, priority: Priority.HIGH, status: TaskStatus.BACKLOG, pct: 0, est: 24, act: 0, sOff: 24, dOff: 33 },
    { title: "Provision Production PostgreSQL & SSL", wbsIdx: 14, assignee: karthik, priority: Priority.CRITICAL, status: TaskStatus.BACKLOG, pct: 0, est: 20, act: 0, sOff: 30, dOff: 37 },
    { title: "Execute Zero-Downtime Production Launch", wbsIdx: 15, assignee: karthik, priority: Priority.CRITICAL, status: TaskStatus.BACKLOG, pct: 0, est: 16, act: 0, sOff: 36, dOff: 40 },
    { title: "Post-Launch Monitoring & Core Web Vitals", wbsIdx: 17, assignee: priya, priority: Priority.MEDIUM, status: TaskStatus.BACKLOG, pct: 0, est: 24, act: 0, sOff: 40, dOff: 45 },
  ];

  const createdTasks = [];
  for (let i = 0; i < taskSpecs.length; i++) {
    const spec = taskSpecs[i];
    const leaf = leafWbsNodes[spec.wbsIdx];
    const t = await prisma.task.create({
      data: {
        projectId: project.id,
        sdlcPhaseId: leaf.phaseId,
        wbsNodeId: leaf.id,
        assigneeId: spec.assignee.id,
        title: spec.title,
        description: `Work package deliverable for ${leaf.title}`,
        priority: spec.priority,
        status: spec.status,
        completionPercentage: spec.pct,
        estimatedHours: spec.est,
        actualHours: spec.act,
        startDate: day(spec.sOff),
        dueDate: day(spec.dOff),
      },
    });
    createdTasks.push(t);
  }

  // Task dependencies & sample comment
  await prisma.taskDependency.createMany({
    data: [
      { taskId: createdTasks[4].id, predecessorId: createdTasks[0].id },
      { taskId: createdTasks[7].id, predecessorId: createdTasks[4].id },
      { taskId: createdTasks[9].id, predecessorId: createdTasks[6].id },
      { taskId: createdTasks[13].id, predecessorId: createdTasks[12].id },
      { taskId: createdTasks[17].id, predecessorId: createdTasks[16].id },
      { taskId: createdTasks[20].id, predecessorId: createdTasks[16].id },
      { taskId: createdTasks[24].id, predecessorId: createdTasks[22].id },
    ],
  });

  await prisma.taskComment.create({
    data: {
      taskId: createdTasks[13].id,
      userId: priya.id,
      content: "Cart persistence and discount coupon state are ready for review.",
    },
  });

  // 8. Create 6 Milestones
  await prisma.milestone.createMany({
    data: [
      {
        projectId: project.id,
        sdlcPhaseId: phases[0].id,
        ownerId: arjun.id,
        name: "Project Charter & Scope Approved",
        targetDate: day(-33),
        status: MilestoneStatus.COMPLETED,
        deliverables: "Signed Charter, WBS Baseline",
      },
      {
        projectId: project.id,
        sdlcPhaseId: phases[1].id,
        ownerId: ananya.id,
        name: "SRS Sign-off",
        targetDate: day(-21),
        status: MilestoneStatus.COMPLETED,
        deliverables: "Approved SRS v1.0",
      },
      {
        projectId: project.id,
        sdlcPhaseId: phases[2].id,
        ownerId: rohan.id,
        name: "Architecture & ERD Freeze",
        targetDate: day(-3),
        status: MilestoneStatus.OVERDUE,
        deliverables: "Final ERD, OpenAPI Spec",
      },
      {
        projectId: project.id,
        sdlcPhaseId: phases[3].id,
        ownerId: priya.id,
        name: "Alpha Build Complete",
        targetDate: day(15),
        status: MilestoneStatus.IN_PROGRESS,
        deliverables: "Storefront + Checkout Beta",
      },
      {
        projectId: project.id,
        sdlcPhaseId: phases[4].id,
        ownerId: karthik.id,
        name: "UAT Sign-off",
        targetDate: day(32),
        status: MilestoneStatus.UPCOMING,
        deliverables: "QA & Load Test Report",
      },
      {
        projectId: project.id,
        sdlcPhaseId: phases[5].id,
        ownerId: karthik.id,
        name: "Production Go-Live",
        targetDate: day(40),
        status: MilestoneStatus.UPCOMING,
        deliverables: "Live E-commerce Storefront",
      },
    ],
  });

  // 9. Create 6 Project Risks
  const riskSpecs = [
    {
      code: "RSK-001",
      title: "Payment Gateway Sandbox & Webhook Delays",
      category: "Technical",
      p: 4,
      i: 5,
      owner: rohan,
      mitigation: "Implement idempotent webhook handlers and mock payment adapter.",
      contingency: "Switch to secondary UPI aggregator within 48 hours.",
      status: RiskStatus.MITIGATING,
    },
    {
      code: "RSK-002",
      title: "Scope Creep on Custom Recommendation Engine",
      category: "Schedule",
      p: 4,
      i: 4,
      owner: arjun,
      mitigation: "Enforce formal Change Control Board review for Phase 2 features.",
      contingency: "Defer AI recommendations to Maintenance phase.",
      status: RiskStatus.MONITORING,
    },
    {
      code: "RSK-003",
      title: "Database Bottleneck During Flash Sales",
      category: "Technical",
      p: 3,
      i: 5,
      owner: rohan,
      mitigation: "Add Redis product caching and PostgreSQL composite indexes.",
      contingency: "Enable read-replica auto-scaling.",
      status: RiskStatus.IDENTIFIED,
    },
    {
      code: "RSK-004",
      title: "Third-Party Courier API Downtime",
      category: "External",
      p: 3,
      i: 3,
      owner: priya,
      mitigation: "Queue shipping label generation with exponential backoff.",
      contingency: "Fallback to manual CSV manifest export.",
      status: RiskStatus.MONITORING,
    },
    {
      code: "RSK-005",
      title: "Cloud Infrastructure Cost Overrun",
      category: "Budget",
      p: 2,
      i: 4,
      owner: karthik,
      mitigation: "Configure AWS/Cloud billing alarms at 75% threshold.",
      contingency: "Right-size staging instances outside working hours.",
      status: RiskStatus.MITIGATING,
    },
    {
      code: "RSK-006",
      title: "Minor Browser CSS Regression on Legacy Safari",
      category: "Quality",
      p: 2,
      i: 2,
      owner: ananya,
      mitigation: "Run Playwright cross-browser checks in CI.",
      contingency: "Apply targeted PostCSS polyfills.",
      status: RiskStatus.RESOLVED,
    },
  ];

  for (const r of riskSpecs) {
    const score = calculateRiskScore(r.p, r.i);
    await prisma.risk.create({
      data: {
        projectId: project.id,
        ownerId: r.owner.id,
        code: r.code,
        title: r.title,
        category: r.category,
        probability: r.p,
        impact: r.i,
        riskScore: score,
        severity: classifyRiskSeverity(score),
        mitigationStrategy: r.mitigation,
        contingencyPlan: r.contingency,
        status: r.status,
      },
    });
  }

  // 10. Create Sample Budget Expenses (INR)
  await prisma.expense.createMany({
    data: [
      {
        projectId: project.id,
        recordedById: arjun.id,
        category: "Design",
        description: "UI/UX Design System & Prototyping",
        estimatedAmount: 150000,
        amount: 142000,
        expenseDate: day(-22),
      },
      {
        projectId: project.id,
        recordedById: rohan.id,
        category: "Infrastructure",
        description: "Cloud Staging Cluster & Managed PostgreSQL",
        estimatedAmount: 120000,
        amount: 135000,
        expenseDate: day(-15),
      },
      {
        projectId: project.id,
        recordedById: priya.id,
        category: "Development",
        description: "Frontend Storefront Sprint 1–2",
        estimatedAmount: 350000,
        amount: 340000,
        expenseDate: day(-8),
      },
      {
        projectId: project.id,
        recordedById: rohan.id,
        category: "Development",
        description: "Backend Core APIs & Auth",
        estimatedAmount: 360000,
        amount: 355000,
        expenseDate: day(-4),
      },
      {
        projectId: project.id,
        recordedById: karthik.id,
        category: "Licensing",
        description: "Payment Gateway & SSL Certificates",
        estimatedAmount: 85000,
        amount: 78000,
        expenseDate: day(-2),
      },
    ],
  });

  // 11. Create PERT Activities (A-H) & Compute CPM
  const pertInputs = [
    { code: "A", name: "Project Planning & Charter", o: 4, m: 6, p: 8, preds: [] as string[] },
    { code: "B", name: "Requirement Analysis (SRS)", o: 5, m: 7, p: 11, preds: ["A"] },
    { code: "C", name: "UI/UX & Design System", o: 6, m: 8, p: 12, preds: ["B"] },
    { code: "D", name: "Database & API Architecture", o: 5, m: 9, p: 13, preds: ["B"] },
    { code: "E", name: "Frontend Storefront Build", o: 10, m: 14, p: 20, preds: ["C"] },
    { code: "F", name: "Backend & Payment Gateway", o: 12, m: 16, p: 24, preds: ["D"] },
    { code: "G", name: "System & UAT Testing", o: 6, m: 8, p: 12, preds: ["E", "F"] },
    { code: "H", name: "Production Deployment", o: 2, m: 3, p: 6, preds: ["G"] },
  ];

  const pertRecords = new Map<string, string>();
  for (const pi of pertInputs) {
    const rec = await prisma.pERTActivity.create({
      data: {
        projectId: project.id,
        code: pi.code,
        name: pi.name,
        optimisticTime: pi.o,
        mostLikelyTime: pi.m,
        pessimisticTime: pi.p,
      },
    });
    pertRecords.set(pi.code, rec.id);
  }

  for (const pi of pertInputs) {
    const actId = pertRecords.get(pi.code)!;
    for (const pCode of pi.preds) {
      await prisma.pERTDependency.create({
        data: { activityId: actId, predecessorId: pertRecords.get(pCode)! },
      });
    }
  }

  const pertResult = computePERTandCPM(
    pertInputs.map((pi) => ({
      id: pertRecords.get(pi.code)!,
      code: pi.code,
      name: pi.name,
      optimisticTime: pi.o,
      mostLikelyTime: pi.m,
      pessimisticTime: pi.p,
      predecessorIds: pi.preds.map((c) => pertRecords.get(c)!),
    }))
  );

  for (const c of pertResult.activities) {
    await prisma.pERTActivity.update({
      where: { id: c.id },
      data: {
        expectedTime: c.expectedTime,
        variance: c.variance,
        earliestStart: c.earliestStart,
        earliestFinish: c.earliestFinish,
        latestStart: c.latestStart,
        latestFinish: c.latestFinish,
        totalFloat: c.totalFloat,
        isCritical: c.isCritical,
      },
    });
  }

  // 12. Recalculate single-source-of-truth progress across WBS, SDLC Phases, and Project
  const finalProgress = await recalculateProjectProgress(prisma, project.id);

  // 13. Activity Logs & Notifications
  await prisma.activityLog.createMany({
    data: [
      {
        projectId: project.id,
        userId: arjun.id,
        action: "PROJECT_CREATED",
        entityType: "Project",
        entityId: project.id,
        details: "Initialized E-commerce Website Development (Waterfall)",
      },
      {
        projectId: project.id,
        userId: arjun.id,
        action: "SDLC_PHASE_APPROVED",
        entityType: "SDLCPhase",
        entityId: phases[1].id,
        details: "Approved Requirement Analysis phase gate",
      },
      {
        projectId: project.id,
        userId: priya.id,
        action: "TASK_STATUS_CHANGED",
        entityType: "Task",
        entityId: createdTasks[12].id,
        details: "Completed Build Product Catalog & Search UI",
      },
    ],
  });

  await prisma.notification.createMany({
    data: [
      {
        userId: arjun.id,
        projectId: project.id,
        title: "Critical Risk Logged",
        message: "RSK-001: Payment Gateway Sandbox & Webhook Delays (Score 20/25)",
        type: NotificationType.CRITICAL_RISK,
        link: "/risks",
      },
      {
        userId: priya.id,
        projectId: project.id,
        title: "Task Assigned",
        message: "You are assigned to Build Checkout & Order Summary Flow",
        type: NotificationType.TASK_ASSIGNED,
        link: "/tasks",
      },
    ],
  });

  console.log(
    `Seed complete! Project "${project.name}" progress: ${finalProgress}%, Critical Path: ${pertResult.criticalPathCodes.join(" -> ")} (${pertResult.projectDuration} days)`
  );
}

main()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
