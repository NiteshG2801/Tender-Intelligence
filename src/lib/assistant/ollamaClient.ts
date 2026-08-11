const BASE_URL = process.env.OLLAMA_BASE_URL ?? 'http://localhost:11434';
const MODEL = process.env.OLLAMA_MODEL ?? 'llama3.2:3b';

export class OllamaUnavailableError extends Error {}

/**
 * Calls the self-hosted Ollama runtime (no external API key, nothing leaves
 * this machine). Throws OllamaUnavailableError on any connection/model
 * failure so callers can show a clear "AI Assistant isn't available right
 * now" message instead of a raw fetch error or -- worse -- silently
 * fabricating an answer.
 */
export async function generateCompletion(prompt: string): Promise<string> {
  let res: Response;
  try {
    res = await fetch(`${BASE_URL}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: MODEL, prompt, stream: false, options: { temperature: 0.1 } }),
      signal: AbortSignal.timeout(60_000)
    });
  } catch (err) {
    throw new OllamaUnavailableError(`Could not reach the local Ollama service at ${BASE_URL}: ${err instanceof Error ? err.message : String(err)}`);
  }

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new OllamaUnavailableError(`Ollama returned ${res.status}: ${body || 'no details'}. Has "${MODEL}" been pulled yet?`);
  }

  const data = (await res.json()) as { response?: string };
  if (!data.response) {
    throw new OllamaUnavailableError('Ollama returned an empty response.');
  }
  return data.response.trim();
}
