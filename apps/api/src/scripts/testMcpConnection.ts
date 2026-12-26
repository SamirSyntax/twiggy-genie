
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

    // Eight mandatory food-ordering tools.
    const requiredTools = [
      "search_restaurants",
      "get_menu",
      "add_to_cart",
      "view_cart",
      "preview_order",
      "place_order",
      "track_order",
      "cancel_order",
    ];

    // Additional cart-management tools.
    const additionalTools = [
      "remove_from_cart",
      "replace_cart_item",
    ];

    const discoveredNames = new Set(
      result.tools.map((tool) => tool.name)
    );

    console.log("\n========== REQUIRED FOOD TOOLS ==========");

    for (const name of requiredTools) {
      const tool = result.tools.find((item) => item.name === name);

      if (!tool) {
        console.error(`Missing required tool: ${name}`);
        continue;
      }

      console.log(`\n${tool.name} schema:`);
      console.log(JSON.stringify(tool.inputSchema, null, 2));
    }

    console.log("\n========== ADDITIONAL CART TOOLS ==========");

    for (const name of additionalTools) {
      const tool = result.tools.find((item) => item.name === name);

      if (!tool) {
        console.error(`Missing additional tool: ${name}`);
        continue;
      }

      console.log(`\n${tool.name} schema:`);
      console.log(JSON.stringify(tool.inputSchema, null, 2));
    }

    const missingRequired = requiredTools.filter(
      (name) => !discoveredNames.has(name)
    );

    const missingAdditional = additionalTools.filter(
      (name) => !discoveredNames.has(name)
    );

    console.log("\n========== CONNECTION SUMMARY ==========");
    console.log(`Total MCP tools discovered: ${result.tools.length}`);

    console.log(
      `Required tools available: ${
        requiredTools.length - missingRequired.length
      }/${requiredTools.length}`
    );

    console.log(
      `Additional tools available: ${
        additionalTools.length - missingAdditional.length
      }/${additionalTools.length}`
    );

    if (missingRequired.length > 0) {
      console.error(
        "Missing required tools:",
        missingRequired.join(", ")
      );
    }

    if (missingAdditional.length > 0) {
      console.error(
        "Missing additional tools:",
        missingAdditional.join(", ")
      );
    }

    if (missingRequired.length === 0) {
      console.log("All eight required food-ordering tools are available!");
    }

    if (discoveredNames.has("replace_cart_item")) {
      console.log("Atomic cart replacement tool is available!");
    } else {
      throw new Error("replace_cart_item is not registered on the MCP server");
    }
  } finally {
    await client.close();
  }
}

main().catch((error) => {
  console.error("MCP connection test failed:", error);
  process.exitCode = 1;
});
