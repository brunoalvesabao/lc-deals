import { parseDocument } from 'htmlparser2';
import { selectAll, selectOne } from 'css-select';
import { textContent } from 'domutils';
import { setTimeout as sleep } from 'node:timers/promises';
import { request } from './http.mjs';

const origin = 'https://www.gamersgate.com';
const base = origin + '/pt/offers/';
function price(card, selector) {
  const el = selectOne(selector,card);
  const match = el && textContent(el).trim().match(/^R\$\s*(\d+)[.,](\d\d)$/);
  if (!match) throw new Error('Preço fora do formato BRL na GamersGate');
  return Number(match[1] + '.' + match[2]);
}

export function parseOffers(html) {
  const doc = parseDocument(html);
  const cards = selectAll('.catalog-item[data-id]',doc);
  if (!cards.length) throw new Error('Vitrine GamersGate indisponível');
  const last = Math.max(1, ...selectAll('a[data-page]',doc).map(a=>Number(a.attribs['data-page'])));
  if (!Number.isSafeInteger(last)) throw new Error('Paginação inválida na GamersGate');
  const rows = cards.map(card=>{
    const {'data-id':id,'data-url':path,'data-name':title,'data-currency':currency} = card.attribs;
    if (!/^\d+$/.test(id) || !title?.trim() || !path?.startsWith('/pt/product/') || currency !== 'BRL')
      throw new Error('Produto incompleto ou fora da região BR na GamersGate');
    if (!selectOne('.catalog-item--full-price',card) && !selectOne('.product--label-discount',card)) return null;
    const original = price(card,'.catalog-item--full-price');
    const sale = price(card,'.catalog-item--price span');
    if (!(original > sale)) throw new Error('Oferta GamersGate sem desconto');
    const img = selectOne('.catalog-item--image img',card)?.attribs.src;
    return {
      id:'gamersgate:br-' + id, store:'gamersgate', platform:'pc', title:title.trim(),
      category: sale === 0 ? 'free_game' : /\b(DLC|soundtrack|season pass|expansion pack)\b/i.test(title) ? 'dlc' : 'game_deal',
      discount_price:sale, original_price:original, deal_url:origin+path,
      image_url:img?.startsWith('https://sttc.gamersgate.com/') ? img : null,
    };
  });
  return {last,rows:rows.filter(Boolean),count:cards.length};
}

export async function gamersgate(read = url=>request(url,{headers:{'Accept-Language':'pt-BR'}},2,'text'), interval = 1000) {
  const first = parseOffers(await read(base));
  const all = new Map(first.rows.map(r=>[r.id,r]));
  if (first.last === 1 && first.count >= 30) throw new Error('GamersGate sem paginação');
  let next = 2, start = Date.now(), failed = false;
  const worker = async () => {
    try {
      while (!failed && next <= first.last) {
        const number = next++;
        start = Math.max(start + interval, Date.now());
        await sleep(start - Date.now());
        if (failed) return;
        const page = parseOffers(await read(base+'?page='+number));
        if (number < first.last && page.count !== first.count) throw new Error('Página parcial da GamersGate');
        const before = all.size;
        for (const row of page.rows) all.set(row.id,row);
        if (before === all.size) throw new Error('Página repetida da GamersGate');
      }
    } catch (e) { failed = true; throw e; }
  };
  await Promise.all([worker(),worker(),worker()]);
  if (!all.size || (first.last > 1 && all.size < (first.last - 1) * first.count * 0.95)) throw new Error('Resultado incompleto da GamersGate');
  return [...all.values()];
}
