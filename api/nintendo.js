import { parseGrid, product } from '../lib/nintendo.mjs';
import { gameKey, pct } from '../lib/game.mjs';

const paths = new Map([['best', 'games/best-sellers/'], ['featured', 'sales-and-deals/']]);

export function storefront(html, tab, now = Date.now()) {
  const items = new Map();
  for (const game of parseGrid(html)) {
    const row = product(game, null, tab === 'best', now);
    if (!row || items.has(row.id)) continue;
    items.set(row.id, {
      ...row, game_key: gameKey(row.title), currency: 'BRL',
      discount_pct: pct(row.original_price, row.discount_price),
    });
  }
  if (!items.size) throw new Error('Vitrine Nintendo indisponível');
  return {tab, time: now, items: [...items.values()]};
}

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).end();
  const tab = req.query?.tab;
  if (!paths.has(tab)) return res.status(400).end();
  try {
    const page = await fetch('https://www.nintendo.com/pt-br/store/' + paths.get(tab), {
      headers: {'Accept-Language': 'pt-BR'}, signal: AbortSignal.timeout(7000),
    });
    if (!page.ok) return res.status(503).end();
    const result = storefront(await page.text(), tab);
    res.setHeader('Cache-Control', 'public, max-age=30, s-maxage=300');
    return res.status(200).json(result);
  } catch {
    return res.status(503).end();
  }
}
