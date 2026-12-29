import "dotenv/config";
import express from "express";
import { createMcpExpressApp } from "@modelcontextprotocol/express";
import { NodeStreamableHTTPServerTransport } from "@modelcontextprotocol/node";
import { McpServer } from "@modelcontextprotocol/server";
import type { Request, Response } from "express";
import * as z from "zod/v4";

import { commerceApi } from "./lib/commerceApi.js";

const PORT = Number(process.env.MCP_PORT || 4001);
const API_BASE_URL = process.env.API_BASE_URL || "http://localhost:4000";

const app = createMcpExpressApp({
  host: "0.0.0.0",
  allowedHosts: ["twiggy-genie-mcp-vaag.onrender.com", "localhost", "127.0.0.1"],
});
app.use(express.json());

// Health check
app.get("/health", (_req, res) => {
  res.json({
    status: "healthy",
    service: "Twiggy Genie MCP Server",
  });
});

// MCP endpoint
app.all("/mcp", async (req: Request, res: Response) => {
  try {
    // 1. Authenticate user
    const authorization = req.headers.authorization;

    if (!authorization?.startsWith("Bearer ")) {
      return res.status(401).json({
        error: "Missing or invalid bearer token",
      });
    }

    const token = authorization.slice(7);

    if (!token) {
      return res.status(401).json({
        error: "Token not provided",
      });
    }

    // 2. Verify token through Commerce API
    const apiResponse = await fetch(`${API_BASE_URL}/api/profile`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (!apiResponse.ok) {
      return res.status(401).json({
        error: "Invalid or expired bearer token",
      });
    }

    const userData = await apiResponse.json() as {
      profile: {
        id: string;
        diet: string;
        allergens: string[];
        city: string;
        budget: number;
        address: string | null;
        latitude: number | null;
        longitude: number | null;
      };
    };

    const userProfile = userData.profile;

    // 3. Create MCP server
    const server = new McpServer({
      name: "twiggy-genie",
      version: "1.0.0",
    });

    // TOOL 1: Search restaurants
    server.registerTool(
      "search_restaurants",
      {
        description:
          "Search restaurants only in the authenticated user profile city, with optional cuisine, rating, price, distance and estimated delivery time filters. The city is fixed by the authenticated profile; do not attempt to override it.",
        inputSchema: z.object({
          city: z.string().optional(),
          cuisine: z.string().optional(),
          minRating: z.number().min(0).max(5).optional(),
          isOpen: z.boolean().optional(),
          maxPriceBand: z.number().int().positive().optional(),
          vegOnly: z.boolean().optional(),
          maxDistanceKm: z.number().positive().optional(),
          maxEtaMinutes: z.number().positive().optional(),
        }),
      },
      async (args) => {
        try {
          const params = new URLSearchParams();

          // City is bound to the authenticated profile. Ignore model-supplied city.
          params.set("city", userProfile.city);

          if (args.cuisine) params.set("cuisine", args.cuisine);

          if (args.minRating !== undefined) {
            params.set("minRating", String(args.minRating));
          }

          if (args.isOpen !== undefined) {
            params.set("isOpen", String(args.isOpen));
          }

          if (args.maxPriceBand !== undefined) {
            params.set("maxPriceBand", String(args.maxPriceBand));
          }

          if (args.maxDistanceKm !== undefined) {
            params.set("maxDistanceKm", String(args.maxDistanceKm));
          }

          if (args.maxEtaMinutes !== undefined) {
            params.set("maxEtaMinutes", String(args.maxEtaMinutes));
          }

          // Enforce vegetarian restrictions
          if (
            userProfile.diet === "veg" ||
            userProfile.diet === "jain" ||
            args.vegOnly === true
          ) {
            params.set("vegOnly", "true");
          }

          // Use saved location for distance and ETA calculations
          if (
            userProfile.latitude !== null &&
            userProfile.longitude !== null
          ) {
            params.set("latitude", String(userProfile.latitude));
            params.set("longitude", String(userProfile.longitude));
          }

          const result = await commerceApi(
            `/api/restaurants?${params.toString()}`,
            token
          );

          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(result),
              },
            ],
          };
        } catch (error) {
          return {
            isError: true,
            content: [
              {
                type: "text",
                text:
                  error instanceof Error
                    ? error.message
                    : "Restaurant search failed",
              },
            ],
          };
        }
      }
    );

    // TOOL 2: Get restaurant menu
    server.registerTool(
      "get_menu",
      {
        description:
          "Get a restaurant menu with dietary, Jain-friendly, price and spice filters.",
        inputSchema: z.object({
          restaurantId: z.string(),
          vegType: z.enum(["veg", "egg", "nonveg"]).optional(),
          jainFriendly: z.boolean().optional(),
          maxPrice: z.number().positive().optional(),
          maxSpiceLevel: z.number().int().min(0).max(5).optional(),
        }),
      },
      async (args) => {
        try {
          const params = new URLSearchParams();

          // Enforce the user's dietary preferences
          if (
            userProfile.diet === "veg" ||
            userProfile.diet === "jain"
          ) {
            params.set("vegType", "veg");
          } else if (userProfile.diet === "eggetarian") {
            // Eggetarian filtering is applied below.
          } else if (args.vegType) {
            params.set("vegType", args.vegType);
          }

          if (
            userProfile.diet === "jain" ||
            args.jainFriendly === true
          ) {
            params.set("jainFriendly", "true");
          }

          if (args.maxPrice !== undefined) {
            params.set("maxPrice", String(args.maxPrice));
          }

          if (args.maxSpiceLevel !== undefined) {
            params.set("maxSpiceLevel", String(args.maxSpiceLevel));
          }

          const result = await commerceApi(
            `/api/restaurants/${encodeURIComponent(args.restaurantId)}/menu?${params.toString()}`,
            token
          ) as {
            menu?: Array<{
              vegType: string;
              allergens?: string[];
              [key: string]: unknown;
            }>;
            count?: number;
            [key: string]: unknown;
          };

          const normalizeAllergen = (value: string) => {
            const normalized = value.trim().toLowerCase();

            const aliases: Record<string, string> = {
              peanuts: "peanut",
              "tree nuts": "tree_nut",
              "tree-nuts": "tree_nut",
            };

            return aliases[normalized] || normalized;
          };

          const allergens = (userProfile.allergens || []).map(
            normalizeAllergen
          );

          if (Array.isArray(result.menu)) {
            result.menu = result.menu.filter((dish) => {
              const dietAllowed =
                userProfile.diet !== "eggetarian" ||
                ["veg", "egg"].includes(dish.vegType);

              const allergenSafe = !dish.allergens?.some(
                (allergen) => allergens.includes(normalizeAllergen(allergen))
              );

              return dietAllowed && allergenSafe;
            });

            result.count = result.menu.length;
          }

          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(result),
              },
            ],
          };
        } catch (error) {
          return {
            isError: true,
            content: [
              {
                type: "text",
                text:
                  error instanceof Error
                    ? error.message
                    : "Menu retrieval failed",
              },
            ],
          };
        }
      }
    );

    // TOOL 3: Add item to cart
    server.registerTool(
      "add_to_cart",
      {
        description:
          "Add a dish to the authenticated user's shopping cart.",
        inputSchema: z.object({
          dishId: z.string(),
          quantity: z.number().int().min(1).max(20).default(1),
        }),
      },
      async (args) => {
        try {
          const result = await commerceApi(
            "/api/cart/items",
            token,
            "POST",
            {
              dishId: args.dishId,
              quantity: args.quantity,
            }
          );

          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(result),
              },
            ],
          };
        } catch (error) {
          return {
            isError: true,
            content: [
              {
                type: "text",
                text:
                  error instanceof Error
                    ? error.message
                    : "Could not add item to cart",
              },
            ],
          };
        }
      }
    );

    // TOOL 4: View cart
    server.registerTool(
      "view_cart",
      {
        description:
          "View all items in the authenticated user's shopping cart, including quantities and total amount.",
        inputSchema: z.object({}),
      },
      async () => {
        try {
          const result = await commerceApi(
            "/api/cart",
            token
          );

          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(result),
              },
            ],
          };
        } catch (error) {
          return {
            isError: true,
            content: [
              {
                type: "text",
                text:
                  error instanceof Error
                    ? error.message
                    : "Could not retrieve cart",
              },
            ],
          };
        }
      }
    );

    // TOOL 5: Remove item from cart
    server.registerTool(
      "remove_from_cart",
      {
        description:
          "Remove a dish completely from the authenticated user's cart. Use this when the user explicitly asks to remove or replace an existing dish.",
        inputSchema: z.object({
          dishId: z.string(),
        }),
      },
      async (args) => {
        try {
          const result = await commerceApi(
            `/api/cart/items/${encodeURIComponent(args.dishId)}`,
            token,
            "DELETE"
          );

          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(result),
              },
            ],
          };
        } catch (error) {
          return {
            isError: true,
            content: [
              {
                type: "text",
                text:
                  error instanceof Error
                    ? error.message
                    : "Could not remove item from cart",
              },
            ],
          };
        }
      }
    );

    // TOOL 6: Atomically replace a cart item
    server.registerTool(
      "replace_cart_item",
      {
        description:
          "Atomically replace an existing cart dish with another dish from the same restaurant. Always use this instead of remove_from_cart plus add_to_cart when replacing a dish.",
        inputSchema: z.object({
          oldDishId: z.string().min(1),
          newDishId: z.string().min(1),
          quantity: z.number().int().min(1).max(20).optional(),
        }),
      },
      async (args) => {
        try {
          const result = await commerceApi(
            "/api/cart/replace",
            token,
            "POST",
            {
              oldDishId: args.oldDishId,
              newDishId: args.newDishId,
              quantity: args.quantity,
            }
          );

          return {
            content: [{ type: "text", text: JSON.stringify(result) }],
          };
        } catch (error) {
          return {
            isError: true,
            content: [{
              type: "text",
              text: error instanceof Error
                ? error.message
                : "Could not replace cart item",
            }],
          };
        }
      }
    );

    // TOOL 7: Preview order
    server.registerTool(
      "preview_order",
      {
        description:
          "Preview the current cart, calculate the total and generate a confirmation ID before placing an order.",
        inputSchema: z.object({}),
      },
      async () => {
        try {
          const result = await commerceApi(
            "/api/orders/preview",
            token,
            "POST"
          );

          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(result),
              },
            ],
          };
        } catch (error) {
          return {
            isError: true,
            content: [
              {
                type: "text",
                text:
                  error instanceof Error
                    ? error.message
                    : "Could not preview order",
              },
            ],
          };
        }
      }
    );

    // TOOL 8: Place order
    server.registerTool(
      "place_order",
      {
        description:
          "Place an order using the valid confirmation ID returned by preview_order. Never place an order without explicit user confirmation. For orders above ₹2,000, set highValueConfirmed to true only after the user explicitly approves the additional confirmation.",
        inputSchema: z.object({
          confirmationId: z.string().uuid(),
          highValueConfirmed: z.boolean().optional().default(false),
        }),
      },
      async (args) => {
        try {
          const result = await commerceApi(
            "/api/orders/place",
            token,
            "POST",
            {
              confirmationId: args.confirmationId,
              highValueConfirmed: args.highValueConfirmed,
            }
          );

          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(result),
              },
            ],
          };
        } catch (error) {
          return {
            isError: true,
            content: [
              {
                type: "text",
                text:
                  error instanceof Error
                    ? error.message
                    : "Could not place order",
              },
            ],
          };
        }
      }
    );

    // TOOL 9: Track order
    server.registerTool(
      "track_order",
      {
        description:
          "Track an order and retrieve its current status and details.",
        inputSchema: z.object({
          orderId: z.string().min(1),
        }),
      },
      async (args) => {
        try {
          const result = await commerceApi(
            `/api/orders/${encodeURIComponent(args.orderId)}`,
            token
          );

          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(result),
              },
            ],
          };
        } catch (error) {
          return {
            isError: true,
            content: [
              {
                type: "text",
                text:
                  error instanceof Error
                    ? error.message
                    : "Could not track order",
              },
            ],
          };
        }
      }
    );

    // TOOL 10: Cancel order
    server.registerTool(
      "cancel_order",
      {
        description:
          "Cancel an order if its current status allows cancellation.",
        inputSchema: z.object({
          orderId: z.string().min(1),
        }),
      },
      async (args) => {
        try {
          const result = await commerceApi(
            `/api/orders/${encodeURIComponent(args.orderId)}/cancel`,
            token,
            "POST"
          );

          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(result),
              },
            ],
          };
        } catch (error) {
          return {
            isError: true,
            content: [
              {
                type: "text",
                text:
                  error instanceof Error
                    ? error.message
                    : "Could not cancel order",
              },
            ],
          };
        }
      }
    );

    // TOOL 11: Ping
    server.registerTool(
      "ping",
      {
        description: "Check whether Twiggy Genie MCP server is working",
        inputSchema: z.object({}),
      },
      async () => ({
        content: [
          {
            type: "text",
            text: "Pong! Twiggy Genie MCP server is working.",
          },
        ],
      })
    );

    // 4. Connect Streamable HTTP transport
    const transport = new NodeStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
    });

    await server.connect(transport);

    await transport.handleRequest(req, res, req.body);
  } catch (error) {
    console.error("MCP request error:", error);

    if (!res.headersSent) {
      res.status(500).json({
        error: "Internal MCP server error",
      });
    }
  }
});

app.listen(Number(process.env.PORT || PORT), "0.0.0.0", () => {
  console.log(
    `Twiggy Genie MCP server running on port ${process.env.PORT || PORT}`
  );
});