import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { hfPost, cosineSimilarity } from '../../shared/huggingFace.js';

// Embeddings over real roster numbers, so the closest wire replacement is
// matched on role/usage profile rather than name.
const MODEL_PATH = '/hf-inference/models/BAAI/bge-small-en-v1.5/pipeline/feature-extraction';

function describe(player) {
  const bits = [String(player.name || '')];
  if (player.position) bits.push(`plays ${player.position}`);
  if (player.weeklyProj != null) bits.push(`projected ${player.weeklyProj} points this week`);
  if (player.seasonProj != null) bits.push(`${player.seasonProj} points rest of season`);
  if (player.percentOwned != null) bits.push(`rostered in ${player.percentOwned} percent of leagues`);
  if (player.injuryStatus && player.injuryStatus !== 'ACTIVE') bits.push(`injury status ${player.injuryStatus}`);
  return bits.filter(Boolean).join(', ');
}

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const needs = Array.isArray(body.needs)
      ? body.needs.filter((n) => n && n.name).slice(0, 2)
      : [];
    const candidates = Array.isArray(body.candidates)
      ? body.candidates.filter((c) => c && c.name).slice(0, 30)
      : [];
    if (!needs.length || !candidates.length) {
      return Response.json({ error: 'needs and candidates are required' }, { status: 400 });
    }

    const texts = [...needs.map(describe), ...candidates.map(describe)];
    let output;
    try {
      output = await hfPost(base44, MODEL_PATH, { inputs: texts });
    } catch (error) {
      return Response.json({ available: false, reason: error.message });
    }
    const vectors = Array.isArray(output) ? output : [];
    if (vectors.length !== texts.length) {
      return Response.json({ available: false, reason: 'Embedding model returned an unexpected shape' });
    }

    const needVectors = vectors.slice(0, needs.length);
    const candidateVectors = vectors.slice(needs.length);

    const results = needs.map((need, needIndex) => {
      const matches = candidates
        .map((candidate, index) => ({
          id: candidate.id,
          name: candidate.name,
          position: candidate.position,
          weeklyProj: candidate.weeklyProj,
          seasonProj: candidate.seasonProj,
          percentOwned: candidate.percentOwned,
          similarity: Math.round(cosineSimilarity(needVectors[needIndex], candidateVectors[index]) * 100)
        }))
        .sort((a, b) => b.similarity - a.similarity)
        .slice(0, 3);
      return { need: need.name, position: need.position || '', matches };
    });

    return Response.json({ available: true, results });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}