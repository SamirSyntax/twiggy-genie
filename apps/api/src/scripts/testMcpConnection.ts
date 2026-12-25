
import "dotenv/config";
import { createMcpClient } from "../services/mcpClient.js";

async function main() {
  const token = process.env.MCP_TEST_TOKEN;

  if (!token) {
    throw new Error("MCP_TEST_TOKEN is missing");
  }

  const client = await createMcpClient(token);

  try {
    console.log("Connected to Twiggy Genie MCP server!");

    // Discover tools registered on the MCP server.
    const result = await client.listTools();

    // These are the eight required food-ordering tools.
    const foodToolNames = [
      "search_restaurants",
      "get_menu",
      "add_to_cart",
      "view_cart",
      "preview_order",
      "place_order",
      "track_order",
      "cancel_order",
    ];

    console.log("\n========== FOOD ORDERING TOOL SCHEMAS ==========");

    for (const name of foodToolNames) {
      const tool = result.tools.find((item) => item.name === name);

      if (!tool) {
        console.error(`Missing required tool: ${name}`);
        continue;
      }

      console.log(`\n${tool.name} schema:`);
      console.log(JSON.stringify(tool.inputSchema, null, 2));
    }

    // Check that all eight required tools exist.
    const discoveredNames = new Set(
      result.tools.map((tool) => tool.name)
    );

    const missingTools = foodToolNames.filter(
      (name) => !discoveredNames.has(name)
    );

    console.log("\n========== CONNECTION SUMMARY ==========");
    console.log(`Total MCP tools discovered: ${result.tools.length}`);
    console.log(`Required food tools: ${foodToolNames.length}`);
    console.log(
      `Required tools available: ${
        foodToolNames.length - missingTools.length
      }/${foodToolNames.length}`
    );

    if (missingTools.length > 0) {
      console.error("Missing tools:", missingTools.join(", "));
    } else {
      console.log("All eight required food-ordering tools are available!");
    }
  } finally {
    await client.close();
  }
}

main().catch((error) => {
  console.error("MCP connection test failed:", error);
  process.exitCode = 1;
});
