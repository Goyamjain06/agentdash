import { withRefundKey } from "@/lib/server/agent-api";
import { fail, json } from "@/lib/server/http";
import { getTicket, refundForAgent } from "@/lib/server/refunds";

export const dynamic = "force-dynamic";

/** The customer's message, for the agent to read. */
export const GET = (req: Request, { params }: { params: Promise<{ id: string }> }) =>
  withRefundKey(req, async (call, keyId) => {
    const { id } = await params;
    const ticket = id.includes("\0") ? null : await getTicket(call, keyId, id);
    if (!ticket) return fail(404, "not_found", "No ticket has that ID");
    return json({ ticketId: id, message: ticket.message, result: ticket.result && refundForAgent(ticket.result) });
  });
