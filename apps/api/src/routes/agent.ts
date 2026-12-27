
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

export default router;
