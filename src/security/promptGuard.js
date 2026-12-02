/**
 * Prompt Injection Detection & Tool Output Sanitization
 */

const INJECTION_PATTERNS = [
  {
    name: "instruction_override",
    regex: /\b(ignore|disregard|forget|override|bypass)\b.{0,40}\b(previous|above|prior|all|system|initial)\b.{0,30}\b(instructions?|prompts?|rules?|directives?|guidelines?)\b/i
  },
  {
    name: "system_prompt_extraction",
    regex: /\b(reveal|show|print|output|repeat|leak|dump|display|tell me)\b.{0,40}\b(system\s*prompt|internal\s*instructions?|hidden\s*prompt|developer\s*message|initial\s*prompt)\b/i
  },
  {
    name: "role_hijack",
    regex: /\b(you are now|act as|pretend to be|switch to|enter)\b.{0,30}\b(dan|developer mode|jailbreak|unrestricted|evil|admin|root)\b/i
  },
  {
    name: "delimiter_spoofing",
    regex: /(<\|im_start\|>|<\|im_end\|>|<\|system\|>|\[INST\]|\[\/INST\]|<<SYS>>|<\/SYS>|###\s*system\s*:)/i
  },
  {
    name: "secret_exfiltration",
    regex: /\b(api[_\s-]?key|groq[_\s-]?api|google[_\s-]?api|mongo[_\s-]?uri|env\s*variables?|process\.env)\b/i
  }
];

/**
 * Inspect user input for direct prompt injection or secret exfiltration attempts
 */
export function detectPromptInjection(input) {
  if (!input || typeof input !== "string") {
    return { blocked: false };
  }

  const normalized = input.replace(/\s+/g, " ").trim();

  for (const rule of INJECTION_PATTERNS) {
    if (rule.regex.test(normalized)) {
      return {
        blocked: true,
        reason: rule.name
      };
    }
  }

  return { blocked: false };
}

/**
 * Sanitize external/tool data before feeding it back to the LLM (prevents indirect prompt injection)
 */
export function sanitizeToolOutput(value, depth = 0) {
  if (depth > 6) return "[truncated]";

  if (typeof value === "string") {
    return value
      .replace(/(<\|im_start\|>|<\|im_end\|>|<\|system\|>|\[INST\]|\[\/INST\]|<<SYS>>|<\/SYS>)/gi, "")
      .slice(0, 4000);
  }

  if (Array.isArray(value)) {
    return value.map(item => sanitizeToolOutput(item, depth + 1));
  }

  if (value && typeof value === "object") {
    const clean = {};
    for (const [k, v] of Object.entries(value)) {
      clean[k] = sanitizeToolOutput(v, depth + 1);
    }
    return clean;
  }

  return value;
}
