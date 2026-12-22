
import { Router } from "express";
import { z } from "zod";
import prisma from "../lib/prisma.js";
import { authenticate } from "../middleware/auth.js";

const router = Router();

const profileSchema = z.object({
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]).optional(),
  allergens: z.array(z.string().trim().min(1)).optional(),
  city: z.string().trim().min(1).optional(),
  address: z.string().trim().min(1).optional(),
  budget: z.number().int().positive().optional(),
}).refine(
  (data) => Object.keys(data).length > 0,
  { message: "At least one profile field is required" }
);

router.patch("/", authenticate, async (req, res) => {
  try {
    const validation = profileSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        error: "Invalid profile update",
        details: validation.error.flatten(),
      });
    }

    const updatedUser = await prisma.user.update({
      where: { id: req.user!.id },
      data: validation.data,
      select: {
        id: true,
        diet: true,
        allergens: true,
        city: true,
        address: true,
        budget: true,
      },
    });

    return res.json({
      message: "Profile updated successfully",
      profile: updatedUser,
    });
  } catch (error) {
    console.error("Profile update failed:", error);

    return res.status(500).json({
      error: "Failed to update profile",
    });
  }
});

export default router;
