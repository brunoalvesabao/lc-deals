import {test} from 'node:test';
import assert from 'node:assert/strict';
import handler, {storefront} from '../api/nintendo.js';
import '../ranking.js';

const game = { nsuid:'100', name:'Título™', platform:'Nintendo Switch 2', urlKey:'titulo-switch-2',
  prices:{currency:'BRL', regularPrice:100, finalPrice:60} };
const premium = {...game, nsuid:'200', name:'Outro jogo', prices:{...game.prices, finalPrice:100}};
function page(...games) {
  const props = {pageProps:{page:{content:{merchandisedGrid:games}}}};
  return '<script id="__NEXT_DATA__">' + JSON.stringify({props}) + '</script>';
}

test('consulta somente vitrines conhecidas e mantém a ordem sem duplicar produtos', async t => {
  const mock = t.mock.method(globalThis,'fetch',async () => new Response(page(premium,game,game)));
  const res = {setHeader(){}, status(code){this.code=code;return this;}, end(){}, json(data){return data;}};
  await handler({method:'GET',query:{tab:'outra'}},res);
  assert.equal(res.code,400);
  assert.equal(mock.mock.callCount(),0);
  const result = await handler({method:'GET',query:{tab:'best'}},res);
  assert.equal(res.code,200);
  assert.deepEqual(result.items.map(r=>r.id),['nintendo:200','nintendo:100']);
  assert.equal(result.items[1].game_key,'titulo');
  assert.equal(result.items[1].discount_pct,40);
  assert.equal(result.items[1].platform,'switch2');
  assert.deepEqual(storefront(page(premium,game),'featured').items.map(r=>r.id),['nintendo:100']);
  mock.mock.mockImplementation(async () => new Response('<body>erro</body>'));
  await handler({method:'GET',query:{tab:'best'}},res);
  assert.equal(res.code,503);
});

test('novos preços e posições substituem a coleta sem perder outras listas ou histórico', () => {
  const ranks = LCRanking.lists(JSON.stringify({best:['400','100'],featured:['100'],trend:{100:3}}));
  const rows = [{id:'nintendo:100', discount_price:50, _end:1, unconfirmed:true, is_lowest_ever:true, own_low:40}];
  LCRanking.update(rows,ranks,storefront(page(game,premium),'best',200));
  assert.equal(ranks.get('nintendo:400').best,undefined);
  assert.deepEqual(ranks.get('nintendo:100'),{best:1,featured:1,trend:3});
  assert.equal(rows[0].discount_price,60);
  assert.equal(rows[0].is_lowest_ever,false);
  assert.equal(rows[0].unconfirmed,false);
  assert.equal(rows[0]._end,undefined);
  assert.equal(rows[0].own_low,40);
  assert.equal(rows[1].id,'nintendo:200');
  LCRanking.update(rows,ranks,storefront(page({...game, prices:{...game.prices, finalPrice:30}}),'featured',100));
  assert.equal(rows[0].discount_price,60);
  assert.equal(rows.length,2);
});
