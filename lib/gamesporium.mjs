import { parseDocument } from 'htmlparser2';
import { selectAll, selectOne } from 'css-select';
import { textContent } from 'domutils';
import { request } from './http.mjs';

const origin = 'https://gamesporium.com';
const path = '/collections/discounts';

// A moeda do tema pode ser EUR. Os preços publicados para o Brasil
// ficam dentro da variante BR, nos campos local_* (já em reais).
export function readDiscounts(html) {
  const doc = parseDocument(html);
  const cards = selectAll('.product-card-item', doc);
  if (!cards.length) throw new Error('Vitrine vazia da Gamesporium');
  const rows = [];
  for (const card of cards) {
    const script = selectOne('script[data-variant-json]', card);
    const link = selectOne('a.product-title', card);
    if (!script || !link) throw new Error('Produto incompleto da Gamesporium');
    const br = JSON.parse(textContent(script)).find(v => v.title === 'BR');
    if (!br || !br.discount_percent) continue;
    if (br.local_currency !== 'BRL' || !Number.isSafeInteger(br.id) ||
        !(br.local_discounted_price > 0 && br.local_discounted_price < br.local_price))
      throw new Error('Desconto brasileiro inválido na Gamesporium');
    const url = new URL(link.attribs.href, origin);
    if (url.origin !== origin || !url.pathname.includes('/products/')) throw new Error('Produto inválido');
    url.searchParams.set('variant', br.id);
    const img = selectOne('img.product-image', card)?.attribs;
    rows.push({
      id: 'gamesporium:br-' + br.id, store: 'gamesporium', platform: 'pc',
      title: textContent(link).trim(), category: selectOne('.product-type-labels__item--dlc', card) ? 'dlc' : 'game_deal',
      original_price: br.local_price, discount_price: br.local_discounted_price,
      discount_pct: Math.round(br.discount_percent), deal_url: url.href,
      image_url: img ? new URL(img['data-original'] || img.src, origin).href : null,
    });
  }
  const next = selectOne('link[rel=next]', doc)?.attribs.href;
  return { rows, next: next && new URL(next, origin) };
}

async function availableVariants(read) {
  const available = new Set(), seen = new Set();
  for (let i = 1; ; i++) {
    const { products } = await read(origin + path + '/products.json?limit=250&page=' + i);
    const before = seen.size;
    for (const item of products) {
      seen.add(item.id);
      for (const v of item.variants) if (v.title === 'BR' && v.available) available.add(v.id);
    }
    if (products.length < 250) return available;
    if (seen.size === before) throw new Error('Paginação de estoque interrompida');
  }
}

export async function gamesporium(read = url => request(url, {}, 3, 'text'), inventory = request) {
  const available = await availableVariants(inventory);
  let page = new URL(path, origin);
  const seen = new Set(), products = new Map();
  while (page) {
    if (page.origin !== origin || page.pathname !== path || seen.has(page.href))
      throw new Error('Paginação inválida na Gamesporium');
    seen.add(page.href);
    const { rows, next } = readDiscounts(await read(page.href));
    for (const r of rows) if (available.has(Number(r.id.split('-').pop()))) products.set(r.id, r);
    page = next;
  }
  if (!products.size) throw new Error('Nenhum desconto em reais na Gamesporium');
  return [...products.values()];
}
