
import "dotenv/config";
import { GoogleGenAI } from "@google/genai";
import { createMcpClient } from "../services/mcpClient.js";
import { getGeminiTools } from "../services/geminiTools.js";

async function main() {
  const token = process.env.MCP_TEST_TOKEN;

  if (!token) {
    throw new Error("MCP_TEST_TOKEN is missing");
  }

  const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
  });

  console.log("Preparing Gemini and MCP...");

  const availableTools = await getGeminiTools(token);

  const requiredTools = [
    "search_restaurants",
    "get_menu",
    "add_to_cart",
    "view_cart",
  ];

  const selectedTools = availableTools.filter((tool) =>
    requiredTools.includes(tool.name)
  );

  if (selectedTools.length !== requiredTools.length) {
    throw new Error("One or more required MCP tools are missing");
  }

  const mcpClient = await createMcpClient(token);

  try {
    console.log("Connected to MCP.");
    console.log(`Using Gemini model: ${model}`);

    let interaction = await ai.interactions.create({
      model,
      input: `
        You are Genie, a food ordering assistant.

        Follow these steps:

        1. Search for open vegetarian restaurants in Bengaluru.
        2. Select the first restaurant returned.
        3. Retrieve its vegetarian menu using get_menu.
        4. Select one vegetarian dish and add exactly one quantity
           using add_to_cart.
        5. If the API rejects the dish because of dietary or allergen
           restrictions, choose another suitable dish and retry.
        6. Call view_cart to verify the final cart.

        Only use actual IDs and information returned by tools.
        Do not invent dishes, IDs, prices, or cart contents.
        Do not call preview_order or place_order.
        Do not place an order.
      `,
      tools: selectedTools,
    });

    const MAX_TOOL_ROUNDS = 8;
    let toolRounds = 0;

    while (toolRounds < MAX_TOOL_ROUNDS) {
      const functionCalls = (interaction.steps ?? []).filter(
        (step) => step.type === "function_call"
      );

      if (functionCalls.length === 0) {
        break;
      }

      toolRounds++;

      const functionResults = [];

      for (const call of functionCalls) {
        if (!requiredTools.includes(call.name)) {
          throw new Error(`Unexpected tool requested: ${call.name}`);
        }

        console.log(`\nGemini requested: ${call.name}`);
        console.log("Arguments:", JSON.stringify(call.arguments));

        const result = await mcpClient.callTool({
          name: call.name,
          arguments: call.arguments as Record<string, unknown>,
        });

        console.log("MCP result:", JSON.stringify(result));

        functionResults.push({
          type: "function_result" as const,
          name: call.name,
          call_id: call.id,
          result: JSON.stringify(result),
        });
      }

      interaction = await ai.interactions.create({
        model,
        previous_interaction_id: interaction.id,
        tools: selectedTools,
        input: functionResults,
      });
    }

    console.log("\n========== GENIE RESPONSE ==========");
    console.log(interaction.output_text);

    if (toolRounds >= MAX_TOOL_ROUNDS) {
      console.log("\nMaximum tool rounds reached.");
    } else {
      console.log("\nGemini + MCP cart test completed!");
    }
  } finally {
    await mcpClient.close();
  }
}

main().catch((error) => {
  console.error("\nIntegration test failed:");
  console.error(error);
  process.exitCode = 1;
});
