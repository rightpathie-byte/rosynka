// A fake Workers AI: answers with the prepared steps, one per call, as the real one streams them.
export type Step = { calls: { name: string; args?: Record<string, unknown> }[] } | { text: string } | { broken: true };

export interface FakeAi {
  /** The next answers; the last one is repeated when they run out. */
  steps: Step[];
  /** What the model was asked. */
  asked: { model: string; input: { messages: { role: string; content: string | null }[]; tool_choice?: string } }[];
  /** Tokens it says it has used. */
  usage: [number, number] | null;
  binding: Ai;
}

export const final = (text: string, o: { products?: string[]; variants?: string[]; status?: string } = {}): Step => ({
  text: JSON.stringify({ product_ids: o.products ?? [], variant_ids: o.variants ?? [], status: o.status ?? "answered", text }),
});

export function fakeAi(...steps: Step[]): FakeAi {
  const fake: FakeAi = {
    steps,
    asked: [],
    usage: [2500, 400],
    binding: {
      run: async (model: string, input: FakeAi["asked"][number]["input"]) => {
        fake.asked.push({ model, input: structuredClone(input) });
        const step = fake.steps.length > 1 ? fake.steps.shift()! : fake.steps[0];
        if (!step) throw new Error("the fake model has nothing to say");
        const chunks: unknown[] = [];
        const delta = (d: unknown) => chunks.push({ choices: [{ delta: d }] });
        if ("text" in step) for (let i = 0; i < step.text.length; i += 7) delta({ content: step.text.slice(i, i + 7) });
        else if ("calls" in step)
          step.calls.forEach((c, index) => {
            delta({ tool_calls: [{ index, id: `call_${index}`, function: { name: c.name, arguments: "" } }] });
            delta({ tool_calls: [{ index, function: { arguments: JSON.stringify(c.args ?? {}) } }] });
          });
        else {
          delta({ content: '{"product_ids":[],"variant_ids":[],"status":"answered","text":"Почну. ' });
          chunks.push({ error: { message: "overloaded" } });
        }
        if (fake.usage) chunks.push({ choices: [], usage: { prompt_tokens: fake.usage[0], completion_tokens: fake.usage[1] } });
        const bytes = new TextEncoder().encode(chunks.map((c) => `data: ${JSON.stringify(c)}\n\n`).join("") + "data: [DONE]\n\n");
        // Pieces cut anywhere, even inside a letter.
        return new ReadableStream({
          start(controller) {
            for (let i = 0; i < bytes.length; i += 61) controller.enqueue(bytes.slice(i, i + 61));
            controller.close();
          },
        });
      },
    } as unknown as Ai,
  };
  return fake;
}
