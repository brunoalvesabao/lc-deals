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
