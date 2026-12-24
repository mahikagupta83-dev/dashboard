// Claude writes the daily brief and sorts emailed-in notes. Optional: without ANTHROPIC_API_KEY
// the dashboard uses simple built-in wording instead.
export function claudeConfigured() {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

export async function askClaude(system: string, prompt: string, maxTokens = 1200, model?: string): Promise<string | null> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return null;
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: model || process.env.CLAUDE_MODEL || "claude-sonnet-5-5",
      max_tokens: maxTokens,
      system,
      messages: [{ role: "user", content: prompt }],
    }),
    cache: "no-store",
  });
  if (!res.ok) return null;
  const j = await res.json();
  return (j.content ?? []).map((c: any) => c.text ?? "").join("").trim() || null;
}

/** Ask Claude about a photo (a JPEG data URL made on the phone). Same key as above; null without it. */
export async function askClaudeImage(system: string, prompt: string, jpegDataUrl: string, maxTokens = 300, model = "claude-haiku-5-5"): Promise<string | null> {
  const key = process.env.ANTHROPIC_API_KEY;
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(jpegDataUrl);
  if (!key || !m) return null;
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model,
      max_tokens: maxTokens,
      system,
      messages: [{ role: "user", content: [
        { type: "image", source: { type: "base64", media_type: "image/jpeg", data: m[1] } },
        { type: "text", text: prompt },
      ] }],
    }),
    cache: "no-store",
  });
  if (!res.ok) return null;
  const j = await res.json();
  return (j.content ?? []).map((c: any) => c.text ?? "").join("").trim() || null;
}
