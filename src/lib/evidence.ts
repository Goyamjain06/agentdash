import type { Agent, AgentType, Evidence, Opinion } from "./types";

/** Puts names to the opinions: the reviewer and lead who work with the same person, or any other if that crew has none. */
export function withAuthors(evidence: Evidence | undefined, raisedBy: string, agents: Agent[]): Evidence | undefined {
  if (!evidence) return undefined;
  const crew = agents.find((a) => a.id === raisedBy)?.humanId;
  const author = (type: AgentType, o?: Opinion): Opinion | undefined => {
    if (!o || o.agentId) return o;
    const able = agents.filter((a) => a.type === type && a.id !== raisedBy);
    const agent = able.find((a) => a.humanId === crew) ?? able[0];
    // An opinion nobody gave is worse than none.
    return agent && { ...o, agentId: agent.id };
  };
  return { ...evidence, review: author("reviewer", evidence.review), lead: author("lead", evidence.lead) };
}

export const disagree = (e: Evidence) => !!e.review && !!e.lead && e.review.approve !== e.lead.approve;
