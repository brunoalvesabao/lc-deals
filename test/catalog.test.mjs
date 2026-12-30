import test from 'node:test';
import assert from 'node:assert/strict';
import '../catalog.js';
import { gamesporium } from '../lib/gamesporium.mjs';
import { product } from '../lib/nintendo.mjs';

test('a capa de outra loja exige o mesmo título, sem ambiguidade de edição', () => {
  const game = {game_key:'batman', category:'game_deal', image_url:'banner.jpg'};
  const art = {...game, image_url:'https://test/123/boxart.jpg?t=123'};
  const covers = LCCatalog.covers([game, art]);
  assert.equal(LCCatalog.image(game, covers), art.image_url);
  for (const category of ['dlc','bundle','gift_card']) {
    assert.equal(LCCatalog.image({...game,category}, covers), game.image_url);
  }
  assert.equal(LCCatalog.image({...game,game_key:'batman deluxe'}, covers), game.image_url);
  const clash = LCCatalog.covers([art, {...art,image_url:'https://test/456/boxart.jpg'}]);
  assert.equal(LCCatalog.image(game, clash), game.image_url);
});
test('capa Nintendo prioriza a arte quadrada do próprio NSUID', () => {
  const hit = {title:'Teste', platform:'Switch', nsuid:'1234', urlKey:'teste', price:{currency:'BRL',regPrice:20,finalPrice:10},
    productImage:{publicId:'banner'},productImageSquare:{publicId:'https://example.org/capa'}};
  assert.equal(product(hit).image_url, 'https://example.org/capa');
  assert.match(product({...hit,productImageSquare:null}).image_url, /\/banner$/);
});
test('catálogo usa cursores exclusivos e não perde o final se chegarem ofertas no meio da leitura', async () => {
  const items = Array.from({length:4000}, (_,i)=>[String(i).padStart(4,'0')]);
  const all = await LCCatalog.all.call({...LCCatalog,read: async (path,range)=>{
    if (path.endsWith('cursors')) return ['4000'];
    if (!range.after_id) return items;
    if (range.after_id === '3999') return [['4000']];
    return [['4001']];
  }});
  assert.equal(new Set(all.map(x=>x.id)).size,4002);
});
const card = (id, currency='BRL') => `<div class="product-card-item">
<a class="product-title" href="/products/g${id}">Game ${id}</a><span class="product-type-labels__item--dlc"></span>
<script data-variant-json>[{"id":${id},"title":"BR","price":150,"local_price":35,"local_discounted_price":7,"local_currency":"${currency}","discount_percent":80}]</script></div>`;
const stock = async () => ({products:[{id:1, variants:[{title:'BR', id:1,available:true},{title:'BR',id:2,available:false}]}]});
test('Gamesporium verifica estoque e preços locais, inclusive nas próximas páginas', async () => {
  const read = async url => url.includes('page=2') ? card(1) : card(2)+'<link rel="next" href="/collections/discounts?page=2">';
  const rows = await gamesporium(read,stock);
  assert.equal(rows.length,1);
  assert.equal(rows[0].discount_price,7);
  assert.equal(rows[0].category,'dlc');
  assert.equal(rows[0].deal_url,'https://gamesporium.com/products/g1?variant=1');
  await assert.rejects(gamesporium(async()=>card(1,'EUR'),stock), /inválido/);
  await assert.rejects(gamesporium(async()=>card(2),stock), /Nenhum/);
});

test('outras lojas ficam prontas sem aguardar o miolo da promoção da Steam', async () => {
  let interim;
  const pages = [['', 'gamesporium:1'],['gamesporium:1','steam:itad-1'],['steam:itad-1','steam:itad-2'],['steam:itad-2','xbox:1']];
  const read = async (path,range) => {
    if (path.endsWith('cursors')) return pages.slice(0,3).map(p=>p[1]);
    const id = pages.find(([from])=>from===range.after_id)[1];
    if (id === 'steam:itad-2') assert.ok(interim);
    return [[id]];
  };
  const full = await LCCatalog.all.call({...LCCatalog,read}, [], list=>{interim=list;});
  assert.deepEqual(interim.map(r=>r.id).sort(), ['gamesporium:1','steam:itad-1','xbox:1']);
  assert.equal(new Set(full.map(r=>r.id)).size,4);
});

test('a moeda do checkout da Fanatical é informada mesmo quando a API converte para BRL', () => {
  assert.match(LCCatalog.currencyNote({store:'fanatical',currency:'BRL'}),/US\$/);
  assert.equal(LCCatalog.currencyNote({store:'playsum',currency:'BRL'}),'');
  assert.match(LCCatalog.currencyNote({store:'loaded',currency:'USD>BRL'}),/convertido/);
});

test('leitura retenta timeouts na mesma página e devolve erros permanentes', async () => {
  const { readPage } = await import('../lib/database.mjs');
  const pauses = [];
  const answers = [{error:{code:'57014'}},{status:503,error:{}},{data:[{id:'ok'}]}];
  const res = await readPage(()=>answers.shift(),ms=>pauses.push(ms));
  assert.deepEqual(res.data,[{id:'ok'}]);
  assert.deepEqual(pauses,[1000,2000]);
  const denied = {error:{code:'42501'}};
  assert.equal(await readPage(()=>denied,()=>assert.fail()),denied);
});

test('uma oferta não confirmada não supera um preço atualizado', () => {
  const runs = {loaded:{ok:false},nuuvem:{ok:true},nuuvem_gift:{ok:false}};
  const offers = [{id:'loaded:x',store:'loaded',discount_price:9},{id:'nuuvem:itad-y',store:'nuuvem',discount_price:10}];
  for (const row of offers) row.unconfirmed = LCCatalog.unconfirmed(row,runs);
  assert.equal(offers.sort(LCCatalog.comparePrices)[0].store,'nuuvem');
  assert.equal(LCCatalog.unconfirmed({store:'nuuvem',category:'gift_card'},runs),true);
});

import gamesporiumHandler from '../api/gamesporium.js';
test('ao selecionar Gamesporium, substitui preços regionais apenas com uma vitrine íntegra', async t => {
  const mock = t.mock.method(globalThis,'fetch',async url=>url.includes('products.json')
    ? Response.json(await stock()) : new Response(card(1)));
  const res = {setHeader(){},status(code){this.code=code;return this;},end(){},json(data){return data;}};
  const {items} = await gamesporiumHandler({method:'GET'},res);
  assert.equal(res.code,200);
  const old = {store:'gamesporium',id:'gamesporium:itad-x',category:'game_deal'};
  const other = {store:'steam',id:'steam:1',category:'game_deal'};
  const before = [old,other];
  const next = LCCatalog.withGamesporium(before,items);
  assert.deepEqual(next.map(r=>r.id),['steam:1','gamesporium:br-1']);
  assert.equal(next[1].discount_price,7);
  assert.equal(next[1].game_key,'game 1');
  assert.equal(LCCatalog.withGamesporium(before,[]),before);
  assert.equal(LCCatalog.withGamesporium(before,[other]),before);
  const active = Array(100).fill(old);
  assert.equal(LCCatalog.withGamesporium(active,items),active);
  mock.mock.mockImplementation(async()=>new Response(null,{status:403}));
  await gamesporiumHandler({method:'GET'},res);
  assert.equal(res.code,204);
});
