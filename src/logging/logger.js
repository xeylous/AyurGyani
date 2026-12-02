import fs from "fs";
import path from "path";
import crypto from "crypto";
import { EventEmitter } from "events";

const LOG_DIR = path.resolve(process.cwd(), "logs");
const TRACE_FILE = path.join(LOG_DIR, "agent-traces.jsonl");

export const logEmitter = new EventEmitter();

function ensureLogDir() {
  if (!fs.existsSync(LOG_DIR)) {
    fs.mkdirSync(LOG_DIR, { recursive: true });
  }
}

/**
 * Generate a unique trace ID for each agent request
 */
export function createTraceId() {
  return crypto.randomUUID();
}

/**
 * Emit a structured JSON log entry to stdout/stderr
 */
export function logEvent(level, event, data = {}) {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    event,
    ...data
  };

  const line = JSON.stringify(entry);
  if (level === "error") {
    console.error(line);
  } else if (level === "warn") {
    console.warn(line);
  } else {
    console.log(line);
  }
  logEmitter.emit("log", entry);
  return entry;
}

/**
 * Persist a full agent turn trace to logs/agent-traces.jsonl
 */
export function logAgentTrace(trace) {
  const record = {
    timestamp: new Date().toISOString(),
    ...trace
  };

  try {
    ensureLogDir();
    fs.appendFileSync(TRACE_FILE, JSON.stringify(record) + "\n", "utf-8");
  } catch (err) {
    console.warn("⚠️ Failed to write agent trace:", err.message);
  }

  logEmitter.emit("trace", record);
  return record;
}

/**
 * Read the most recent N traces from logs/agent-traces.jsonl
 */
export function readRecentTraces(limit = 50) {
  try {
    if (!fs.existsSync(TRACE_FILE)) {
      return [];
    }
    const raw = fs.readFileSync(TRACE_FILE, "utf-8").trim();
    if (!raw) return [];

    const lines = raw.split("\n");
    const safeLimit = Math.max(1, Math.min(Number(limit) || 50, 500));
    return lines
      .slice(-safeLimit)
      .reverse()
      .map(line => {
        try {
          return JSON.parse(line);
        } catch {
          return null;
        }
      })
      .filter(Boolean);
  } catch (err) {
    console.warn("⚠️ Failed to read agent traces:", err.message);
    return [];
  }
}

/**
 * Aggregate latency, model, tool, and token metrics from recent traces
 */
export function getTraceMetrics(limit = 200) {
  const traces = readRecentTraces(limit);
  if (traces.length === 0) {
    return {
      sampleSize: 0,
      avgLatencyMs: 0,
      p95LatencyMs: 0,
      maxLatencyMs: 0,
      statusCounts: {},
      modelBreakdown: {},
      toolBreakdown: {},
      tokenTotals: { promptTokens: 0, completionTokens: 0, totalTokens: 0 }
    };
  }

  const latencies = traces.map(t => Number(t.latencyMs) || 0).sort((a, b) => a - b);
  const p95Index = Math.min(latencies.length - 1, Math.floor(latencies.length * 0.95));
  const avgLatencyMs = Math.round(latencies.reduce((s, v) => s + v, 0) / latencies.length);

  const statusCounts = {};
  const modelBreakdown = {};
  const toolBreakdown = {};
  const tokenTotals = { promptTokens: 0, completionTokens: 0, totalTokens: 0 };

  for (const t of traces) {
    const status = t.status || "ok";
    statusCounts[status] = (statusCounts[status] || 0) + 1;

    const model = t.modelUsed || "unknown";
    if (!modelBreakdown[model]) {
      modelBreakdown[model] = { count: 0, totalLatencyMs: 0, avgLatencyMs: 0 };
    }
    modelBreakdown[model].count += 1;
    modelBreakdown[model].totalLatencyMs += Number(t.latencyMs) || 0;

    if (t.tokenUsage) {
      tokenTotals.promptTokens += Number(t.tokenUsage.promptTokens) || 0;
      tokenTotals.completionTokens += Number(t.tokenUsage.completionTokens) || 0;
      tokenTotals.totalTokens += Number(t.tokenUsage.totalTokens) || 0;
    }

    for (const tool of t.toolsExecuted || []) {
      const name = tool.toolName || "unknown";
      if (!toolBreakdown[name]) {
        toolBreakdown[name] = { calls: 0, failures: 0, totalDurationMs: 0, avgDurationMs: 0 };
      }
      toolBreakdown[name].calls += 1;
      if (tool.success === false) toolBreakdown[name].failures += 1;
      toolBreakdown[name].totalDurationMs += Number(tool.durationMs) || 0;
    }
  }

  for (const m of Object.values(modelBreakdown)) {
    m.avgLatencyMs = Math.round(m.totalLatencyMs / m.count);
    delete m.totalLatencyMs;
  }
  for (const tool of Object.values(toolBreakdown)) {
    tool.avgDurationMs = Math.round(tool.totalDurationMs / tool.calls);
    delete tool.totalDurationMs;
  }

  return {
    sampleSize: traces.length,
    avgLatencyMs,
    p95LatencyMs: latencies[p95Index],
    maxLatencyMs: latencies[latencies.length - 1],
    statusCounts,
    modelBreakdown,
    toolBreakdown,
    tokenTotals
  };
}
