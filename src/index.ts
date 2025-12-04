import { HumanMessage, AIMessage } from "@langchain/core/messages";
import dotenv from "dotenv";
import { runAgent } from "./agent";

dotenv.config();

async function main() {
  console.log("🚀 Starting Release Assistant Agent (ReAct Pattern)\n");
  
  const userInput = new HumanMessage(
    "We just deployed payments-service to prod. Can you check for any errors or issues in the last 10 minutes? If you find any, also check recent GitHub PRs to see if they might be related."
  );

  console.log("👤 User:", userInput.content);
  console.log("\n🤖 Agent reasoning and acting...\n");

  const result = await runAgent({
    messages: [userInput],
    releaseContext: {
      service: "payments-service",
      environment: "prod",
      release: "1.3.0",
      windowMinutes: 10,
      githubOwner: "your-org", // Update with your GitHub org/username
      githubRepo: "payments-service", // Update with your repo name
    },
  });

  console.log("\n📋 Agent Response:\n");
  for (const message of result.messages) {
    const messageType = message._getType?.() ?? message.constructor.name;
    const content = typeof message.content === "string" 
      ? message.content 
      : JSON.stringify(message.content, null, 2);
    
    // Check if it's a tool call
    if (message instanceof AIMessage) {
      const aiMsg = message as any;
      if (aiMsg.tool_calls && aiMsg.tool_calls.length > 0) {
        console.log(`[${messageType}]: Called tools:`, aiMsg.tool_calls.map((tc: any) => tc.name).join(", "));
        console.log(`   Content: ${content.substring(0, 200)}...`);
      } else {
        console.log(`[${messageType}]: ${content}`);
      }
    } else {
      console.log(`[${messageType}]: ${content.substring(0, 500)}${content.length > 500 ? "..." : ""}`);
    }
  }
}

main();