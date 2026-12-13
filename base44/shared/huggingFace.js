// Shared Hugging Face Inference Providers client. Both sentiment scoring and
// player-similarity embeddings go through here so the connector call and
// error handling live in one place.

export const HF_BASE = 'https://router.huggingface.co';

export async function hfPost(base44, path, body, timeoutMs = 25000) {
  const { accessToken } = await base44.asServiceRole.connectors.getConnection('hugging_face');
  if (!accessToken) throw new Error('Hugging Face is not connected for this app.');

  const res = await fetch(`${HF_BASE}${path}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs)
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`Hugging Face returned ${res.status}${detail ? `: ${detail.slice(0, 160)}` : ''}`);
  }

  return res.json();
}

export function cosineSimilarity(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  return normA && normB ? dot / Math.sqrt(normA * normB) : 0;
}