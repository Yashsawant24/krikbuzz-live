export async function askGemini(system: string, text: string): Promise<string> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('GEMINI_API_KEY is not set');
  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ parts: [{ text }] }] }),
    signal: AbortSignal.timeout(4000),
  });
  if (!res.ok) throw new Error(`Gemini returned ${res.status} for ${model}`);
  const data: any = await res.json();
  if (data.promptFeedback?.blockReason) return 'BLOCK';
  return (data.candidates?.[0]?.content?.parts ?? []).map((p: any) => p.text ?? '').join('').trim();
}
