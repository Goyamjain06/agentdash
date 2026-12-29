/** The SDK and API, in one place so the docs, settings and setup steps agree. */

/*
 * The import is a local path on purpose. "agentdash" and the "@agentdash" scope on npm belong
 * to other people, so don't show either one, or an npm install line, until a name is ours.
 */
export const CHECKPOINT = `// import path confirmed at release
import { checkpoint } from "./agentdash";

// Call checkpoint() when your agent needs a human
await checkpoint({
  title: "Extend session lifetime to 30 days",
  risk: "critical",     // low | medium | high | critical
  category: "security", // code | security | architecture | external
  reason: "auth/ is a protected path and requires human review.",
  file: "services/auth/session.ts",
  diff: patch,          // unified diff string
});
// Agent blocks here. Resumes when approved.
// Throws AgentDashRejectedError if rejected.`;

export const HANDLE = `// import path confirmed at release
import { checkpoint, AgentDashRejectedError } from "./agentdash";

try {
  await checkpoint(change);
  await applyChange();
} catch (error) {
  if (!(error instanceof AgentDashRejectedError)) throw error;
  await dropChange();
}`;

export const envFor = (name: string) => `AGENTDASH_URL=https://agentdash.example.com
AGENTDASH_API_KEY=ad_live_xxx
AGENTDASH_AGENT="${name.trim()}"`;

export const ENV = envFor("payments-coder");

export const CURL = `curl -X POST "$AGENTDASH_URL/api/v1/approvals" \\
  -H "Authorization: Bearer $AGENTDASH_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "agent": "payments-coder",
    "title": "Extend session lifetime to 30 days",
    "risk": "critical",
    "category": "security",
    "reason": "auth/ is a protected path and requires human review.",
    "file": "services/auth/session.ts"
  }'`;

export interface Param {
  name: string;
  type: string;
  required?: boolean;
  text: string;
}

export interface Endpoint {
  id: string;
  method: "GET" | "POST";
  path: string;
  title: string;
  text: string;
  paramsTitle: string;
  params: Param[];
  returns: string;
  status: string;
  /** Designed, but doesn't answer yet. */
  planned?: boolean;
  request: string;
  response: string;
}

export const ENDPOINTS: Endpoint[] = [
  {
    id: "create-approval",
    method: "POST",
    path: "/api/v1/approvals",
    title: "Create an approval request",
    text: "Asks a person to decide. The request appears on /live.",
    paramsTitle: "Body",
    params: [
      { name: "agent", type: "string", required: true, text: "The agent asking for a decision. The SDK sends AGENTDASH_AGENT." },
      { name: "title", type: "string", required: true, text: "The change in a few words. Reviewers read this first." },
      { name: "risk", type: "enum", required: true, text: "low, medium, high, or critical. High and critical ask the approver to confirm." },
      { name: "category", type: "enum", required: true, text: "code, security, architecture, or external." },
      { name: "reason", type: "string", required: true, text: "Why this needs a person." },
      { name: "file", type: "string", text: "The main file that changes." },
      { name: "diff", type: "string", text: "A unified diff, shown under the reason. Up to 200,000 characters." },
      { name: "timeoutSeconds", type: "integer", text: "How long a person has to decide, from 10 to 86400. The default is 900." },
    ],
    returns: "Returns the approvalId to poll with.",
    status: "201 Created",
    request: CURL,
    response: `{
  "approvalId": "apr_3f1c9a7e5b2d4c8096e1a4d7b0c3f652",
  "status": "pending",
  "decision": null,
  "approvedBy": null,
  "decidedBy": null,
  "decidedAt": null,
  "note": null,
  "createdAt": "2026-12-28T14:20:57Z",
  "expiresAt": "2026-12-28T14:35:57Z"
}`,
  },
  {
    id: "get-approval",
    method: "GET",
    path: "/api/v1/approvals/:id",
    title: "Get the decision",
    text: "Polls for the human decision. checkpoint() does this for you, and throws unless the answer is yes. A key can only read approvals it created.",
    paramsTitle: "Path",
    params: [{ name: "id", type: "string", required: true, text: "The approvalId from the create call." }],
    returns: "status is pending until someone decides, then decided. If no one does in time, it becomes expired and decision stays null. approvedBy is only set for an approval.",
    status: "200 OK",
    request: `curl "$AGENTDASH_URL/api/v1/approvals/apr_3f1c9a7e5b2d4c8096e1a4d7b0c3f652" \\
  -H "Authorization: Bearer $AGENTDASH_API_KEY"`,
    response: `{
  "approvalId": "apr_3f1c9a7e5b2d4c8096e1a4d7b0c3f652",
  "status": "decided",
  "decision": "approved",
  "approvedBy": "sarah@team.com",
  "decidedBy": "sarah@team.com",
  "decidedAt": "2026-12-28T14:23:10Z",
  "note": null,
  "createdAt": "2026-12-28T14:20:57Z",
  "expiresAt": "2026-12-28T14:35:57Z"
}`,
  },
  {
    id: "register-agent",
    method: "POST",
    path: "/api/v1/agents/register",
    title: "Register an agent",
    planned: true,
    text: "Will add an agent to the network map. Calling it again with the same name updates the agent.",
    paramsTitle: "Body",
    params: [
      { name: "agent", type: "string", required: true, text: "The agent's name, the same as AGENTDASH_AGENT. People can change how it shows in Settings." },
      { name: "type", type: "enum", required: true, text: "lead, coder, reviewer, tester, analyst, or assistant." },
      { name: "owner", type: "string", text: "The person this agent works with." },
    ],
    returns: "Returns the agent as AgentDash stored it.",
    status: "201 Created",
    request: `curl -X POST "$AGENTDASH_URL/api/v1/agents/register" \\
  -H "Authorization: Bearer $AGENTDASH_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "agent": "payments-coder",
    "type": "coder"
  }'`,
    response: `{
  "agent": "payments-coder",
  "type": "coder",
  "status": "idle"
}`,
  },
];
