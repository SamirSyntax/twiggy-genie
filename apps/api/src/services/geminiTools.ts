
import { createMcpClient } from "./mcpClient.js";

const REQUIRED_TOOLS = [
  "search_restaurants",
  "get_menu",
  "add_to_cart",
  "view_cart",
  "remove_from_cart",
  "replace_cart_item",
  "preview_order",
  "place_order",
  "track_order",
  "cancel_order",
] as const;

type JsonSchema = {
  type?: string;
  description?: string;
  properties?: Record<string, JsonSchema>;
  required?: string[];
  items?: JsonSchema;
  enum?: string[];
  minimum?: number;
  maximum?: number;
  minLength?: number;
  maxLength?: number;
};

export type GeminiFunctionTool = {
  type: "function";
  name: string;
  description: string;
  parameters: Record<string, unknown>;
};

function convertSchema(schema: JsonSchema): Record<string, unknown> {
  const converted: Record<string, unknown> = {};

  if (schema.type) {
    converted.type = schema.type;
  }

  if (schema.description) {
    converted.description = schema.description;
  }

  if (schema.enum) {
    converted.enum = schema.enum;
  }

  if (schema.required) {
    converted.required = schema.required;
  }

  if (schema.minimum !== undefined) {
    converted.minimum = schema.minimum;
  }

  if (schema.maximum !== undefined) {
    converted.maximum = schema.maximum;
  }

  if (schema.minLength !== undefined) {
    converted.minLength = schema.minLength;
  }

  if (schema.maxLength !== undefined) {
    converted.maxLength = schema.maxLength;
  }

  if (schema.properties) {
    converted.properties = Object.fromEntries(
      Object.entries(schema.properties).map(([key, value]) => [
        key,
        convertSchema(value),
      ])
    );
  }

  if (schema.items) {
    converted.items = convertSchema(schema.items);
  }

  return converted;
}

export async function getGeminiTools(
  token: string
): Promise<GeminiFunctionTool[]> {
  const client = await createMcpClient(token);

  try {
    const result = await client.listTools();

    const tools = result.tools.filter((tool) =>
      REQUIRED_TOOLS.includes(
        tool.name as (typeof REQUIRED_TOOLS)[number]
      )
    );

    const missingTools = REQUIRED_TOOLS.filter(
      (name) => !tools.some((tool) => tool.name === name)
    );

    if (missingTools.length > 0) {
      throw new Error(
        `Missing MCP tools: ${missingTools.join(", ")}`
      );
    }

    return tools.map((tool) => ({
      type: "function",
      name: tool.name,
      description: tool.description || `Execute ${tool.name}`,
      parameters: convertSchema(
        tool.inputSchema as JsonSchema
      ),
    }));
  } finally {
    await client.close();
  }
}
