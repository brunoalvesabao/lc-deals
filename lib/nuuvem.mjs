import { parseDocument } from 'htmlparser2';
import { selectAll, selectOne } from 'css-select';
import { textContent } from 'domutils';
import { request } from './http.mjs';

const store = 'https://www.nuuvem.com';
const catalog = store + '/lp/pt/gift-cards/';
const clean = s => s.replace(/\s+/g, ' ').trim();

export function parseCards(html, url) {
  const doc = parseDocument(html);
  const brand = clean(textContent(selectOne('h1', doc) || []));
  const image = selectOne('.product-cover img, img.game-cover', doc)?.attribs.src;
  const tabs = new Map(selectAll('a.w-tab-link[data-w-tab]', doc).map(a => [a.attribs['data-w-tab'], clean(textContent(a))]));
  const rows = [];
  for (const option of selectAll('a[data-button-group-url][data-button-group-value]', doc)) {
    // Apenas o SKU é usado. O link do cliente abre a vitrine, sem mexer no carrinho.
    const sku = new URL(option.attribs['data-button-group-url'], url).searchParams.get('skus');
    const label = clean(option.attribs['data-button-group-value']);
    if (!brand || !/^\d+$/.test(sku) || !/^R\$\s*[\d.]+,\d\d$/.test(label)) throw new Error('Opção inválida em ' + url);
    let parent = option.parent;
    while (parent && !parent.attribs?.['data-w-tab']) parent = parent.parent;
    const plan = tabs.get(parent?.attribs?.['data-w-tab']);
    const details = clean(textContent(option)).replace(label, '').trim();
    const price = Number(label.replace(/[^\d,]/g, '').replace(',', '.'));
    const title = ['Gift Card', brand, plan, details, label].filter(Boolean).join(' ');
    rows.push({
      id: 'nuuvem:gift-' + new URL(url).pathname.split('/').pop().replace('.html', '') + '-' + sku, store: 'nuuvem', title, category: 'gift_card',
      platform: /xbox/i.test(brand) ? 'xbox' : /playstation/i.test(brand) ? 'ps'
        : /nintendo/i.test(brand) ? 'switch' : /battle\.net|ea app|valorant|league of legends|geforce/i.test(brand) ? 'pc' : 'giftcard',
      original_price: price, discount_price: price, deal_url: url,
      image_url: image ? new URL(image, url).href : null,
    });
  }
  if (!rows.length) throw new Error('Sem preços em ' + url);
  return rows;
}

export async function nuuvemCards(read = url => request(url, {}, 3, 'text')) {
  const doc = parseDocument(await read(catalog));
  const links = new Set(selectAll('a[href]', doc).map(a => new URL(a.attribs.href, catalog))
    .filter(u => u.origin === store && /^\/lp\/pt\/gift-cards\/(?!index\.)[\w-]+\.html$/.test(u.pathname))
    .map(u => u.origin + u.pathname));
  for (const name of ['nintendo','playstation','xbox']) {
    if (!links.has(catalog + 'gift-card-' + name + '.html')) throw new Error('Vitrine incompleta da Nuuvem');
  }
  const cards = new Map();
  for (const url of links) {
    for (const row of parseCards(await read(url), url)) cards.set(row.id, row);
  }
  return [...cards.values()];
}
