import test from 'node:test';
import assert from 'node:assert/strict';
import { shops, offers, artwork } from '../lib/pc.mjs';
test('catálogo de PC supera 50 páginas e não repete jogos', async () => {
  const shop = shops.find(s => s.key === 'gamebillet');
  const get = async (id, i) => {
    const game = { id: 'item' + i, deal: { shop: { id } } };
    return { list: [game, game], nextOffset: i + 1, hasMore: i < 57 };
  };
  const list = await Array.fromAsync(offers(shop, get));
  assert.equal(list.length, 58);
  assert.equal(artwork({ boxart: 'capa', banner400: 'banner' }), 'capa');
  assert.equal(artwork({ banner400: 'banner' }), 'banner');
});
test('rejeita loja diferente, página incompleta ou estagnada', async () => {
  const shop = shops[0];
  const get = id => ({list: [{ id: 'abc', deal: { shop: { id } } }], hasMore:true, nextOffset: 1});
  await assert.rejects(Array.fromAsync(offers(shop, () => get(1234))), /outra loja/);
  await assert.rejects(Array.fromAsync(offers(shop, () => ({}))), /inválida/);
  await assert.rejects(Array.fromAsync(offers(shop, get)), /interrompida/);
});

test('antecipa páginas em paralelo, respeita a ordem e não lê após o fim informado', async () => {
  const {prefetchPages} = await import('../lib/pc.mjs');
  let outstanding=0, peak=0;
  const page = prefetchPages(async (id,offset) => {
    peak = Math.max(peak,++outstanding);
    await new Promise(resolve => setTimeout(resolve,offset===0 ? 15 : 1));
    outstanding--;
    if (offset>2) throw new Error('fora do intervalo');
    return {list:[{id:String(offset),deal:{shop:{id}}}],hasMore:offset<2,nextOffset:offset+1};
  }, {interval:0,size:1,window:4});
  const rows = await Array.fromAsync(offers(shops[0],page));
  assert.deepEqual(rows.map(r=>r.id),['0','1','2']);
  assert.equal(peak,4);
});

test('a matriz só agenda as fontes pedidas e aceita o atalho de PC', async () => {
  const {sources} = await import('../lib/sources.mjs');
  assert.deepEqual(sources('nuuvem_gift, playsum'),['nuuvem_gift','playsum']);
  assert.equal(sources('itad').length,11);
  assert.equal(sources('itad,steam').length,11);
  assert.throws(()=>sources('xyz'));
  assert.equal(sources().length,19);
});
