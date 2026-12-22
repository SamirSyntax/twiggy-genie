
import { Router } from "express";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import prisma from "../lib/prisma.js";

const router = Router();

const tokenSchema = z.object({
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]),
  allergens: z.array(z.string()).default([]),
  city: z.string().trim().min(1),
  budget: z.number().int().positive().default(500),
  address: z.string().trim().optional(),
});

router.post("/token", async (req, res) => {
  try {
    const validation = tokenSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        error: "Invalid user profile",
        details: validation.error.flatten(),
      });
    }

    const profile = validation.data;
    const token = randomBytes(32).toString("hex");

    await prisma.user.create({
      data: {
        token,
        diet: profile.diet,
        allergens: profile.allergens,
        city: profile.city,
        budget: profile.budget,
        address: profile.address,
      },
    });

    return res.status(201).json({ token });
  } catch (error) {
    console.error("Token creation failed:", error);
    return res.status(500).json({
      error: "Failed to create user token",
    });
  }
});

export default router;
