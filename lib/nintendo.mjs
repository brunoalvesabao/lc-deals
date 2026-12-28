import { request } from './http.mjs';

const store = 'https://www.nintendo.com/pt-br/store/';
const fields = 'nsuid,title,urlKey,productImage,productImageSquare,platform,platformCode,price,eshopDetails,isOnlyDlc,dlcType,isUpgrade,trendingRank,popularityRank';
async function search(filters) {
  const params = new URLSearchParams({
    hitsPerPage: 1000, attributesToRetrieve: fields, attributesToHighlight: '[]',
    facetFilters: '["deals:Ofertas"]', numericFilters: JSON.stringify(filters),
  });
  return request('https://u3b6gr4ua3-dsn.algolia.net/1/indexes/store_game_pt_br/query', {
    method: 'POST',
    headers: {
      'X-Algolia-Application-Id': 'U3B6GR4UA3',
      // Chave pública de busca da vitrine brasileira.
      'X-Algolia-API-Key': process.env.ALGOLIA_KEY || 'a29c6927638bfd8cee23993e51e721c9',
    },
    body: JSON.stringify({ params: params.toString() }),
  });
}

// A busca permite consultar até mil resultados. Divide faixas lotadas
// em intervalos sem sobreposição, inclusive quando o total é estimado.
export async function catalog(query = search) {
  const items = new Map();
  async function read(min, max, depth = 0, fixed = []) {
    const field = fixed.length ? 'regPrice' : 'finalPrice';
    const filters = [...fixed];
    if (min != null) filters.push('price.' + field + ' >= ' + min);
    if (max != null) filters.push('price.' + field + ' < ' + max);
    const { hits, nbHits } = await query(filters);
    if (!Array.isArray(hits) || !Number.isInteger(nbHits)) throw new Error('Resposta inválida da busca Nintendo');
    if (hits.length < nbHits || hits.length >= 1000) {
      const prices = hits.map(h => h.price?.[field]).filter(Number.isFinite).sort((a,b) => a-b);
      let split = prices[Math.floor(prices.length / 2)];
      if (split === prices[0]) split = prices.find(p => p > split) ?? (min == null || min < split ? split : Math.round((split + 0.01) * 100) / 100);
      // Milhares de títulos podem custar exatamente R$ 11,99.
      if (!fixed.length && min != null && max != null && Math.round((max - min) * 100) <= 1)
        return read(null, null, depth + 1, filters);
      if (!Number.isFinite(split) || (min != null && split <= min) || (max != null && split >= max) || depth >= 20)
        throw new Error('Busca Nintendo truncada na faixa ' + filters.join(', '));
      await read(min, split, depth + 1, fixed);
      await read(split, max, depth + 1, fixed);
      return;
    }
    for (const h of hits) if (h.nsuid) items.set(String(h.nsuid), h);
  }
  await read(null, null);
  if (!items.size) throw new Error('Catálogo Nintendo vazio');
  return items;
}

export function parseGrid(html) {
  const match = html.match(/<script[^>]*\bid=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i);
  const grid = match && JSON.parse(match[1]).props?.pageProps?.page?.content?.merchandisedGrid;
  const games = Array.isArray(grid) && grid.filter(h => h?.nsuid && h.name && h.urlKey);
  if (!games?.length) throw new Error('Vitrine Nintendo sem produtos');
  return games;
}

async function grid(path) {
  return parseGrid(await request(store + path, { headers: { 'Accept-Language': 'pt-BR' } }, 3, 'text'));
}

function money(raw) {
  if (raw == null || raw === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export function product(h, live, bestseller, now = Date.now()) {
  const title = (h.title || h.name || '').trim();
  const platform = String(h.platform || h.platformCode || h.urlKey);
  if (!title || !h.urlKey || !/switch/i.test(platform) || !/^\d+$/.test(h.nsuid)) return null;
  const es = h.eshopDetails || {};
  const pr = h.prices || h.price || {};
  if (live && live.sales_status !== 'onsale' && live.sales_status !== 'preorder') return null;
  const currency = live ? live.regular_price?.currency : es.currency || pr.currency;
  if (currency !== 'BRL' || (live?.discount_price && live.discount_price.currency !== 'BRL')) return null;
  const regular = money(live ? live.regular_price?.raw_value : es.regularPrice ?? pr.regPrice ?? pr.regularPrice);
  if (regular == null) return null;
  let sale = money(live ? live.discount_price?.raw_value : es.discountPrice ?? pr.finalPrice);
  const end = live ? live.discount_price?.end_datetime : es.discountPriceEnd;
  const start = live ? live.discount_price?.start_datetime : es.discountPriceStart;
  if ((end && !(Date.parse(end) > now)) || (start && Date.parse(start) > now)) sale = null;
  const deal = sale != null && sale < regular;
  if (!deal && !bestseller) return null;
  const dlc = h.isOnlyDlc || h.isUpgrade || (h.dlcType && h.dlcType !== 'ROM Bundle');
  const asset = value => typeof value === 'string' ? value : value?.publicId || value?.url;
  const image = asset(h.productImageSquare) || asset(h.productImage);
  return {
    id: 'nintendo:' + h.nsuid, title, store: 'nintendo',
    platform: /switch[ _-]*2/i.test(platform) ? 'switch2' : 'switch',
    category: dlc ? 'dlc' : deal ? 'game_deal' : 'bestseller',
    original_price: regular, discount_price: deal ? sale : regular,
    expires_at: deal && end ? end : null,
    image_url: image ? (image.startsWith('https://') ? image : 'https://assets.nintendo.com/image/upload/f_auto/q_auto/c_scale,w_480/' + image)
      : null,
    deal_url: store + 'products/' + encodeURIComponent(h.urlKey) + '/',
  };
}

export async function nintendoCatalog() {
  const [items, sales, sellers] = await Promise.all([catalog(), grid('sales-and-deals/'), grid('games/best-sellers/')]);
  console.log(`Nintendo BR: ${items.size} NSUIDs em promoção, ${sales.length} destaques, ${sellers.length} mais vendidos`);
  const ids = list => [...new Set(list.map(h => String(h.nsuid)))];
  const featured = ids(sales), best = ids(sellers);
  for (const h of [...sales, ...sellers]) {
    const id = String(h.nsuid);
    if (!items.has(id)) items.set(id, h);
    else if (h.productImageSquare) items.get(id).productImageSquare = h.productImageSquare;
  }
  // Confirma preços na eShop, incluindo os jogos sem desconto da lista de vendas.
  const prices = new Map();
  const keys = [...items.keys()];
  for (let i = 0; i < keys.length; i += 50) {
    const batch = keys.slice(i, i + 50);
    const data = await request('https://api.ec.nintendo.com/v1/price?country=BR&lang=pt&ids=' + batch.join(','));
    if (data.country !== 'BR' || !data.prices?.length) throw new Error('Lote de preços Nintendo BR inválido');
    for (const p of data.prices) prices.set(String(p.title_id), p);
  }
  const rows = [];
  const trend = {};
  for (const [id, h] of items) {
    const row = product(h, prices.get(id), best.includes(id));
    if (!row) continue;
    rows.push(row);
    const rank = Number(h.trendingRank) > 0 ? Number(h.trendingRank) : Number(h.popularityRank);
    if (rank > 0 && rank <= 1000) trend[id] = rank;
  }
  console.log(`Nintendo BR: ${prices.size} preços conferidos, ${rows.length} itens válidos`);
  if (!rows.some(r => r.category === 'game_deal') || !rows.some(r => best.includes(r.id.slice(9))))
    throw new Error('Catálogo Nintendo incompleto');
  return { rows, ranks: { featured, best, trend } };
}
