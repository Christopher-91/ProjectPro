export interface SDLCPhaseTemplate {
  name: string;
  description: string;
  orderIndex: number;
  iterationNumber: number;
  deliverables: string;
  approvalGateRequired: boolean;
}

export interface SDLCMethodologyTemplate {
  key: string;
  name: string;
  description: string;
  isIterative: boolean;
  phases: SDLCPhaseTemplate[];
}

export const SDLC_TEMPLATES: Record<string, SDLCMethodologyTemplate> = {
  WATERFALL: {
    key: "WATERFALL",
    name: "Waterfall Model",
    description:
      "Sequential, phase-gated software development lifecycle where each phase must be completed and optionally approved before the next begins.",
    isIterative: false,
    phases: [
      {
        name: "Project Planning",
        description:
          "Define project charter, scope baseline, resource allocation, budget estimation, and schedule.",
        orderIndex: 1,
        iterationNumber: 1,
        deliverables: "Project Charter, WBS Baseline, Budget Plan, Risk Register",
        approvalGateRequired: true,
      },
      {
        name: "Requirement Analysis",
        description:
          "Elicit, analyze, and document functional and non-functional requirements with stakeholders.",
        orderIndex: 2,
        iterationNumber: 1,
        deliverables: "Software Requirements Specification (SRS), Use Cases",
        approvalGateRequired: true,
      },
      {
        name: "System Design",
        description:
          "Design system architecture, database schema, API contracts, and UI/UX wireframes.",
        orderIndex: 3,
        iterationNumber: 1,
        deliverables: "Architecture Document, ERD, API Spec, UI/UX Prototypes",
        approvalGateRequired: true,
      },
      {
        name: "Implementation and Development",
        description:
          "Write production code, integrate database and third-party services, and conduct code reviews.",
        orderIndex: 4,
        iterationNumber: 1,
        deliverables: "Source Code, Database Migrations, Unit-Tested Modules",
        approvalGateRequired: true,
      },
      {
        name: "Testing",
        description:
          "Execute integration, system, performance, security, and user acceptance testing.",
        orderIndex: 5,
        iterationNumber: 1,
        deliverables: "Test Plan, Test Execution Report, Defect Log, UAT Sign-off",
        approvalGateRequired: true,
      },
      {
        name: "Deployment",
        description:
          "Configure production environment, execute release checklist, and launch to end users.",
        orderIndex: 6,
        iterationNumber: 1,
        deliverables: "Production Release, Deployment Runbook, Release Notes",
        approvalGateRequired: true,
      },
      {
        name: "Maintenance",
        description:
          "Monitor production health, resolve post-release defects, and deliver performance enhancements.",
        orderIndex: 7,
        iterationNumber: 1,
        deliverables: "SLA Reports, Patch Releases, Performance Audit",
        approvalGateRequired: false,
      },
    ],
  },
  AGILE: {
    key: "AGILE",
    name: "Agile Model",
    description:
      "Iterative sprint-based delivery focused on continuous feedback, incremental value, and adaptive planning.",
    isIterative: true,
    phases: [
      {
        name: "Product Discovery & Backlog",
        description:
          "Establish product vision, user personas, epic breakdown, and prioritized product backlog.",
        orderIndex: 1,
        iterationNumber: 1,
        deliverables: "Product Vision, Prioritized Backlog, Definition of Done",
        approvalGateRequired: false,
      },
      {
        name: "Sprint 1: Core Foundation",
        description:
          "Set up repository, CI/CD, authentication, and core domain models.",
        orderIndex: 2,
        iterationNumber: 1,
        deliverables: "Working Auth & Core Skeleton, Sprint 1 Review Demo",
        approvalGateRequired: false,
      },
      {
        name: "Sprint 2: Primary Features",
        description:
          "Deliver primary business workflows, APIs, and interactive user interfaces.",
        orderIndex: 3,
        iterationNumber: 2,
        deliverables: "Feature Increment v0.2, Automated Tests, Retro Notes",
        approvalGateRequired: false,
      },
      {
        name: "Sprint 3: Integration & Hardening",
        description:
          "Integrate external services, optimize performance, and complete end-to-end QA.",
        orderIndex: 4,
        iterationNumber: 3,
        deliverables: "Release Candidate, E2E Test Suite, Security Scan",
        approvalGateRequired: false,
      },
      {
        name: "Release & Retrospective",
        description:
          "Deploy production increment, gather user telemetry, and conduct sprint retrospective.",
        orderIndex: 5,
        iterationNumber: 4,
        deliverables: "Production Increment, Telemetry Dashboard, Retro Actions",
        approvalGateRequired: false,
      },
    ],
  },
  SPIRAL: {
    key: "SPIRAL",
    name: "Spiral Model",
    description:
      "Risk-driven lifecycle combining iterative prototyping with systematic risk analysis in each spiral cycle.",
    isIterative: true,
    phases: [
      {
        name: "Spiral 1: Concept & Risk Assessment",
        description:
          "Determine objectives, identify technical/business risks, and build proof-of-concept.",
        orderIndex: 1,
        iterationNumber: 1,
        deliverables: "Risk Matrix v1, Feasibility Prototype, Stakeholder Review",
        approvalGateRequired: false,
      },
      {
        name: "Spiral 2: Architecture & Prototyping",
        description:
          "Evaluate architectural alternatives, mitigate high risks, and validate UI/UX prototype.",
        orderIndex: 2,
        iterationNumber: 2,
        deliverables: "Validated Architecture, Interactive Prototype, Updated Risk Log",
        approvalGateRequired: false,
      },
      {
        name: "Spiral 3: Engineering & Verification",
        description:
          "Develop production modules, run verification suites, and resolve remaining integration risks.",
        orderIndex: 3,
        iterationNumber: 3,
        deliverables: "Integrated System Build, Verification Report",
        approvalGateRequired: false,
      },
      {
        name: "Spiral 4: Deployment & Evaluation",
        description:
          "Final customer evaluation, production rollout, and planning for next release cycle.",
        orderIndex: 4,
        iterationNumber: 4,
        deliverables: "Production Release, Post-Cycle Evaluation Report",
        approvalGateRequired: false,
      },
    ],
  },
  V_MODEL: {
    key: "V_MODEL",
    name: "V-Model",
    description:
      "Verification and validation model pairing each development stage with a corresponding testing phase.",
    isIterative: false,
    phases: [
      {
        name: "Requirements & Acceptance Planning",
        description:
          "Define business requirements alongside User Acceptance Test (UAT) criteria.",
        orderIndex: 1,
        iterationNumber: 1,
        deliverables: "BRD/SRS, UAT Test Plan",
        approvalGateRequired: true,
      },
      {
        name: "System & Architecture Design",
        description:
          "Design system architecture and corresponding system/integration test specifications.",
        orderIndex: 2,
        iterationNumber: 1,
        deliverables: "System Design Doc, Integration Test Plan",
        approvalGateRequired: true,
      },
      {
        name: "Module Design & Unit Test Spec",
        description:
          "Detail low-level component designs and unit test specifications.",
        orderIndex: 3,
        iterationNumber: 1,
        deliverables: "Low-Level Design, Unit Test Cases",
        approvalGateRequired: true,
      },
      {
        name: "Coding & Implementation",
        description:
          "Implement all software modules according to low-level specifications.",
        orderIndex: 4,
        iterationNumber: 1,
        deliverables: "Compiled Modules, Code Review Sign-off",
        approvalGateRequired: true,
      },
      {
        name: "Unit & Integration Testing",
        description:
          "Verify individual modules and inter-module interfaces against design specs.",
        orderIndex: 5,
        iterationNumber: 1,
        deliverables: "Unit Test Report, Integration Test Report",
        approvalGateRequired: true,
      },
      {
        name: "System & Acceptance Testing",
        description:
          "Validate full system behavior and execute stakeholder UAT before release.",
        orderIndex: 6,
        iterationNumber: 1,
        deliverables: "System Test Report, UAT Sign-off, Release Package",
        approvalGateRequired: true,
      },
    ],
  },
  ITERATIVE: {
    key: "ITERATIVE",
    name: "Iterative Model",
    description:
      "Incremental refinement approach building the system in repeated cycles of design, implementation, and review.",
    isIterative: true,
    phases: [
      {
        name: "Inception & Baseline",
        description:
          "Establish core scope, initial requirements, and baseline architecture.",
        orderIndex: 1,
        iterationNumber: 1,
        deliverables: "Scope Statement, Baseline Architecture",
        approvalGateRequired: false,
      },
      {
        name: "Iteration 1: Core Increment",
        description:
          "Build and test the minimum viable core capabilities.",
        orderIndex: 2,
        iterationNumber: 1,
        deliverables: "Increment 1 Build, Feedback Log",
        approvalGateRequired: false,
      },
      {
        name: "Iteration 2: Feature Expansion",
        description:
          "Refine architecture based on Iteration 1 feedback and add secondary modules.",
        orderIndex: 3,
        iterationNumber: 2,
        deliverables: "Increment 2 Build, Updated Test Suite",
        approvalGateRequired: false,
      },
      {
        name: "Iteration 3: Optimization & Transition",
        description:
          "Polish UX, optimize performance, finalize documentation, and deploy.",
        orderIndex: 4,
        iterationNumber: 3,
        deliverables: "Final Release, User Guide, Deployment Sign-off",
        approvalGateRequired: false,
      },
    ],
  },
};
