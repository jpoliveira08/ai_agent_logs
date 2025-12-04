import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

export interface MCPClientConfig {
  command: string;
  args?: string[];
  env?: Record<string, string>;
}

/**
 * Creates and connects an MCP client to a server
 */
export async function createMCPClient(config: MCPClientConfig): Promise<Client> {
  const transport = new StdioClientTransport({
    command: config.command,
    args: config.args || [],
    env: config.env,
  });

  const client = new Client(
    {
      name: "release-assistant-agent",
      version: "1.0.0",
    },
    {
      capabilities: {},
    }
  );

  await client.connect(transport);
  return client;
}

/**
 * Lists all available tools from an MCP server
 */
export async function listMCPTools(client: Client) {
  const tools = await client.listTools();
  return tools;
}

/**
 * Calls an MCP tool with the given name and arguments
 */
export async function callMCPTool(
  client: Client,
  toolName: string,
  args: Record<string, any>
) {
  const result = await client.callTool({
    name: toolName,
    arguments: args,
  });
  return result;
}

