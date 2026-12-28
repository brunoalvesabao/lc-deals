// IDs de /service/shops/v1?country=BR. Nunca usar uma loja diferente
// como substituta quando o catálogo solicitado estiver indisponível.
export const shops = [
  ['steam', 61, /^steam$/i],
  ['epic', 16, /epic/i],
  ['nuuvem', 50, /nuuvem/i],
  ['humble', 37, /humble/i],
  ['gamebillet', 20, /gamebillet/i],
  ['playsum', 70, /playsum/i],
  ['greenmangaming', 36, /green\s*man\s*gaming/i],
  ['gamersgate', 24, /gamersgate/i],
  ['gamesporium', 76, /gamesporium/i],
  ['fanatical', 6, /fanatical/i],
].map(([key, id, match]) => ({ key, id, match }));

export async function* offers(shop, getPage) {
  let offset = 0;
  const seen = new Set();
  for (;;) {
    const page = await getPage(shop.id, offset);
    if (!Array.isArray(page.list) || typeof page.hasMore !== 'boolean')
      throw new Error('Resposta inválida de ' + shop.key);
    const before = seen.size;
    for (const g of page.list) {
      if (!g.id || !g.deal?.shop || Number(g.deal.shop.id) !== shop.id)
        throw new Error('Produto sem identificação ou de outra loja em ' + shop.key);
      if (seen.has(g.id)) continue;
      seen.add(g.id);
      yield g;
    }
    if (!page.hasMore) break;
    const next = Number(page.nextOffset ?? offset + page.list.length);
    if (seen.size === before || !Number.isSafeInteger(next) || next <= offset)
      throw new Error('Paginação interrompida em ' + shop.key + ' no item ' + offset);
    offset = next;
  }
}

export function artwork(assets = {}) {
  return assets?.boxart || assets?.banner600 || assets?.banner400 || assets?.banner300 || null;
}
