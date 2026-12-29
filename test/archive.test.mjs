import test from 'node:test';
import assert from 'node:assert/strict';
import { archive, parts } from '../lib/archive.mjs';
import '../catalog.js';

const row = {store:'playsum',id:'playsum:itad-a',category:'game_deal',platform:'pc',title:'Jogo',game_key:'jogo',
  image_url:'https://example.com/a.jpg',deal_url:'https://example.com/a',discount_price:21.50,private_field:'omit'};
const steam = {...row,id:'steam:itad-1',store:'steam',discount_price:20};
const meta = new Map([['jogo',{metascore:92,waitlisted:250}]]);

test('a cópia pública mantém preços, links, capas e notas sem incluir campos extras', async t => {
  const data=archive([row,steam,{...row,id:'expired',expires_at:'2018-01-01'}],meta);
  assert.equal(data.preview.length,2);
  assert.ok(!JSON.stringify(data).includes('omit'));
  const index={},files={};
  for(const group of ['stores','steam']){
    index[group]=[];
    for(const part of parts(data[group],1)){
      files[group+'-0.gz']=part.body;
      index[group].push(part.count);
    }
  }
  t.mock.method(globalThis,'fetch',async url=>new Response(files[url]));
  let early;
  const rows = await LCCatalog.fromArchive({root:'',index},list=>{early=list;});
  assert.deepEqual(early.map(r=>r.id),[row.id]);
  assert.deepEqual(rows.map(r=>r.discount_price),[21.50,20]);
  assert.ok(rows.every(r=>r.image_url===row.image_url && r.deal_url===row.deal_url && r.w===250 && r.m===92));
  index.steam=[3];
  await assert.rejects(LCCatalog.fromArchive({root:'',index}), /incompleto/);
});
test('não publica uma cópia sem as lojas de PC ou sem a Steam',()=>{
  assert.throws(()=>archive([row],meta),/incompleto/);
  assert.throws(()=>archive([steam],meta),/incompleto/);
});
