import express from "express";
import { handleChat, handlePing, handleHealth, handleGetSession, handleGetLogs, handleStreamLogs, handleGetEvals, handleRunEvals, handleDashboard } from "../controllers/chatController.js";
import { validateChatRequest } from "../middleware/validate.js";

const router = express.Router();

// System Health & Keep-alive routes
router.get("/ping", handlePing);
router.get("/health", handleHealth);

// Session, Trace, Eval & Live Dashboard routes
router.get("/session/:userId", handleGetSession);
router.get("/logs", handleGetLogs);
router.get("/logs/stream", handleStreamLogs);
router.get("/evals", handleGetEvals);
router.post("/evals/run", handleRunEvals);
router.get("/dashboard", handleDashboard);

// Core Agent Chat route
router.post("/chat", validateChatRequest, handleChat);

export default router;
