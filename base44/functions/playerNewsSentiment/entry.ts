import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { hfPost } from '../../shared/huggingFace.js';

// Real ESPN headlines are scored with a sentiment model; nothing is generated.
const NEWS_URL = 'https://site.api.espn.com/apis/site/v2/sports/football/nfl/news?limit=100';
const MODEL_PATH = '/hf-inference/models/cardiffnlp/twitter-roberta-base-sentiment-latest';

// Model returns [{label:'positive'|'neutral'|'negative', score}] per headline.
function headlineScore(entry) {
  const rows = Array.isArray(entry) ? entry : [entry];
  let value = 0;
  for (const row of rows) {
    if (!row) continue;
    const label = String(row.label || '').toLowerCase();
    const score = Number(row.score) || 0;
    if (label === 'positive' || label === 'label_2') value += score;
    else if (label === 'negative' || label === 'label_0') value -= score;
  }
  return value;
}

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const players = Array.isArray(body.players)
      ? body.players.filter((p) => p && p.id && p.name).slice(0, 12)
      : [];
    if (!players.length) return Response.json({ error: 'players is required' }, { status: 400 });

    // Map athlete id -> up to 3 real headlines from the league news feed.
    const byAthlete = new Map();
    try {
      const newsRes = await fetch(NEWS_URL, { signal: AbortSignal.timeout(10000) });
      if (newsRes.ok) {
        const news = await newsRes.json();
        for (const article of news.articles || []) {
          if (!article.headline) continue;
          for (const category of article.categories || []) {
            const athlete = category && category.athlete;
            if (!athlete || !athlete.id) continue;
            const id = String(athlete.id);
            const list = byAthlete.get(id) || [];
            if (list.length < 3 && !list.includes(article.headline)) list.push(article.headline);
            byAthlete.set(id, list);
          }
        }
      }
    } catch (e) {
      // Feed unavailable — fall through with no headlines rather than fail the call.
    }

    const texts = [];
    const textOwner = [];
    for (const player of players) {
      for (const headline of byAthlete.get(String(player.id)) || []) {
        if (texts.length >= 24) break;
        texts.push(headline.slice(0, 280));
        textOwner.push(String(player.id));
      }
    }

    if (!texts.length) {
      return Response.json({
        available: true,
        players: players.map((p) => ({ id: String(p.id), name: p.name, headlines: 0 }))
      });
    }

    let output;
    try {
      output = await hfPost(base44, MODEL_PATH, { inputs: texts });
    } catch (error) {
      return Response.json({ available: false, reason: error.message });
    }
    const sums = new Map();
    (Array.isArray(output) ? output : []).forEach((entry, index) => {
      const owner = textOwner[index];
      if (!owner) return;
      const current = sums.get(owner) || { total: 0, count: 0 };
      current.total += headlineScore(entry);
      current.count += 1;
      sums.set(owner, current);
    });

    const scored = players.map((player) => {
      const sum = sums.get(String(player.id));
      if (!sum || !sum.count) return { id: String(player.id), name: player.name, headlines: 0 };
      const score = Math.round((sum.total / sum.count) * 100) / 100;
      return {
        id: String(player.id),
        name: player.name,
        score,
        label: score >= 0.15 ? 'positive' : score <= -0.15 ? 'negative' : 'neutral',
        headlines: sum.count
      };
    });

    return Response.json({ available: true, players: scored });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}