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
  return assets?.boxart || assets?.banner600 || assets?.banner400 || assets?.banner300 || assets?.banner145 || null;
}

// Em promoções sazonais a Steam ultrapassa 750 páginas. Antecipa um número
// limitado de consultas, consumindo somente os offsets confirmados pela API.
export function prefetchPages(read, {size = 200, window = 8, interval = 500} = {}) {
  const pending = new Map();
  let nextStart = 0, last = Infinity;
  function schedule(id, offset) {
    const start = Math.max(Date.now(), nextStart);
    nextStart = start + interval;
    const promise = new Promise(resolve => setTimeout(resolve, start - Date.now()))
      .then(async () => {
        if (offset > last) return;
        const page = await read(id, offset);
        if (page.hasMore === false) last = Math.min(last, offset);
        return { page };
      }).catch(error => ({ error }));
    pending.set(offset, promise);
  }
  return async (id, offset) => {
    for (const pos of pending.keys()) if (pos < offset || (pos - offset) % size) pending.delete(pos);
    for (let i = 0; i < window; i++) {
      const pos = offset + i * size;
      if (pos <= last && !pending.has(pos)) schedule(id, pos);
    }
    const result = await pending.get(offset);
    pending.delete(offset);
    if (!result) throw new Error('Fim da paginação inconsistente');
    if (result.error) throw result.error;
    return result.page;
  };
}

// Preserva a arte vertical, categoria e histórico da mesma edição. As opções
// de plataforma distintas, inclusive Steam e Mac, mantêm seus próprios IDs.
export function addArtwork(rows, regional) {
  const key = title => title.normalize('NFC').replace(/[™®©]/g,'').replace(/\s+\(Steam\)$/i,'').trim().toLowerCase();
  const byTitle = new Map();
  for (const r of regional) {
    const k = key(r.title);
    byTitle.set(k,byTitle.has(k) ? null : r);
  }
  const matches = new Map();
  for (const row of rows) matches.set(key(row.title),(matches.get(key(row.title)) || 0) + 1);
  return rows.map(r=>{
    const item = byTitle.get(key(r.title));
    if (!item || matches.get(key(r.title)) !== 1) return r;
    return {...r, id:item.id, image_url:item.image_url || r.image_url,
      category:r.discount_price === 0 ? 'free_game' : item.category === 'dlc' ? 'dlc' : r.category, history_low:item.history_low};
  });
}
