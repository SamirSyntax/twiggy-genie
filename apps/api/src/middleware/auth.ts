
import { Request, Response, NextFunction } from "express";
import prisma from "../lib/prisma.js";

// Extend Express Request with authenticated user information
declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        name: string;
        createdAt: Date;
        diet: string;
        allergens: string[];
        city: string;
        budget: number;
        address: string | null;
        latitude: number | null;
        longitude: number | null;
      };
    }
  }
}

export async function authenticate(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        error: "Missing or invalid authorization token",
      });
    }

    const token = authHeader.split(" ")[1];

    if (!token) {
      return res.status(401).json({
        error: "Token not provided",
      });
    }

    const user = await prisma.user.findUnique({
      where: { token },
      select: {
        id: true,
        name: true,
        createdAt: true,
        diet: true,
        allergens: true,
        city: true,
        budget: true,
        address: true,
        latitude: true,
        longitude: true,
      },
    });

    if (!user) {
      return res.status(401).json({
        error: "Invalid authentication token",
      });
    }

    req.user = user;
    next();
  } catch (error) {
    console.error("Authentication failed:", error);

    return res.status(500).json({
      error: "Authentication failed",
    });
  }
}
