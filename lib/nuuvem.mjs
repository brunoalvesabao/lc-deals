import { parseDocument } from 'htmlparser2';
import { selectAll, selectOne } from 'css-select';
import { textContent } from 'domutils';
import { request } from './http.mjs';

const store = 'https://www.nuuvem.com';
export function parseListing(html) {
  const doc = parseDocument(html);
  const cards = [];
  for (const link of selectAll('.products-items a[href]:has(article.game-card.product__available)', doc)) {
    const href = new URL(link.attribs.href, store);
    if (href.origin !== store || !href.pathname.startsWith('/br-pt/item/')) continue;
    const title = link.attribs.title || textContent(selectOne('h3', link) || []).trim();
    // O valor nominal faz parte do título. O preço da loja vem em centavos.
    const price = selectOne('.product-price[data-price]', link);
    if (!price || !textContent(price).includes('R$')) continue;
    const cents = JSON.parse(price.attribs['data-price']).v;
    if (!Number.isInteger(cents) || cents <= 0) continue;
    cards.push({ title, href: href.href, prices: ['R$ ' + (cents / 100).toFixed(2)], img: selectOne('img', link)?.attribs.src });
  }
  const next = new URL(selectOne('a[rel=next]', doc)?.attribs.href || '/', store);
  return { cards, next: next.origin === store && next.pathname.startsWith('/br-pt/catalog/page/') ? next.href : null };
}

export async function nuuvemCards() {
  const result = [];
  const visited = new Set();
  for (const term of ['gift card', 'cartão presente', 'playstation store', 'nintendo eshop', 'xbox live', 'steam wallet']) {
    let url = store + '/br-pt/catalog/search/' + encodeURIComponent(term);
    for (let i = 0; url && !visited.has(url) && i < 20; i++) {
      visited.add(url);
      const { cards, next } = parseListing(await request(url, { headers: { 'Accept-Language': 'pt-BR' } }, 3, 'text'));
      if (!cards.length && !i && term === 'gift card') throw new Error('Nuuvem sem cartões com preço BRL em ' + url);
      result.push(...cards);
      url = next;
    }
  }
  return result;
}
