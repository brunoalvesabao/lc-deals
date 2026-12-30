import test from 'node:test';
import assert from 'node:assert/strict';
import { addArtwork } from '../lib/pc.mjs';
import { gamersgate, parseOffers } from '../lib/gamersgate.mjs';

const card = (id, suffix='', money='BRL') => `<div class="catalog-item" data-id="${id}" data-name="Exemplo${suffix}" data-url="/pt/product/test-${id}/" data-currency="${money}">
<div class="catalog-item--price"><span>R$ 5.75</span><div class="catalog-item--full-price">R$ 24.00</div></div>
</div>`;
const pagination = '<a data-page="2"></a>';
test('GamersGate usa o preço em reais, ignora itens sem promoção e separa as edições', async () => {
  const result = await gamersgate(async url=>url.endsWith('page=2') ? card(2,' (Mac)') : card(1,' (Steam)') + pagination,0);
  const decorated = addArtwork(result,[{id:'gamersgate:itad-123',title:'Exemplo',image_url:'vertical',category:'game_deal'}]);
  assert.equal(decorated.length,2);
  assert.equal(decorated[0].image_url,'vertical');
  assert.equal(decorated[0].id,'gamersgate:itad-123');
  assert.equal(decorated[0].discount_price,5.75);
  assert.equal(decorated[0].original_price,24);
  assert.equal(decorated[1].id,'gamersgate:br-2');
  assert.ok(!decorated[1].image_url);
  assert.equal(parseOffers(card(1).replace('<div class="catalog-item--full-price">R$ 24.00</div>','')).rows.length,0);
});
test('GamersGate recusa moeda incorreta e páginas repetidas ou vazias', async () => {
  assert.throws(()=>parseOffers(card(1,'','USD')));
  assert.throws(()=>parseOffers('<body></body>'));
  await assert.rejects(gamersgate(async()=>card(1)+pagination,0),/repetida/);
});
