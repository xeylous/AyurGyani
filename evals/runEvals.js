import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { executeTool } from "../src/tools/index.js";
import { processAgentMessage } from "../src/core/agent.js";
import { sessionStore } from "../src/memory/sessionStore.js";
import { logEvent } from "../src/logging/logger.js";
import { evaluateToolCase, evaluateAgentCase } from "./evaluators.js";

const DATASET_PATH = path.resolve(process.cwd(), "evals", "dataset.json");
const RESULTS_DIR = path.resolve(process.cwd(), "evals", "results");
const LATEST_REPORT_PATH = path.join(RESULTS_DIR, "latest.json");

export async function runEvalSuite({ isLiveMode = false } = {}) {
  const dataset = JSON.parse(fs.readFileSync(DATASET_PATH, "utf-8"));
  const results = [];
  const evalRunId = `eval_${Date.now()}`;

  console.log(`\n🧪 Running AyurGyani Evals (${isLiveMode ? "LIVE LLM + TOOLS" : "OFFLINE DETERMINISTIC"})...\n`);

  // 1. Run deterministic tool-level evals
  for (const tc of dataset.toolCases || []) {
    const start = Date.now();
    let output;
    try {
      output = await executeTool(tc.toolName, tc.args);
    } catch (err) {
      output = { success: false, error: err.message };
    }
    const latencyMs = Date.now() - start;
    results.push(evaluateToolCase(tc, output, latencyMs));
  }

  // 2. Run agent-level evals
  for (const tc of dataset.agentCases || []) {
    if (!isLiveMode && !tc.offlineSupported) {
      continue;
    }

    const evalUserId = `${evalRunId}_${tc.id}`;
    const start = Date.now();
    let output;
    try {
      output = await processAgentMessage(evalUserId, tc.userMessage, { skipTraceLog: true });
    } catch (err) {
      output = { reply: "", toolsExecuted: [], modelUsed: "Error", error: err.message };
    } finally {
      await sessionStore.deleteSession(evalUserId);
    }
    const latencyMs = Date.now() - start;
    results.push(evaluateAgentCase(tc, output, latencyMs));
  }

  // 3. Summarize & persist report
  const total = results.length;
  const passed = results.filter(r => r.passed).length;
  const passRate = total ? Number(((passed / total) * 100).toFixed(1)) : 0;
  const avgLatencyMs = total
    ? Math.round(results.reduce((sum, r) => sum + (r.latencyMs || 0), 0) / total)
    : 0;

  for (const r of results) {
    const icon = r.passed ? "✅" : "❌";
    console.log(`${icon} [${r.type.toUpperCase()}] ${r.id} (${r.category}) — score: ${r.score} | ${r.latencyMs}ms`);
    if (!r.passed) {
      for (const c of r.checks.filter(x => !x.passed)) {
        console.log(`   ↳ FAIL ${c.name}: ${c.detail}`);
      }
    }
  }

  const report = {
    evalRunId,
    timestamp: new Date().toISOString(),
    mode: isLiveMode ? "live" : "offline",
    summary: {
      total,
      passed,
      failed: total - passed,
      passRatePercent: passRate,
      avgLatencyMs
    },
    results
  };

  if (!fs.existsSync(RESULTS_DIR)) {
    fs.mkdirSync(RESULTS_DIR, { recursive: true });
  }
  fs.writeFileSync(LATEST_REPORT_PATH, JSON.stringify(report, null, 2), "utf-8");

  logEvent("info", "eval_run_completed", report.summary);

  console.log(`\n📊 Summary: ${passed}/${total} passed (${passRate}%) | Avg Latency: ${avgLatencyMs}ms`);
  console.log(`📄 Report saved to: ${LATEST_REPORT_PATH}\n`);

  return report;
}

const isCliEntry = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCliEntry) {
  const isLiveMode = process.argv.includes("--live");
  runEvalSuite({ isLiveMode })
    .then(report => {
      process.exit(report.summary.passed === report.summary.total ? 0 : 1);
    })
    .catch(err => {
      console.error("❌ Eval runner crashed:", err);
      process.exit(1);
    });
}
