/** The planned SDK and API, in one place so the docs, settings and setup steps agree. */

export const INSTALL = "npm install @agentdash/sdk";

export const slug = (name: string) => name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "my-agent";

export const INIT = `import { AgentDash } from '@agentdash/sdk'

const dash = new AgentDash({ apiKey: 'ad_live_xxx' })`;

export const BLOCK = `${INIT}

// When your agent hits a risky change:
await dash.block({
  agentId: 'payments-coder-1',
  reason: 'Modifying auth middleware',
  riskLevel: 'high',
  diff: diffString,
  metadata: { pr: 492, files: ['auth/middleware.ts'] }
})

// Agent waits here until human approves/rejects
// Returns: { decision: 'approved', approvedBy: 'sarah@team.com' }`;

export const HANDLE = `const { decision, approvedBy } = await dash.block({ /* … */ })

if (decision === 'approved') {
  await applyChange()
} else {
  await revertChange()
}`;

export const connectSnippet = (name: string) => `import { AgentDash } from '@agentdash/sdk'

const dash = new AgentDash({ apiKey: process.env.AGENTDASH_API_KEY })

// Call this once when your agent starts
await dash.register({
  agentId: '${slug(name)}',
  name: '${name.trim()}',
  type: 'coder'
})`;

export const CURL = `curl -X POST "$AGENTDASH_URL/api/v1/approvals" \\
  -H "Authorization: Bearer $AGENTDASH_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "agentId": "payments-coder-1",
    "reason": "Modifying auth middleware",
    "riskLevel": "high",
    "metadata": { "pr": 492 }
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
  request: string;
  response: string;
}

export const ENDPOINTS: Endpoint[] = [
  {
    id: "create-approval",
    method: "POST",
    path: "/api/v1/approvals",
    title: "Create an approval request",
    text: "Puts a change in the approval queue and marks the agent as blocked.",
    paramsTitle: "Body",
    params: [
      { name: "agentId", type: "string", required: true, text: "The agent asking for a decision." },
      { name: "reason", type: "string", required: true, text: "Why this needs a person. Reviewers read this first." },
      { name: "riskLevel", type: "enum", required: true, text: "low, medium, high, or critical. Sets how long the decision may wait." },
      { name: "diff", type: "string", text: "A unified diff, shown next to the reason." },
      { name: "metadata", type: "object", text: "Anything else worth showing, such as a PR number or file list." },
    ],
    returns: "Returns the approvalId to poll with.",
    status: "201 Created",
    request: CURL,
    response: `{
  "approvalId": "apr_8Kd2mQ",
  "status": "pending",
  "createdAt": "2026-12-28T14:20:57Z"
}`,
  },
  {
    id: "get-approval",
    method: "GET",
    path: "/api/v1/approvals/:id",
    title: "Get the decision",
    text: "Polls for the human decision. dash.block() does this for you.",
    paramsTitle: "Path",
    params: [{ name: "id", type: "string", required: true, text: "The approvalId from the create call." }],
    returns: "status stays pending, and decision stays null, until someone decides.",
    status: "200 OK",
    request: `curl "$AGENTDASH_URL/api/v1/approvals/apr_8Kd2mQ" \\
  -H "Authorization: Bearer $AGENTDASH_API_KEY"`,
    response: `{
  "approvalId": "apr_8Kd2mQ",
  "status": "decided",
  "decision": "approved",
  "approvedBy": "sarah@team.com",
  "decidedAt": "2026-12-28T14:23:10Z"
}`,
  },
  {
    id: "register-agent",
    method: "POST",
    path: "/api/v1/agents/register",
    title: "Register an agent",
    text: "Adds an agent to the network map. Calling it again with the same agentId updates the agent.",
    paramsTitle: "Body",
    params: [
      { name: "agentId", type: "string", required: true, text: "A stable ID that you choose." },
      { name: "name", type: "string", required: true, text: "The name people see. It can be changed later in Settings." },
      { name: "type", type: "enum", required: true, text: "lead, coder, reviewer, tester, analyst, or assistant." },
      { name: "owner", type: "string", text: "The person this agent works with." },
    ],
    returns: "Returns the agent as AgentDash stored it.",
    status: "201 Created",
    request: `curl -X POST "$AGENTDASH_URL/api/v1/agents/register" \\
  -H "Authorization: Bearer $AGENTDASH_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "agentId": "payments-coder-1",
    "name": "payments-coder",
    "type": "coder"
  }'`,
    response: `{
  "agentId": "payments-coder-1",
  "name": "payments-coder",
  "type": "coder",
  "status": "idle"
}`,
  },
];

export const CHECKPOINT = `// 1. Install
// npm install @agentdash/sdk

import { checkpoint } from "@agentdash/sdk";

// 2. Call checkpoint() when your agent needs a human
await checkpoint({
  title: "Extend session lifetime to 30 days",
  risk: "critical",          // low | medium | high | critical
  category: "security",      // code | security | architecture | external
  reason: "auth/ is a protected path and requires human review.",
  file: "services/auth/session.ts",
  diff: patch,               // unified diff string
});
// ↑ Agent blocks here. Resumes when approved or throws when rejected.`;
