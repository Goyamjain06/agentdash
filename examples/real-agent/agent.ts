/*
 * A small real agent. It proposes one edit, waits for a person on /live, then makes the edit or stops.
 *   npm run agent
 * Its "idea" is scripted, so it needs no AI key. See README.md in this folder.
 */
import { AgentDashRejectedError, AgentDashTimeoutError, checkpoint } from "../../sdk/agentdash.ts";
import { apply, prepare, propose, SANDBOX } from "./edit.ts";

try {
  await prepare(SANDBOX);
  const proposal = await propose(SANDBOX);
  console.log(`I want to change ${proposal.file}:\n\n${proposal.diff}`);

  const approval = await checkpoint(
    {
      title: "Change how long people stay signed in",
      risk: "high",
      category: "security",
      reason: "Session length decides how long a stolen cookie keeps working.",
      file: proposal.file,
      diff: proposal.diff,
      timeoutSeconds: Number(process.env.AGENT_TIMEOUT_SECONDS || 300),
    },
    (id) => console.log(`Paused. Waiting for a person at ${new URL("/live", process.env.AGENTDASH_URL)} (${id})`),
  );

  // Only an approval gets this far. checkpoint() throws for everything else.
  await apply(SANDBOX, proposal);
  console.log(`Approved by ${approval.approvedBy}${approval.note ? `: ${approval.note}` : ""}. ${proposal.file} is changed.`);
} catch (e) {
  const why = e instanceof Error ? e.message : String(e);
  if (e instanceof AgentDashRejectedError) console.log(`${why}. I left the file alone.`);
  else if (e instanceof AgentDashTimeoutError) console.log(`${why}. I left the file alone.`);
  else console.error(`Stopped: ${why}. I left the file alone.`);
  // 2 means a person said no. 1 means there was no answer.
  process.exitCode = e instanceof AgentDashRejectedError ? 2 : 1;
}
