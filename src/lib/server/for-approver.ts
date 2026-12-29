import type { LiveApproval } from "../live";
import { publicId, statusOf, type ApprovalRow } from "./approvals";

export const forApprover = (r: ApprovalRow): LiveApproval => ({
  id: publicId(r.id), agent: r.agent, keyName: r.key_name, title: r.title, risk: r.risk, category: r.category, reason: r.reason,
  file: r.file, diff: r.diff, status: statusOf(r), createdAt: r.created_at, secondsLeft: r.seconds_left,
  decision: r.decision, decidedBy: r.decided_by, decidedAt: r.decided_at, note: r.note,
});
