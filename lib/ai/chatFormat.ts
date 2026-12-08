import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { ModelApiError } from "./errors";

/*
 * The planner and the booking agent speak Anthropic's message format. These pure
 * functions translate it to and from the OpenAI chat format that Nebius Token
 * Factory (and other OpenAI-compatible APIs) use, so the loops stay unchanged.
 */

type MessageParam = Anthropic.Beta.Messages.BetaMessageParam;
type ToolResultParam = Anthropic.Beta.Messages.BetaToolResultBlockParam;
type Message = Anthropic.Beta.Messages.BetaMessage;
type ContentBlock = Anthropic.Beta.Messages.BetaContentBlock;
type StopReason = Anthropic.Beta.Messages.BetaStopReason;

/** The tool fields both formats share; Anthropic-only fields (strict, cache_control) are ignored. */
export interface ToolDefinition {
  name: string;
  description?: string;
  input_schema: object;
}

export interface ChatToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}

export type ChatMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: ChatToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };

export interface ChatTool {
  type: "function";
  function: { name: string; description?: string; parameters: object };
}

const ERROR_PREFIX = "Error: ";

type InputBlock = Exclude<MessageParam["content"], string | undefined>[number];

function blocksOf(content: MessageParam["content"]): readonly InputBlock[] {
  if (content === undefined) return [];
  return typeof content === "string" ? [{ type: "text", text: content }] : content;
}

function textOf(blocks: readonly InputBlock[]): string {
  return blocks
    .flatMap((b) => (b.type === "text" ? [b.text] : []))
    .join("\n\n");
}

function toolResultText(block: ToolResultParam): string {
  const raw = block.content;
  const text = raw === undefined ? "" : typeof raw === "string" ? raw : raw.flatMap((c) => (c.type === "text" ? [c.text] : [])).join("\n\n");
  return block.is_error ? `${ERROR_PREFIX}${text}` : text;
}

function assistantMessage(blocks: readonly InputBlock[]): ChatMessage {
  const toolCalls: ChatToolCall[] = blocks.flatMap((b) =>
    b.type === "tool_use" ? [{ id: b.id, type: "function" as const, function: { name: b.name, arguments: JSON.stringify(b.input ?? {}) } }] : [],
  );
  const text = textOf(blocks);
  return toolCalls.length > 0 ? { role: "assistant", content: text || null, tool_calls: toolCalls } : { role: "assistant", content: text };
}

/** Tool results first (they must follow the assistant's calls), then any text from the same turn. */
function userMessages(blocks: readonly InputBlock[]): ChatMessage[] {
  const results: ChatMessage[] = blocks.flatMap((b) => (b.type === "tool_result" ? [{ role: "tool" as const, tool_call_id: b.tool_use_id, content: toolResultText(b) }] : []));
  const text = textOf(blocks);
  return text ? [...results, { role: "user", content: text }] : results;
}

/** A system prompt as plain text or as Anthropic text blocks (cache markers are ignored). */
export type SystemPrompt = string | readonly { text: string }[];

function systemText(system: SystemPrompt): string {
  return typeof system === "string" ? system : system.map((b) => b.text).join("\n\n");
}

/** Anthropic messages plus the system prompt, as OpenAI chat messages. Thinking blocks are left out. */
export function toChatMessages(system: SystemPrompt, messages: readonly MessageParam[]): ChatMessage[] {
  const converted = messages.flatMap((m) => {
    const blocks = blocksOf(m.content);
    return m.role === "assistant" ? [assistantMessage(blocks)] : userMessages(blocks);
  });
  return [{ role: "system", content: systemText(system) }, ...converted];
}

export function toChatTools(tools: readonly ToolDefinition[]): ChatTool[] {
  return tools.map((t) => ({
    type: "function",
    function: { name: t.name, ...(t.description ? { description: t.description } : {}), parameters: t.input_schema },
  }));
}

const completionSchema = z.object({
  id: z.string().default("chat"),
  model: z.string().default("unknown"),
  choices: z
    .array(
      z.object({
        finish_reason: z.string().nullable().optional(),
        message: z.object({
          content: z.string().nullable().optional(),
          tool_calls: z
            .array(z.object({ id: z.string(), function: z.object({ name: z.string(), arguments: z.string().default("{}") }) }))
            .nullable()
            .optional(),
        }),
      }),
    )
    .min(1),
  usage: z.object({ prompt_tokens: z.number().default(0), completion_tokens: z.number().default(0) }).nullable().optional(),
});

function parseArguments(raw: string): unknown {
  try {
    const value: unknown = JSON.parse(raw);
    return value !== null && typeof value === "object" ? value : {};
  } catch {
    // The loop validates every tool input and tells the model what was wrong.
    return {};
  }
}

function stopReason(finish: string | null | undefined, hasToolCalls: boolean): StopReason {
  if (hasToolCalls) return "tool_use";
  if (finish === "length") return "max_tokens";
  if (finish === "content_filter") return "refusal";
  return "end_turn";
}

/** An OpenAI chat completion as an Anthropic message, so the loops can read it. Throws ModelApiError on an unexpected shape. */
export function fromChatCompletion(raw: unknown): Message {
  const parsed = completionSchema.safeParse(raw);
  if (!parsed.success) throw new ModelApiError("Model API reply had an unexpected shape");
  const { id, model, choices, usage } = parsed.data;
  const { message, finish_reason } = choices[0];
  const toolCalls = message.tool_calls ?? [];
  const text: ContentBlock[] = message.content ? [{ type: "text", text: message.content, citations: null }] : [];
  const uses: ContentBlock[] = toolCalls.map((c) => ({ type: "tool_use", id: c.id, name: c.function.name, input: parseArguments(c.function.arguments) }));
  return {
    id,
    type: "message",
    role: "assistant",
    model,
    content: [...text, ...uses],
    stop_reason: stopReason(finish_reason, toolCalls.length > 0),
    stop_sequence: null,
    stop_details: null,
    container: null,
    context_management: null,
    diagnostics: null,
    usage: {
      input_tokens: usage?.prompt_tokens ?? 0,
      output_tokens: usage?.completion_tokens ?? 0,
      cache_creation: null,
      cache_creation_input_tokens: 0,
      cache_read_input_tokens: 0,
      fallback_credit: null,
      inference_geo: null,
      iterations: null,
      output_tokens_details: null,
      server_tool_use: null,
      service_tier: null,
      speed: null,
    },
  };
}
