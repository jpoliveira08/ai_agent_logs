import dotenv from 'dotenv';
import { StateGraph, START, END } from "@langchain/langgraph";
import { MessagesZodMeta } from "@langchain/langgraph";
import { registry } from "@langchain/langgraph/zod";
import { type BaseMessage } from "@langchain/core/messages";
import * as z from "zod"; //
import { ChatOpenAI } from "@langchain/openai";
import { HumanMessage } from "@langchain/core/messages";

dotenv.config();

async function main() {
    const model = new ChatOpenAI({ model: "gpt-5-nano", apiKey: process.env.OPENAI_API_KEY });

    const MessagesState = z.object({
        messages: z
          .custom<BaseMessage[]>()
          .register(registry, MessagesZodMeta as any),
    });

    async function chatbot(state: z.infer<typeof MessagesState>) {
        return {
          messages: [await model.invoke(state.messages)],
        };
      }
      
    const agent = new StateGraph(MessagesState)
    .addNode("chatbot", chatbot)
    .addEdge(START, "chatbot") // Connect the start node to the chatbot node
    .addEdge("chatbot", END) // Connect the chatbot node to the end node
    .compile();


    const userInput = new HumanMessage("Hello, how are you?");
    const result = await agent.invoke({
        messages: [userInput],
    });

    for (const message of result.messages) {
        console.log(`[${message.type}]: ${message.text}`);
    }
}


main();