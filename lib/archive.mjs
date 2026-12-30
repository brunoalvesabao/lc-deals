import { gzipSync } from 'node:zlib';

// Mesma projeção pública de lc_catalog_page. Não incluir credenciais ou dados de usuários.
export const columns = ['id','game_key','title','store','platform','category',
  'original_price','discount_price','discount_pct','currency','history_low','own_low',
  'is_lowest_ever','image_url','deal_url','expires_at','first_seen_at'];

export function archive(rows, meta, now = Date.now()) {
  const stores = [], steam = [], top = new Map();
  for (const row of rows) {
    if (row.expires_at && !(Date.parse(row.expires_at) > now)) continue;
    const info = meta.get(row.game_key);
    const item = columns.map(k => row[k]);
    item.push(info?.metascore ?? null, info?.waitlisted ?? null);
    const bulk = row.store === 'steam' && row.id.startsWith('steam:itad-');
    (bulk ? steam : stores).push(item);
    if (row.category === 'game_deal' && info?.waitlisted > 0) {
      if (!top.has(row.game_key)) top.set(row.game_key,[]);
      top.get(row.game_key).push(item);
    }
  }
  const preview = [...top.keys()].sort((a,b) => meta.get(b).waitlisted - meta.get(a).waitlisted || a.localeCompare(b))
    .slice(0,60).flatMap(key => top.get(key));
  if (!stores.length || !steam.length || !preview.length) throw new Error('Catálogo incompleto');
  return {stores, steam, preview};
}

export function* parts(rows, size = 25000) {
  for (let offset = 0; offset < rows.length; offset += size) {
    const values = rows.slice(offset,offset + size);
    yield { count: values.length, body: gzipSync(JSON.stringify(values),{level:6}) };
  }
}
