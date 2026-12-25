import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";

const MCP_SERVER_URL =
  process.env.MCP_SERVER_URL || "http://localhost:4001";

export async function createMcpClient(token: string) {
  const client = new Client({
    name: "twiggy-genie-agent",
    version: "1.0.0",
  });

  const transport = new StreamableHTTPClientTransport(
    new URL(`${MCP_SERVER_URL}/mcp`),
    {
      requestInit: {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    }
  );

  await client.connect(transport);

  return client;
}
