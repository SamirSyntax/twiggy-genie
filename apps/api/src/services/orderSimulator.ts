import prisma from "../lib/prisma.js";
import { publishOrderStatus } from "./orderEvents.js";

const INTERVAL_MS = 30_000;

const transitions = [
  { from: "PLACED", to: "ACCEPTED" },
  { from: "ACCEPTED", to: "PREPARING" },
  { from: "PREPARING", to: "OUT_FOR_DELIVERY" },
  { from: "OUT_FOR_DELIVERY", to: "DELIVERED" },
] as const;

export function startOrderSimulator() {
  console.log("Order simulator started");

  setInterval(async () => {
    try {
      for (const transition of transitions) {
        const cutoff = new Date(Date.now() - INTERVAL_MS);

        const eligibleOrders = await prisma.order.findMany({
          where: {
            status: transition.from,
            updatedAt: { lte: cutoff },
          },
          select: {
            id: true,
          },
        });

        for (const order of eligibleOrders) {
          const result = await prisma.order.updateMany({
            where: {
              id: order.id,
              status: transition.from,
              updatedAt: { lte: cutoff },
            },
            data: {
              status: transition.to,
            },
          });

          if (result.count === 1) {
            const updatedAt = new Date();

            console.log(
              `Order ${order.id}: ${transition.from} → ${transition.to}`
            );

            publishOrderStatus({
              orderId: order.id,
              status: transition.to,
              updatedAt: updatedAt.toISOString(),
            });
          }
        }
      }
    } catch (error) {
      console.error("Order simulator error:", error);
    }
  }, INTERVAL_MS);
}