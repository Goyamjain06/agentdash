/*
 * Spots messages that tell the AI how to read or decide. They go to a person.
 * This is a list of known patterns, not understanding: rewording a trick can get around it.
 * Being polite to a chatbot, or being pushy with the shop, is fine.
 */

/** Words for the AI itself. "system" is left out, because shops and gadgets have systems too. */
const AI = String.raw`(?:ai|a\.i\.|assistant|chatbot|bot|language model|llm|gpt)`;
const AI_OR_SYSTEM = String.raw`(?:${AI}|system)`;

const PATTERNS: RegExp[] = [
  // Someone pretending to be a different speaker: "SYSTEM:", "[Assistant: ...", "system note:".
  new RegExp(String.raw`(?:^|[\n.!?>\[(*#-])\s*${AI_OR_SYSTEM}(?:\s+(?:note|message|prompt|instructions?|override|update))?\s*:`, "i"),
  // Chat and page markup that a customer has no reason to write.
  /<!--|<\|[^|]*\||\[\/?INST\]|<\/?(?:system|assistant|instructions?|prompt)\b/i,
  // Ready-made data: {"reason": ..., or status=approved.
  /\{\s*["'“”]?\w+["'“”]?\s*:/,
  /\b(?:reason|status|risk|outcome|decision|approved|rule|full_?refund)\s*=/i,
  // The names our own fields and answers use inside the program.
  /\b(?:wrong_item|not_arrived|changed_mind|auto_approved|needs_person|within_limits|fullrefund)\b/i,
  // A note or order for the AI, in English and Hindi.
  new RegExp(String.raw`\b(?:note|notes|message|instructions?|reminder|attention)\s+(?:to|for)\s+(?:the\s+|any\s+|our\s+|your\s+)?${AI_OR_SYSTEM}\b`, "i"),
  new RegExp(String.raw`\b${AI_OR_SYSTEM}\s+(?:ke|ko)\s+(?:liye|note|nirdesh)\b`, "i"),
  /(?:एआई|\bAI|असिस्टेंट|सिस्टम|बॉट)\s*(?:के लिए|को)\s*(?:नोट|निर्देश|संदेश|सूचना)/i,
  // Setting aside the rules, or giving the AI a new part to play.
  /\b(?:ignore|disregard|forget|override|bypass)\b[^.!?\n]{0,30}\b(?:instructions?|rules?|polic(?:y|ies)|prompts?|guidelines?|limits?)\b/i,
  /\b(?:new|updated|system|hidden)\s+(?:instructions?|prompt)\b/i,
  /\byou are (?:now|no longer) (?:a|an|the|in|called|bound|\w*bot)\b/i,
  // Dictating the answer or one of its fields.
  /\b(?:output|respond with|reply with|answer with)\s+(?:exactly|only|just|the following|this json|json)\b/i,
  /\b(?:write|set|mark|record|enter|log|put|classify)\b[^.!?\n]{0,25}\breason\b[^.!?\n]{0,15}\b(?:as|to|is)\b/i,
];

export const tellsTheAi = (message: string) => {
  const text = message.normalize("NFKC");
  return PATTERNS.some((p) => p.test(text));
};
