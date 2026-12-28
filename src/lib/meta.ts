import {
  Code2,
  FlaskConical,
  LineChart,
  ScanSearch,
  Sparkles,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import type { AgentType, Category, Risk, Status } from "./types";

export const TYPE: Record<AgentType, { label: string; plural: string; color: string; icon: LucideIcon }> = {
  lead: { label: "Lead", plural: "Leads", color: "#A855F7", icon: Workflow },
  coder: { label: "Coder", plural: "Coders", color: "#3B82F6", icon: Code2 },
  reviewer: { label: "Reviewer", plural: "Reviewers", color: "#22C55E", icon: ScanSearch },
  tester: { label: "Tester", plural: "Testers", color: "#EAB308", icon: FlaskConical },
  analyst: { label: "Analyst", plural: "Analysts", color: "#F97316", icon: LineChart },
  assistant: { label: "Assistant", plural: "Assistants", color: "#9CA3AF", icon: Sparkles },
};

export const TYPES = Object.keys(TYPE) as AgentType[];

export const STATUS: Record<Status, { label: string; color: string }> = {
  working: { label: "Working", color: "#22C55E" },
  thinking: { label: "Thinking", color: "#FACC15" },
  blocked: { label: "Blocked", color: "#EF4444" },
  idle: { label: "Idle", color: "#6B7280" },
};

/** slaSeconds: how long a decision may wait before it counts as late. */
export const RISK: Record<Risk, { label: string; color: string; slaSeconds: number }> = {
  low: { label: "Low", color: "#22C55E", slaSeconds: 4 * 3600 },
  medium: { label: "Medium", color: "#EAB308", slaSeconds: 2 * 3600 },
  high: { label: "High", color: "#F97316", slaSeconds: 30 * 60 },
  critical: { label: "Critical", color: "#EF4444", slaSeconds: 15 * 60 },
};

export const CATEGORY: Record<Category, { label: string; hint: string }> = {
  code: { label: "High-risk code", hint: "Changes to payments, auth, or data migrations" },
  security: { label: "Security", hint: "Secrets, permissions, sessions, and dependencies" },
  architecture: { label: "Architecture", hint: "New services, schemas, and cross-team contracts" },
  external: { label: "External API", hint: "Calls that leave your network or spend money" },
};

/** Approving these needs a second look, so the buttons stop favoring it. */
export const isSerious = (risk: Risk) => risk === "critical" || risk === "high";
