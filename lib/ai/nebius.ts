import type { ModelTurn } from "@/lib/agent/loop";
import { fromChatCompletion, toChatMessages, toChatTools, type SystemPrompt, type ToolDefinition } from "./chatFormat";
import { ModelApiError } from "./errors";

export interface NebiusConfig {
  apiKey: string;
  /** OpenAI-compatible base address, ending in /v1/. */
  baseUrl: string;
  model: string;
  system: SystemPrompt;
  tools: readonly ToolDefinition[];
  maxTokens: number;
}

function endpoint(baseUrl: string): string {
  return `${baseUrl.replace(/\/+$/, "")}/chat/completions`;
}

/**
 * One model call to Nebius Token Factory in the planner's ModelTurn shape.
 * Not streamed: the hooks are told about each tool call once the reply is in,
 * so the steps shown still match real tool calls, only a moment later than with Claude.
 */
export function nebiusTurn(config: NebiusConfig): ModelTurn {
  const tools = toChatTools(config.tools);
  return async (messages, hooks, signal) => {
    const response = await fetch(endpoint(config.baseUrl), {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${config.apiKey}` },
      body: JSON.stringify({
        model: config.model,
        max_tokens: config.maxTokens,
        messages: toChatMessages(config.system, messages),
        ...(tools.length > 0 ? { tools, tool_choice: "auto" } : {}),
      }),
      signal,
    });
    if (!response.ok) throw new ModelApiError(`Nebius API error ${response.status}`, response.status);
    const message = fromChatCompletion(await response.json().catch(() => null));
    for (const block of message.content) {
      if (block.type !== "tool_use") continue;
      hooks.onToolUseStart(block.name);
      hooks.onToolUseComplete(block);
    }
    return message;
  };
}
