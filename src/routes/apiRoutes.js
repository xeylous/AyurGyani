import express from "express";
import { handleChat, handlePing, handleHealth, handleGetSession, handleGetLogs, handleGetEvals } from "../controllers/chatController.js";
import { validateChatRequest } from "../middleware/validate.js";

const router = express.Router();

// System Health & Keep-alive routes
router.get("/ping", handlePing);
router.get("/health", handleHealth);

// Session, Trace & Eval inspection routes
router.get("/session/:userId", handleGetSession);
router.get("/logs", handleGetLogs);
router.get("/evals", handleGetEvals);

// Core Agent Chat route
router.post("/chat", validateChatRequest, handleChat);

export default router;
