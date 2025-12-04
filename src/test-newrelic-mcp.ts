import dotenv from "dotenv";
import { createMCPClient, listMCPTools, callMCPTool, type MCPClientConfig } from "./mcp-client.js";

dotenv.config();

async function testNewRelicMCP() {
  console.log("🔍 Testing New Relic MCP Connection...\n");

  // Check if MCP command is configured
  const mcpCommand = process.env.NEW_RELIC_MCP_COMMAND;
  if (!mcpCommand) {
    console.error("❌ NEW_RELIC_MCP_COMMAND environment variable is not set!");
    console.log("\n📝 To configure New Relic MCP, add to your .env file:");
    console.log("   NEW_RELIC_MCP_COMMAND=npx");
    console.log("   NEW_RELIC_MCP_ARGS=@modelcontextprotocol/server-newrelic");
    console.log("\n   Or if using a local MCP server:");
    console.log("   NEW_RELIC_MCP_COMMAND=node");
    console.log("   NEW_RELIC_MCP_ARGS=path/to/newrelic-mcp-server.js");
    return;
  }

  console.log(`📡 Connecting to New Relic MCP server...`);
  console.log(`   Command: ${mcpCommand}`);
  console.log(`   Args: ${process.env.NEW_RELIC_MCP_ARGS || "none"}\n`);

  try {
    // Create MCP client configuration
    const config: MCPClientConfig = {
      command: mcpCommand,
      args: process.env.NEW_RELIC_MCP_ARGS?.split(" ") || [],
      env: Object.fromEntries(
        Object.entries(process.env).filter(([_, v]) => v !== undefined)
      ) as Record<string, string>,
    };

    // Connect to MCP server
    console.log("⏳ Establishing connection...");
    const client = await createMCPClient(config);
    console.log("✅ Successfully connected to New Relic MCP server!\n");

    // List available tools
    console.log("📋 Fetching available tools...");
    const tools = await listMCPTools(client);
    
    if (tools.tools && tools.tools.length > 0) {
      console.log(`✅ Found ${tools.tools.length} available tool(s):\n`);
      tools.tools.forEach((tool, index) => {
        console.log(`   ${index + 1}. ${tool.name}`);
        if (tool.description) {
          console.log(`      Description: ${tool.description}`);
        }
        if (tool.inputSchema) {
          console.log(`      Input Schema:`, JSON.stringify(tool.inputSchema, null, 6));
        }
        console.log();
      });

      // Try to call a tool if available
      const errorTool = tools.tools.find(
        t => t.name.toLowerCase().includes("error") || 
             t.name.toLowerCase().includes("log") ||
             t.name.toLowerCase().includes("query")
      );

      if (errorTool) {
        console.log(`🧪 Testing tool: ${errorTool.name}`);
        try {
          // Try calling with minimal parameters
          const result = await callMCPTool(client, errorTool.name, {
            timeWindow: 10, // last 10 minutes
          });
          console.log("✅ Tool call successful!");
          console.log("📦 Result:", JSON.stringify(result, null, 2));
        } catch (error) {
          console.error(`❌ Error calling tool ${errorTool.name}:`, error);
          console.log("\n💡 Tip: Check the tool's input schema above for required parameters.");
        }
      } else {
        console.log("⚠️  No error/log/query tool found. Available tools listed above.");
      }
    } else {
      console.log("⚠️  No tools available from the MCP server.");
    }

    // Close the connection
    await client.close();
    console.log("\n✅ Test completed successfully!");

  } catch (error) {
    console.error("\n❌ Failed to connect or communicate with New Relic MCP:");
    console.error(error);
    console.log("\n🔧 Troubleshooting tips:");
    console.log("   1. Verify NEW_RELIC_MCP_COMMAND points to a valid MCP server");
    console.log("   2. Check that the MCP server is installed and accessible");
    console.log("   3. Ensure any required environment variables are set (API keys, etc.)");
    console.log("   4. Check the MCP server logs for errors");
  }
}

// Run the test
testNewRelicMCP().catch(console.error);

