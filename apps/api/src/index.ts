
import "dotenv/config";
import express from "express";
import cors from "cors";
import prisma from "./lib/prisma.js";
import restaurantRoutes from "./routes/restaurants.js";
import evalRoutes from "./routes/eval.js";
import { authenticate } from "./middleware/auth.js";
import profileRoutes from "./routes/profile.js";
import cartRoutes from "./routes/cart.js";
import orderRoutes from "./routes/orders.js";
import { startOrderSimulator } from "./services/orderSimulator.js";
import agentRoutes from "./routes/agent.js";

const app = express();
const PORT = process.env.PORT || 4000;


app.use(cors());
app.use(express.json());
app.use("/api/cart", cartRoutes);
app.use("/api/profile", profileRoutes);
app.use("/api/restaurants", restaurantRoutes);
app.use("/api/eval", evalRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/agent", agentRoutes);

app.get("/api/profile", authenticate, (req, res) => {
  return res.json({
    message: "Authentication successful!",
    profile: req.user,
  });
});


app.get("/", (req, res) => {
  res.json({
    message: "Twiggy Genie API is running!"
  });
});

app.get("/health", async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;

    res.json({
      status: "healthy",
      database: "connected"
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      status: "unhealthy",
      database: "disconnected"
    });
  }
});

startOrderSimulator();

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
