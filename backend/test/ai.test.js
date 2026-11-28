const test = require("node:test");
const assert = require("node:assert/strict");
const { AIProviderError, generateAnswer } = require("../src/services/ai");

test("sends conversation context to Ollama and returns its response", async () => {
  let requestUrl;
  let requestBody;
  const answer = await generateAnswer({
    assistantName: "Mira",
    history: [{ role: "user", content: "Hello" }, { role: "assistant", content: "Hi!" }],
    content: "How are you?",
    fetchImpl: async (url, options) => {
      requestUrl = url;
      requestBody = JSON.parse(options.body);
      return { ok: true, json: async () => ({ message: { content: "Doing well." } }) };
    },
  });

  assert.equal(requestUrl, "http://127.0.0.1:11434/api/chat");
  assert.equal(requestBody.model, "qwen2.5:3b");
  assert.deepEqual(requestBody.messages.map((message) => message.role), ["system", "user", "assistant", "user"]);
  assert.equal(answer, "Doing well.");
});

test("explains how to fetch a missing local model", async () => {
  await assert.rejects(
    generateAnswer({
      assistantName: "Mira",
      history: [],
      content: "Hello",
      fetchImpl: async () => ({ ok: false, status: 404, json: async () => ({ error: "model not found" }) }),
    }),
    (error) => error instanceof AIProviderError && /ollama pull qwen2\.5:3b/.test(error.message),
  );
});

test("reports when Ollama cannot be reached", async () => {
  await assert.rejects(
    generateAnswer({
      assistantName: "Mira",
      history: [],
      content: "Hello",
      fetchImpl: async () => { throw new Error("connection refused"); },
    }),
    (error) => error instanceof AIProviderError && error.status === 503 && /Ollama is not reachable/.test(error.message),
  );
});
