import { afterEach, describe, expect, it, vi } from "vitest";
import { ModelApiError } from "@/lib/ai/errors";
import { nebiusTurn } from "@/lib/ai/nebius";

const CONFIG = { apiKey: "test-key", baseUrl: "https://api.example.test/v1/", model: "vendor/model", system: "Be helpful", tools: [], maxTokens: 1000 };

function reply(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

const COMPLETION = {
  id: "c1",
  model: "vendor/model",
  usage: { prompt_tokens: 10, completion_tokens: 5 },
  choices: [{ finish_reason: "tool_calls", message: { content: null, tool_calls: [{ id: "t1", type: "function", function: { name: "search_places", arguments: '{"query":"cafe"}' } }] } }],
};

afterEach(() => vi.unstubAllGlobals());

describe("nebiusTurn", () => {
  it("posts an OpenAI-style request with the key, model and token limit", async () => {
    // Arrange
    const fetchMock = vi.fn().mockResolvedValue(reply(COMPLETION));
    vi.stubGlobal("fetch", fetchMock);
    const hooks = { onToolUseStart: vi.fn(), onToolUseComplete: vi.fn() };

    // Act
    await nebiusTurn(CONFIG)([{ role: "user", content: "Plan" }], hooks, new AbortController().signal);

    // Assert
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.example.test/v1/chat/completions");
    expect(init.headers.Authorization).toBe("Bearer test-key");
    const body = JSON.parse(init.body);
    expect(body).toMatchObject({ model: "vendor/model", max_tokens: 1000, messages: [{ role: "system", content: "Be helpful" }, { role: "user", content: "Plan" }] });
    expect(body.tools).toBeUndefined();
  });

  it("reports every tool call to the hooks, so the shown steps follow real calls", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reply(COMPLETION)));
    const hooks = { onToolUseStart: vi.fn(), onToolUseComplete: vi.fn() };

    const message = await nebiusTurn(CONFIG)([{ role: "user", content: "Plan" }], hooks, new AbortController().signal);

    expect(hooks.onToolUseStart).toHaveBeenCalledWith("search_places");
    expect(hooks.onToolUseComplete).toHaveBeenCalledWith(expect.objectContaining({ id: "t1", input: { query: "cafe" } }));
    expect(message.stop_reason).toBe("tool_use");
  });

  it("sends tools with tool_choice auto when there are tools", async () => {
    const fetchMock = vi.fn().mockResolvedValue(reply(COMPLETION));
    vi.stubGlobal("fetch", fetchMock);
    const tools = [{ name: "search_places", description: "Find", input_schema: { type: "object" as const, properties: {} } }];

    await nebiusTurn({ ...CONFIG, tools })([{ role: "user", content: "Plan" }], { onToolUseStart: vi.fn(), onToolUseComplete: vi.fn() }, new AbortController().signal);

    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.tool_choice).toBe("auto");
    expect(body.tools[0].function.name).toBe("search_places");
  });

  it("throws a ModelApiError with the status when the API answers with an error", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reply({ error: "out of credits" }, 402)));

    const call = nebiusTurn(CONFIG)([{ role: "user", content: "Plan" }], { onToolUseStart: vi.fn(), onToolUseComplete: vi.fn() }, new AbortController().signal);

    await expect(call).rejects.toMatchObject({ name: "ModelApiError", status: 402 });
    await expect(call).rejects.toBeInstanceOf(ModelApiError);
  });

  it("throws a ModelApiError when the reply is not the expected shape", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reply({ nothing: true })));

    const call = nebiusTurn(CONFIG)([{ role: "user", content: "Plan" }], { onToolUseStart: vi.fn(), onToolUseComplete: vi.fn() }, new AbortController().signal);

    await expect(call).rejects.toBeInstanceOf(ModelApiError);
  });

  it("names the provider in errors and can send max_completion_tokens instead of max_tokens", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(reply(COMPLETION)).mockResolvedValueOnce(reply({}, 401));
    vi.stubGlobal("fetch", fetchMock);
    const turn = nebiusTurn({ ...CONFIG, label: "OpenAI", tokenLimitField: "max_completion_tokens" });
    const hooks = { onToolUseStart: vi.fn(), onToolUseComplete: vi.fn() };

    await turn([{ role: "user", content: "Plan" }], hooks, new AbortController().signal);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.max_completion_tokens).toBe(1000);
    expect(body.max_tokens).toBeUndefined();

    await expect(turn([{ role: "user", content: "Plan" }], hooks, new AbortController().signal)).rejects.toThrow("OpenAI API error 401");
  });

  it("passes the abort signal to fetch", async () => {
    const fetchMock = vi.fn().mockResolvedValue(reply(COMPLETION));
    vi.stubGlobal("fetch", fetchMock);
    const controller = new AbortController();

    await nebiusTurn(CONFIG)([{ role: "user", content: "Plan" }], { onToolUseStart: vi.fn(), onToolUseComplete: vi.fn() }, controller.signal);

    expect(fetchMock.mock.calls[0][1].signal).toBe(controller.signal);
  });
});
