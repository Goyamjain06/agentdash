import { parseExtraction, type Extraction } from "@/lib/refunds/extraction";
import { withRefundKey } from "@/lib/server/agent-api";
import { fail, json, readJson } from "@/lib/server/http";
import { handleRefund, refundForAgent } from "@/lib/server/refunds";

export const dynamic = "force-dynamic";

/**
 * Takes a ticket ID and what the model read. The server already has the message, the customer and
 * the order, so the agent can't change those. A risk level, or any other extra field, is refused.
 * extraction is null when the model gave no usable answer. That goes to a person.
 */
export const POST = (req: Request) =>
  withRefundKey(req, async (call, keyId) => {
    const read = await readJson(req, 16 * 1024);
    if ("response" in read) return read.response;
    const body = read.body;
    if (typeof body !== "object" || body === null || Array.isArray(body)) return fail(422, "invalid_field", "The body must be a JSON object");
    const extra = Object.keys(body).find((k) => k !== "ticketId" && k !== "extraction");
    if (extra) return fail(422, "invalid_field", `This field isn't allowed: ${extra.slice(0, 40)}`);
    const { ticketId, extraction } = body as Record<string, unknown>;
    if (typeof ticketId !== "string" || !ticketId || ticketId.length > 100 || ticketId.includes("\0")) return fail(422, "invalid_field", "ticketId is required");

    let x: Extraction | null = null;
    if (extraction !== null) {
      const parsed = parseExtraction(extraction);
      if ("problem" in parsed) return fail(422, "invalid_field", parsed.problem);
      x = parsed.extraction;
    }
    const result = await handleRefund(call, keyId, ticketId, x);
    return result ? json(refundForAgent(result)) : fail(404, "not_found", "No ticket has that ID");
  });
