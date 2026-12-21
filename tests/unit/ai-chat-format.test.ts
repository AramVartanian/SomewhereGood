import { describe, expect, it } from "vitest";
import { fromChatCompletion, toChatMessages, toChatTools } from "@/lib/ai/chatFormat";

describe("toChatMessages", () => {
  it("puts the system prompt first and keeps a plain user message", () => {
    // Arrange
    const messages = [{ role: "user" as const, content: "Plan Saturday" }];

    // Act
    const out = toChatMessages("Be helpful", messages);

    // Assert
    expect(out).toEqual([
      { role: "system", content: "Be helpful" },
      { role: "user", content: "Plan Saturday" },
    ]);
  });

  it("turns tool use into tool calls and leaves thinking out", () => {
    const out = toChatMessages("s", [
      {
        role: "assistant",
        content: [
          { type: "thinking", thinking: "hmm", signature: "x" },
          { type: "text", text: "Searching." },
          { type: "tool_use", id: "t1", name: "search_places", input: { query: "cafe" } },
        ],
      },
    ]);

    expect(out[1]).toEqual({
      role: "assistant",
      content: "Searching.",
      tool_calls: [{ id: "t1", type: "function", function: { name: "search_places", arguments: '{"query":"cafe"}' } }],
    });
  });

  it("sends tool results as tool messages before any text in the same turn", () => {
    const out = toChatMessages("s", [
      {
        role: "user",
        content: [
          { type: "tool_result", tool_use_id: "t1", content: "3 places" },
          { type: "tool_result", tool_use_id: "t2", content: [{ type: "text", text: "bad input" }], is_error: true },
          { type: "text", text: "Walking minutes: A to B 4" },
        ],
      },
    ]);

    expect(out.slice(1)).toEqual([
      { role: "tool", tool_call_id: "t1", content: "3 places" },
      { role: "tool", tool_call_id: "t2", content: "Error: bad input" },
      { role: "user", content: "Walking minutes: A to B 4" },
    ]);
  });

  it("sends an assistant turn with only tool calls with null content", () => {
    const out = toChatMessages("s", [{ role: "assistant", content: [{ type: "tool_use", id: "t1", name: "present_plan", input: {} }] }]);

    expect(out[1]).toMatchObject({ role: "assistant", content: null });
  });
});

describe("toChatTools", () => {
  it("keeps name, description and schema and drops Anthropic-only fields", () => {
    const schema = { type: "object" as const, properties: { query: { type: "string" } }, required: ["query"] };

    const anthropicTool = { name: "search_places", description: "Find places", strict: true, cache_control: { type: "ephemeral" }, input_schema: schema };

    const out = toChatTools([anthropicTool]);

    expect(out).toEqual([{ type: "function", function: { name: "search_places", description: "Find places", parameters: schema } }]);
  });
});

describe("fromChatCompletion", () => {
  const base = { id: "c1", model: "m", usage: { prompt_tokens: 120, completion_tokens: 30 } };

  it("maps tool calls to tool use blocks with parsed input", () => {
    const message = fromChatCompletion({
      ...base,
      choices: [{ finish_reason: "tool_calls", message: { content: "Looking.", tool_calls: [{ id: "t1", type: "function", function: { name: "search_places", arguments: '{"query":"bar"}' } }] } }],
    });

    expect(message.stop_reason).toBe("tool_use");
    expect(message.content).toEqual([
      { type: "text", text: "Looking.", citations: null },
      { type: "tool_use", id: "t1", name: "search_places", input: { query: "bar" } },
    ]);
    expect(message.usage).toMatchObject({ input_tokens: 120, output_tokens: 30, cache_read_input_tokens: 0 });
  });

  it("reports tool use even when the finish reason says stop", () => {
    const message = fromChatCompletion({
      ...base,
      choices: [{ finish_reason: "stop", message: { content: null, tool_calls: [{ id: "t1", type: "function", function: { name: "x", arguments: "{}" } }] } }],
    });

    expect(message.stop_reason).toBe("tool_use");
  });

  it("passes arguments that are not valid JSON on as an empty input, so the loop's validation answers the model", () => {
    const message = fromChatCompletion({
      ...base,
      choices: [{ finish_reason: "tool_calls", message: { content: null, tool_calls: [{ id: "t1", type: "function", function: { name: "x", arguments: "{oops" } }] } }],
    });

    expect(message.content).toEqual([{ type: "tool_use", id: "t1", name: "x", input: {} }]);
  });

  it.each([
    ["length", "max_tokens"],
    ["content_filter", "refusal"],
    ["stop", "end_turn"],
  ])("maps finish reason %s to %s", (finish, stop) => {
    const message = fromChatCompletion({ ...base, choices: [{ finish_reason: finish, message: { content: "Done" } }] });

    expect(message.stop_reason).toBe(stop);
  });

  it("returns no blocks for an empty reply and zero usage when none is given", () => {
    const message = fromChatCompletion({ id: "c1", model: "m", choices: [{ finish_reason: "stop", message: { content: "" } }] });

    expect(message.content).toEqual([]);
    expect(message.usage).toMatchObject({ input_tokens: 0, output_tokens: 0 });
  });

  it("throws on a reply with no choices", () => {
    expect(() => fromChatCompletion({ id: "c1", model: "m", choices: [] })).toThrow();
  });
});

describe("system prompt as text blocks", () => {
  it("joins Anthropic system blocks into one system message", () => {
    const out = toChatMessages([{ text: "Rule one." }, { text: "Rule two." }], []);

    expect(out).toEqual([{ role: "system", content: "Rule one.\n\nRule two." }]);
  });
});
