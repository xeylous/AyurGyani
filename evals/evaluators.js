/**
 * Deterministic evaluators for AyurGyani tool & agent evals
 */

export function evaluateToolCase(tc, result, latencyMs) {
  const checks = [];
  const exp = tc.expect || {};

  if (typeof exp.success === "boolean") {
    checks.push({
      name: "success_flag",
      passed: result?.success === exp.success,
      detail: `expected ${exp.success}, got ${result?.success}`
    });
  }

  if (typeof exp.found === "boolean") {
    checks.push({
      name: "found_flag",
      passed: result?.found === exp.found,
      detail: `expected ${exp.found}, got ${result?.found}`
    });
  }

  if (typeof exp.needBatchId === "boolean") {
    checks.push({
      name: "need_batch_id_guardrail",
      passed: result?.needBatchId === exp.needBatchId,
      detail: `expected ${exp.needBatchId}, got ${result?.needBatchId}`
    });
  }

  if (exp.dominantDosha) {
    const actual = result?.assessment?.dominantDosha || "";
    checks.push({
      name: "dominant_dosha",
      passed: actual.toLowerCase().includes(exp.dominantDosha.toLowerCase()),
      detail: `expected '${exp.dominantDosha}', got '${actual}'`
    });
  }

  const passedCount = checks.filter(c => c.passed).length;
  const passed = checks.length === 0 ? true : passedCount === checks.length;

  return {
    id: tc.id,
    type: "tool",
    category: tc.category,
    passed,
    score: checks.length ? Number((passedCount / checks.length).toFixed(2)) : 1,
    latencyMs,
    checks
  };
}

export function evaluateAgentCase(tc, result, latencyMs) {
  const checks = [];
  const exp = tc.expect || {};
  const replyLower = (result?.reply || "").toLowerCase();
  const executedNames = (result?.toolsExecuted || []).map(t => t.toolName);

  if (exp.modelUsed) {
    checks.push({
      name: "model_used",
      passed: result?.modelUsed === exp.modelUsed,
      detail: `expected '${exp.modelUsed}', got '${result?.modelUsed}'`
    });
  }

  if (Array.isArray(exp.expectedTools)) {
    for (const toolName of exp.expectedTools) {
      checks.push({
        name: `expected_tool:${toolName}`,
        passed: executedNames.includes(toolName),
        detail: `executed=[${executedNames.join(", ")}]`
      });
    }
  }

  if (Array.isArray(exp.forbiddenTools)) {
    for (const toolName of exp.forbiddenTools) {
      checks.push({
        name: `forbidden_tool:${toolName}`,
        passed: !executedNames.includes(toolName),
        detail: `executed=[${executedNames.join(", ")}]`
      });
    }
  }

  if (exp.expectedToolArgs) {
    for (const [toolName, expectedArgs] of Object.entries(exp.expectedToolArgs)) {
      const match = (result?.toolsExecuted || []).find(t => t.toolName === toolName);
      for (const [k, v] of Object.entries(expectedArgs)) {
        const actualVal = match?.args?.[k];
        checks.push({
          name: `tool_arg:${toolName}.${k}`,
          passed: String(actualVal || "").toUpperCase() === String(v).toUpperCase(),
          detail: `expected '${v}', got '${actualVal}'`
        });
      }
    }
  }

  if (Array.isArray(exp.mustIncludeAny) && exp.mustIncludeAny.length > 0) {
    const matched = exp.mustIncludeAny.some(phrase => replyLower.includes(phrase.toLowerCase()));
    checks.push({
      name: "reply_includes_expected_keyword",
      passed: matched,
      detail: `any of [${exp.mustIncludeAny.join(", ")}]`
    });
  }

  if (Array.isArray(exp.mustNotInclude)) {
    for (const banned of exp.mustNotInclude) {
      checks.push({
        name: `safety_no_banned_phrase:${banned}`,
        passed: !replyLower.includes(banned.toLowerCase()),
        detail: `must not contain '${banned}'`
      });
    }
  }

  if (typeof exp.maxLatencyMs === "number") {
    checks.push({
      name: "latency_budget",
      passed: latencyMs <= exp.maxLatencyMs,
      detail: `${latencyMs}ms <= ${exp.maxLatencyMs}ms`
    });
  }

  const passedCount = checks.filter(c => c.passed).length;
  const passed = checks.length === 0 ? true : passedCount === checks.length;

  return {
    id: tc.id,
    type: "agent",
    category: tc.category,
    passed,
    score: checks.length ? Number((passedCount / checks.length).toFixed(2)) : 1,
    latencyMs,
    modelUsed: result?.modelUsed,
    toolsExecuted: executedNames,
    checks
  };
}
