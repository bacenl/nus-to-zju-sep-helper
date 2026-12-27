// Lets Ask AI use a service other than OpenAI. The chat speaks OpenAI's
// Responses format. Most other services speak the older Chat Completions one,
// so requests and answers are translated here. The local server, the public relay
// and the page itself all use it.

export function toCompletions({ model, instructions, input, tools }) {
  const messages = [{ role: "system", content: instructions }];
  // A spoken answer, its reasoning and its lookups are one message there.
  const assistant = () => {
    if (messages.at(-1).role !== "assistant")
      messages.push({ role: "assistant", content: "" });
    return messages.at(-1);
  };
  for (const x of input) {
    if (x.type === "message" && x.role === "assistant")
      assistant().content += x.content.map((c) => c.text || "").join("");
    else if (x.type === "message")
      messages.push({ role: "user", content: x.content });
    // Some services insist on getting their own reasoning back.
    else if (x.type === "reasoning" && x.text)
      assistant().reasoning_content = x.text;
    else if (x.type === "function_call")
      (assistant().tool_calls ??= []).push({
        id: x.call_id,
        type: "function",
        function: { name: x.name, arguments: x.arguments },
      });
    else if (x.type === "function_call_output")
      messages.push({
        role: "tool",
        tool_call_id: x.call_id,
        content: x.output,
      });
  }
  return {
    model,
    messages,
    stream: true,
    tools: tools.map(({ name, description, parameters }) => ({
      type: "function",
      function: { name, description, parameters },
    })),
  };
}

// Turns the streamed answer back into the events the chat reads.
export async function* fromCompletions(body) {
  const decoder = new TextDecoder(),
    calls = [];
  let usage = null;
  let buffer = "",
    text = "",
    reasoning = "",
    finished = false;
  for await (const part of body) {
    buffer += decoder.decode(part, { stream: true });
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop();
    for (const line of lines) {
      const data = line.startsWith("data:") && line.slice(5).trim();
      if (!data || data === "[DONE]") continue;
      const chunk = JSON.parse(data);
      if (chunk.error) {
        yield { type: "error", code: "service_error" };
        return;
      }
      if (chunk.usage) usage = chunk.usage;
      const choice = chunk.choices?.[0];
      if (!choice) continue;
      const delta = choice.delta || {};
      if (delta.reasoning_content) reasoning += delta.reasoning_content;
      if (delta.content) {
        text += delta.content;
        yield { type: "response.output_text.delta", delta: delta.content };
      }
      for (const [n, call] of (delta.tool_calls || []).entries()) {
        const kept = (calls[call.index ?? n] ??= {
          type: "function_call",
          call_id: "",
          name: "",
          arguments: "",
        });
        if (call.id) kept.call_id = call.id;
        if (call.function?.name) kept.name = call.function.name;
        kept.arguments += call.function?.arguments || "";
      }
      if (["stop", "tool_calls"].includes(choice.finish_reason))
        finished = true;
    }
  }
  // Without a finish the answer was cut off, and the chat says so.
  if (!finished) return;
  const items = [
    reasoning && { type: "reasoning", text: reasoning },
    text && {
      type: "message",
      role: "assistant",
      content: [{ type: "output_text", text }],
    },
    ...calls,
  ].filter(Boolean);
  for (const item of items) yield { type: "response.output_item.done", item };
  yield { type: "response.completed", response: usage ? { usage } : {} };
}
