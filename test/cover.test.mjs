import test from 'node:test';
import assert from 'node:assert/strict';
import cover, { exactApp } from '../api/cover.js';

const game = {type:'app',id:1234,name:'Jogo™ Especial'};
test('capa da Steam exige uma só correspondência, com o nome e a edição', () => {
  assert.equal(exactApp('Jogo Especial',[{...game,name:'Jogo Especial II'},game]),1234);
  assert.equal(exactApp('Jogo',[game]),null);
  assert.equal(exactApp('Jogo Especial',[game,{...game,id:987}]),null);
  assert.equal(exactApp('Jogo Especial',[{...game,type:'bundle'}]),null);
  assert.equal(exactApp('Jogo Especial',[{...game,id:'../x'}]),null);
});
test('o serviço usa o ID verificado, tenta o pôster antes do banner e preserva a loja', async t => {
  const calls = [];
  t.mock.method(globalThis,'fetch',async url=>{
    calls.push(url);
    if (url.includes('storesearch')) return Response.json({items:[game]});
    if (url.includes('library_')) return new Response(null,{status:404});
    return new Response(null,{headers:{'content-type':'image/jpeg'}});
  });
  const result = {setHeader(k,v){this[k]=v;},status(code){this.code=code;return this;},end(){}};
  await cover({method:'GET',query:{title:'Jogo Especial'}},result);
  assert.equal(result.code,302);
  assert.match(calls[1],/1234\/library_600x900.jpg$/);
  assert.equal(result.Location,'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1234/header.jpg');
  await cover({method:'GET',query:{title:'Jogo'}},result);
  assert.equal(result.code,204);
  assert.equal(calls.length,4);
});
