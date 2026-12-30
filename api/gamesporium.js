import { gamesporium } from '../lib/gamesporium.mjs';
import { gameKey } from '../lib/game.mjs';

// Só consulta a coleção pública de descontos e o estoque brasileiro.
// Em falhas, a interface mantém o catálogo já carregado.
export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).end();
  const signal = AbortSignal.timeout(18000);
  const read = async (url, type) => {
    const page = await fetch(url, {signal, headers:{'Accept-Language':'pt-BR'}});
    if (!page.ok) throw new Error('HTTP ' + page.status);
    return page[type]();
  };
  try {
    const rows = await gamesporium(url=>read(url,'text'), url=>read(url,'json'));
    const items = rows.map(row=>({...row, game_key:gameKey(row.title), currency:'BRL'}));
    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=900');
    return res.status(200).json({time:Date.now(),items});
  } catch (e) {
    console.warn('Vitrine Gamesporium indisponível', e.message);
    res.setHeader('Cache-Control','public, max-age=30, s-maxage=300');
    return res.status(204).end();
  }
}
