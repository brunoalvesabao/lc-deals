import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catalog, parseGrid, product } from '../lib/nintendo.mjs';
import { diffSnapshot } from '../lib/snapshot.mjs';
import { parseCards } from '../lib/nuuvem.mjs';

const game = { nsuid: '70010000000964', title: 'Teste', platform: 'Nintendo Switch 2', urlKey: 'teste-switch-2',
  price: { regPrice: 100, finalPrice: 10 }, eshopDetails: { currency: 'BRL' } };
const price = { sales_status: 'onsale', regular_price: { raw_value: '100', currency: 'BRL' }, discount_price: { raw_value: '27.99', currency: 'BRL' } };

test('preço oficial prevalece e a edição completa fica na lista de jogos', () => {
  const row = product({ ...game, dlcType: 'ROM Bundle' }, price);
  assert.equal(row.discount_price, 27.99);
  assert.equal(row.platform, 'switch2');
  assert.equal(row.category, 'game_deal');
  assert.equal(product({ ...game, dlcType: 'Individual' }, price).category, 'dlc');
  assert.equal(product(game, { ...price, discount_price: null }), null);
  assert.equal(product(game, { ...price, discount_price: null }, true).category, 'bestseller');
  assert.equal(product(game, { ...price, discount_price: { ...price.discount_price, currency: 'USD' } }), null);
  assert.equal(product(game, { ...price, discount_price: { ...price.discount_price, end_datetime: '2020-01-01' } }), null);
});
test('divide inclusive 1.360 jogos com o mesmo preço sem perder IDs', async () => {
  const all = Array.from({length: 1360}, (_, i) => ({ nsuid: String(i+1), price: { finalPrice: 11.99, regPrice: i%2 ? 20 : 30 } }));
  const items = await catalog(async filters => {
    const rows = all.filter(h => filters.every(filter => {
      const [field, op, n] = filter.slice(6).split(' ');
      return op === '>=' ? h.price[field] >= +n : h.price[field] < +n;
    }));
    return { hits: rows.slice(0, 1000), nbHits: rows.length };
  });
  assert.equal(items.size, all.length);
});
test('rejeita dados incompletos', async () => {
  assert.throws(() => parseGrid('<body>erro</body>'));
  await assert.rejects(catalog(async () => ({ hits: [], nbHits: 42 })));
});
test('preserva o histórico e bloqueia limpeza em massa com dados parciais', () => {
  const row = product(game, price);
  assert.equal(diffSnapshot([row], [{ ...row, last_seen_at: 'novo' }]).changed.length, 0);
  assert.equal(diffSnapshot([row], [{ ...row, discount_price: 2 }]).changed.length, 1);
  assert.throws(() => diffSnapshot([row], []));
  assert.throws(() => diffSnapshot(Array.from({ length: 100 }, (_, id) => ({ ...row, id })), [row]));
});
test('Nuuvem mantém preço e SKU por página e não abre o carrinho', () => {
  const html = `<h1>Xbox</h1><div class="product-cover"><img src="images/xbox.png"></div>
    <a data-button-group-url="https://secure.nuuvem.com/-/cart/add_products?skus=12" data-button-group-value="R$ 1.100,90">3 meses</a>`;
  const url = 'https://www.nuuvem.com/lp/pt/gift-cards/xbox.html';
  const [card] = parseCards(html, url);
  assert.equal(card.discount_price, 1100.9);
  assert.equal(card.deal_url, url);
  assert.ok(card.title.includes('3 meses'));
  assert.notEqual(card.id, parseCards(html, url.replace('xbox', 'gamers'))[0].id);
  assert.throws(() => parseCards('<html></html>',url));
});

import '../ranking.js';
test('relevância prioriza interesse e posições oficiais, sem premiar preço baixo', () => {
  const ranks = LCRanking.lists(JSON.stringify({ best: ['10','12'], featured: ['12'], trend: {10: 18} }));
  assert.deepEqual(ranks.get('nintendo:12'), { best: 2, featured: 1 });
  const unknown = { offers: [{id:'pc:1', discount_price: 0.99}], maxOff: 99, lowest: true };
  const score = g => LCRanking.score(g, ranks);
  assert.ok(score({ offers: [{id:'nintendo:12'}], maxOff: 0 }) > score(unknown));
  assert.ok(score({ ...unknown, want: 500, maxOff: 10 }) > score(unknown));
  assert.equal(score(unknown), score({ ...unknown, offers:[{ id:'pc:1', discount_price: 100 }] }));
  assert.equal(LCRanking.lists('inválido').size, 0);
});

import refresh from '../api/refresh.js';
test('o botão aceita dispatch HTTP 200 ou 204 e respeita a execução em andamento', async t => {
  const original = process.env.GITHUB_TOKEN;
  process.env.GITHUB_TOKEN = 'test';
  t.after(() => {
    if (original === undefined) delete process.env.GITHUB_TOKEN;
    else process.env.GITHUB_TOKEN = original;
  });
  const res = { setHeader() {}, status(n) { this.code = n; return this; }, json(obj) { return obj; } };
  let active = false, code = 200;
  const mock = t.mock.method(globalThis, 'fetch', async url => {
    if (url.includes('/runs?')) return Response.json({ workflow_runs: active ? [{ id: 1, status: 'queued' }] : [] });
    if (url.includes('/jobs?')) return Response.json({ jobs: [] });
    return new Response(null, { status: code });
  });
  const req = { method: 'POST', headers: {} };
  for (code of [200, 204]) {
    await refresh(req, res);
    assert.equal(res.code, 202);
  }
  active = true;
  await refresh(req, res);
  assert.equal(res.code, 409);
  assert.equal(mock.mock.callCount(), 6);
  await refresh({ ...req, headers: { 'sec-fetch-site': 'cross-site' } }, res);
  assert.equal(res.code, 403);
  assert.equal(mock.mock.callCount(), 6);
});

test('um despacho antigo sem jobs não bloqueia uma execução posterior concluída', async t => {
  const token = process.env.GITHUB_TOKEN;
  process.env.GITHUB_TOKEN = 'test';
  t.after(() => {
    if (token === undefined) delete process.env.GITHUB_TOKEN;
    else process.env.GITHUB_TOKEN = token;
  });
  const list = [{id:2,status:'completed',html_url:'done'}, {id:1,status:'queued',html_url:'pending'}];
  t.mock.method(globalThis,'fetch', async url => Response.json(url.includes('/runs?') ?
    {workflow_runs:list} : {jobs:url.includes('/2/jobs') ? [{name:'xbox'}] : []}));
  const res = { setHeader(){},status(){return this;},json(data){return data;} };
  const status = await refresh({method:'GET'},res);
  assert.equal(status.running,false);
  assert.equal(status.jobs[0].name,'xbox');
  list[1].status='in_progress';
  assert.equal((await refresh({method:'GET'},res)).running,true);
});
