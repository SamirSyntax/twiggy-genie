
import { Router } from "express";
import { z } from "zod";
import { authenticate } from "../middleware/auth.js";
import { handleAgentMessage } from "../services/agent.js";

const router = Router();

const chatSchema = z.object({
  message: z.string().trim().min(1).max(4000),
});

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

    return res.status(500).json({
      error: "The Genie agent encountered an error. Please try again.",
    });
  }
});

export default router;
