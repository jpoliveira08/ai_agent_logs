import dotenv from "dotenv";
import { StateGraph, START, END } from "@langchain/langgraph";
import { MessagesZodMeta } from "@langchain/langgraph";
import { registry } from "@langchain/langgraph/zod";
import { type BaseMessage } from "@langchain/core/messages";
import * as z from "zod";
import { ChatOpenAI } from "@langchain/openai";
import { releaseAssistantTools } from "./tools";
import { ToolNode } from "@langchain/langgraph/prebuilt";
import { AIMessage } from "@langchain/core/messages";

dotenv.config();

// Extended state for the release assistant (ReAct pattern)
export const MessagesState = z.object({
  messages: z
    .custom<BaseMessage[]>()
    .register(registry, MessagesZodMeta as any),
  releaseContext: z
    .object({
      service: z.string().optional(),
      environment: z.string().optional(),
      release: z.string().optional(),
      windowMinutes: z.number().optional(),
      githubOwner: z.string().optional(),
      githubRepo: z.string().optional(),
    })
    .optional(),
});

export type MessagesStateType = z.infer<typeof MessagesState>;

// ReAct Agent Node - The LLM decides which tools to call
async function agentNode(state: MessagesStateType): Promise<MessagesStateType> {
  const model = new ChatOpenAI({
    model: "gpt-4o-mini", // Using a more capable model for ReAct reasoning
    temperature: 0,
    apiKey: process.env.OPENAI_API_KEY,
  });

  // Bind tools to the model
  const modelWithTools = model.bindTools(releaseAssistantTools);

  // Get the latest message
  const lastMessage = state.messages[state.messages.length - 1];
  
  // Build system prompt with release context
  const releaseContext = state.releaseContext;
  const contextInfo = releaseContext
    ? `\n\nRelease Context:
- Service: ${releaseContext.service || "not specified"}
- Environment: ${releaseContext.environment || "not specified"}
- Release: ${releaseContext.release || "not specified"}
- Time Window: ${releaseContext.windowMinutes || 10} minutes
- GitHub: ${releaseContext.githubOwner || "not specified"}/${releaseContext.githubRepo || "not specified"}
`
    : "";

  const systemMessage = {
    role: "system" as const,
    content: `You are a release assistant AI helping engineers during deployment and release processes.

Your role is to:
1. Monitor for errors and issues using New Relic tools
2. Correlate errors with recent code changes using GitHub tools
3. Check for related tickets or issues using Jira tools
4. Provide actionable insights and recommendations

Available tools:
- newrelic_query_errors: Check for errors in a service
- newrelic_query_nrql: Execute custom New Relic queries
- github_search_prs: Find recent pull requests
- github_get_pr_files: See what files changed in a PR
- jira_search_issues: Search for related tickets

Use these tools strategically to investigate issues. Think step by step about what information you need.${contextInfo}`,
  };

  // Invoke the model - it will decide which tools to call
  const response = await modelWithTools.invoke([systemMessage, ...state.messages]);

  return {
    ...state,
    messages: [...state.messages, response],
  };
}

// Tool execution node - executes the tools the agent chose
const toolNode = new ToolNode(releaseAssistantTools);

// Router function - decides whether to continue or finish
function shouldContinue(state: MessagesStateType): string {
  const lastMessage = state.messages[state.messages.length - 1];
  
  // If the last message is an AI message with tool calls, execute tools
  if (lastMessage instanceof AIMessage && lastMessage.tool_calls && lastMessage.tool_calls.length > 0) {
    return "tools";
  }
  
  // Otherwise, we're done
  return "end";
}

// Build the ReAct graph
const graph = new StateGraph(MessagesState)
  .addNode("agent", agentNode)
  .addNode("tools", toolNode)
  .addEdge(START, "agent")
  .addConditionalEdges("agent", shouldContinue, {
    tools: "tools",
    end: END,
  })
  .addEdge("tools", "agent") // After tools execute, go back to agent
  .compile();

export async function runAgent(input: {
  messages: BaseMessage[];
  releaseContext?: MessagesStateType["releaseContext"];
}) {
  const result = await graph.invoke({
    messages: input.messages,
    releaseContext: input.releaseContext,
  } as MessagesStateType);

  return result;
}


