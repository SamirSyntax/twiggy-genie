
import { Router } from "express";
import { z } from "zod";
import { authenticate } from "../middleware/auth.js";
import { handleAgentMessage } from "../services/agent.js";

const router = Router();

const chatSchema = z.object({
  message: z.string().trim().min(1).max(4000),
});

function isRateLimitError(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }

  const err = error as {
    status?: number;
    statusCode?: number;
    code?: string | number;
    message?: string;
    error?: {
      code?: string | number;
      status?: string;
      message?: string;
    };
  };

  const message = [
    err.message,
    err.error?.message,
    err.error?.status,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  return (
    err.status === 429 ||
    err.statusCode === 429 ||
    err.code === 429 ||
    err.code === "429" ||
    err.error?.code === 429 ||
    err.error?.code === "429" ||
    message.includes("rate limit") ||
    message.includes("rate_limit_exceeded") ||
    message.includes("too many requests") ||
    message.includes("resource_exhausted")
  );
}

// Existing non-streaming chat endpoint.
router.post("/chat", authenticate, async (req, res) => {
  try {
    const parsed = chatSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        error: "Invalid message",
        details: parsed.error.flatten(),
      });
    }

    if (!req.user) {
      return res.status(401).json({
        error: "Authentication required",
      });
    }

    const authHeader = req.headers.authorization!;
    const token = authHeader.slice("Bearer ".length);

    const result = await handleAgentMessage(
      req.user.id,
      token,
      parsed.data.message
    );

    return res.json(result);
  } catch (error) {
    console.error("Agent chat error:", error);

    if (isRateLimitError(error)) {
      return res.status(429).json({
        error:
          "The Genie agent has temporarily reached its AI usage limit. Please try again later.",
        code: "GEMINI_RATE_LIMITED",
      });
    }

    return res.status(500).json({
      error: "The Genie agent encountered an error. Please try again.",
    });
  }
});

// New streaming endpoint for live tool activity.
router.post("/chat/stream", authenticate, async (req, res) => {
  const parsed = chatSchema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({
      error: "Invalid message",
      details: parsed.error.flatten(),
    });
  }

  if (!req.user) {
    return res.status(401).json({
      error: "Authentication required",
    });
  }

  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith("Bearer ")) {
    return res.status(401).json({
      error: "Authentication required",
    });
  }

  const token = authHeader.slice("Bearer ".length);

  res.status(200);
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();

  const sendEvent = (event: string, data: unknown) => {
    if (!res.destroyed && !res.writableEnded) {
      res.write(`event: ${event}\n`);
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    }
  };

  try {
    const result = await handleAgentMessage(
      req.user.id,
      token,
      parsed.data.message,
      (event) => sendEvent(event.type, event)
    );

    sendEvent("done", result);
    res.end();
  } catch (error) {
    console.error("Agent streaming error:", error);

    if (isRateLimitError(error)) {
      sendEvent("error", {
        error:
          "The Genie agent has temporarily reached its AI usage limit. Please try again later.",
        code: "GEMINI_RATE_LIMITED",
      });
    } else {
      sendEvent("error", {
        error: "The Genie agent encountered an error. Please try again.",
      });
    }

    res.end();
  }
});

export default router;
