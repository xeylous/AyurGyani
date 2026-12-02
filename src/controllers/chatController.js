import fs from "fs";
import path from "path";
import { processAgentMessage } from "../core/agent.js";
import { sessionStore } from "../memory/sessionStore.js";
import { readRecentTraces, getTraceMetrics, logEmitter } from "../logging/logger.js";
import { DASHBOARD_HTML } from "../logging/dashboardHtml.js";
import { runEvalSuite } from "../../evals/runEvals.js";

/**
 * Handle POST /chat requests
 */
export async function handleChat(req, res, next) {
  try {
    const userMessage = req.body.message || "";
    const userId = req.body.userId || "guest_" + Date.now();

    const result = await processAgentMessage(userId, userMessage);

    res.json({
      reply: result.reply,
      step: result.step,
      toolsExecuted: result.toolsExecuted,
      modelUsed: result.modelUsed,
      traceId: result.traceId,
      latencyMs: result.latencyMs,
      tokenUsage: result.tokenUsage,
      userId
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Handle GET /ping endpoint
 */
export function handlePing(req, res) {
  console.log(`🔄 Ping received at: ${new Date().toISOString()}`);
  res.status(200).send("💚 AyurSathi Enterprise Groq Agent Engine is active");
}

/**
 * Handle GET /health endpoint
 */
export function handleHealth(req, res) {
  const stats = sessionStore.getStats();
  res.status(200).json({
    status: "healthy",
    engine: "AyurGyani Groq Enterprise Agent Engine v2.5",
    uptime: process.uptime(),
    activeSessions: stats.activeSessionsCount,
    timestamp: new Date().toISOString()
  });
}

/**
 * Handle GET /session/:userId endpoint (for inspecting session history & tools)
 */
export function handleGetSession(req, res) {
  const { userId } = req.params;
  const session = sessionStore.getSession(userId);
  res.json({
    success: true,
    session
  });
}

/**
 * Handle GET /logs endpoint (for inspecting recent structured agent traces)
 */
export function handleGetLogs(req, res) {
  const limit = Number(req.query.limit) || 50;
  const traces = readRecentTraces(limit);
  res.json({
    success: true,
    count: traces.length,
    traces
  });
}

/**
 * Handle GET /evals endpoint (returns latest eval report + live API/tool latency metrics + recent logs)
 */
export function handleGetEvals(req, res) {
  const reportPath = path.resolve(process.cwd(), "evals", "results", "latest.json");
  let latestEvalReport = null;

  if (fs.existsSync(reportPath)) {
    try {
      latestEvalReport = JSON.parse(fs.readFileSync(reportPath, "utf-8"));
    } catch {
      latestEvalReport = { error: "Failed to parse latest eval report." };
    }
  }

  const limit = Number(req.query.limit) || 200;
  const logLimit = Number(req.query.logLimit) || 50;
  const liveApiMetrics = getTraceMetrics(limit);
  const recentLogs = readRecentTraces(logLimit);

  res.json({
    success: true,
    latestEvalReport,
    liveApiMetrics,
    recentLogsCount: recentLogs.length,
    recentLogs
  });
}

/**
 * Handle POST /evals/run endpoint (triggers offline or live eval suite on demand)
 */
export async function handleRunEvals(req, res, next) {
  try {
    const mode = req.body?.mode === "live" ? "live" : "offline";
    const report = await runEvalSuite({ isLiveMode: mode === "live" });
    res.json({
      success: true,
      report
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Handle GET /logs/stream endpoint (Server-Sent Events stream for live logs & traces)
 */
export function handleStreamLogs(req, res) {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  const onTrace = trace => {
    res.write(`event: trace\ndata: ${JSON.stringify(trace)}\n\n`);
  };
  const onLog = entry => {
    res.write(`event: log\ndata: ${JSON.stringify(entry)}\n\n`);
  };

  logEmitter.on("trace", onTrace);
  logEmitter.on("log", onLog);

  const heartbeat = setInterval(() => {
    res.write(": heartbeat\n\n");
  }, 15000);

  req.on("close", () => {
    clearInterval(heartbeat);
    logEmitter.off("trace", onTrace);
    logEmitter.off("log", onLog);
  });
}

/**
 * Handle GET /dashboard endpoint (interactive HTML UI for evals & live logs)
 */
export function handleDashboard(req, res) {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.send(DASHBOARD_HTML);
}
