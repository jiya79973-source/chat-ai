class AIProviderError extends Error {
  constructor(message, status = 503) {
    super(message);
    this.name = "AIProviderError";
    this.status = status;
  }
}

async function generateAnswer({ assistantName, history, content, fetchImpl = fetch }) {
  const baseUrl = (process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434").replace(/\/+$/, "");
  const model = process.env.OLLAMA_MODEL || "qwen2.5:3b";
  let response;

  try {
    response = await fetchImpl(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        stream: false,
        messages: [
          { role: "system", content: `You are ${assistantName}, a thoughtful, helpful AI assistant. Be clear, warm, and concise.` },
          ...history.map(({ role, content: text }) => ({ role, content: text })),
          { role: "user", content },
        ],
        options: { num_predict: 1200 },
      }),
      signal: AbortSignal.timeout(120_000),
    });
  } catch (error) {
    if (error.name === "TimeoutError" || error.name === "AbortError") {
      throw new AIProviderError("The local AI model took too long to respond. Please try again.", 504);
    }
    throw new AIProviderError("Ollama is not reachable. Start Ollama and try again.", 503);
  }

  let result;
  try {
    result = await response.json();
  } catch {
    throw new AIProviderError("Ollama returned an unreadable response.", 502);
  }

  if (!response.ok) {
    if (response.status === 404 || /model .* not found/i.test(result.error || "")) {
      throw new AIProviderError(`The local model is missing. Run: ollama pull ${model}`, 503);
    }
    throw new AIProviderError("The local AI model could not complete your request.", 502);
  }

  const answer = result.message?.content?.trim();
  if (!answer) throw new AIProviderError("The local AI model returned an empty response.", 502);
  return answer;
}

module.exports = { AIProviderError, generateAnswer };
