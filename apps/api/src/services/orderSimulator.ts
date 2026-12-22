import prisma from "../lib/prisma.js";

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

        const result = await prisma.order.updateMany({
          where: {
            status: transition.from,
            updatedAt: { lte: cutoff },
          },
          data: {
            status: transition.to,
          },
        });

        if (result.count > 0) {
          console.log(
            `Orders moved from ${transition.from} to ${transition.to}: ${result.count}`
          );
        }
      }
    } catch (error) {
      console.error("Order simulator error:", error);
    }
  }, INTERVAL_MS);
}