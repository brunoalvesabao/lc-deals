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

test('a versão anterior só cobre a publicação se completa e recente e marca preços desatualizados', async t => {
  const now = Date.now();
  const status = [{ran_at:new Date(now).toISOString()}];
  const prev = globalThis.window;
  t.after(() => { if (!prev) delete globalThis.window; else globalThis.window=prev; });
  globalThis.window={LC_CONFIG:{supabaseUrl:'https://example.org'}};
  let stamp=now-3600000;
  const obj={...LCCatalog,read:async()=>[{stamp}]};
  const index={stores:[1],steam:[1],preview:[[1]]};
  const get=t.mock.method(globalThis,'fetch',async()=>Response.json(index));
  const copy=await obj.openArchive(status,true);
  assert.equal(copy.previousAt, stamp);
  assert.ok(copy.root.endsWith('/v1-'+stamp+'/'));
  assert.equal(obj.unconfirmed(row,{playsum:{ok:true,ran_at:status[0].ran_at}},stamp),true);
  assert.equal(obj.unconfirmed(row,{playsum:{ok:true,ran_at:new Date(stamp-1).toISOString()}},stamp),false);
  stamp=now-73*3600000;
  assert.equal(await obj.openArchive(status,true),null);
  stamp=now+1;
  assert.equal(await obj.openArchive(status,true),null);
  assert.equal(get.mock.callCount(),1);
  assert.equal((await obj.openArchive(status)).previousAt,null);
  index.stores=[];
  assert.equal(await obj.openArchive(status),null);
});

test('a cópia da implantação só é procurada no diretório exato da coleta', async t => {
  const previousWindow=globalThis.window;
  t.after(()=>{ delete globalThis.location; if (previousWindow) globalThis.window=previousWindow; else delete globalThis.window; });
  globalThis.window={LC_CONFIG:{supabaseUrl:'https://example.org'}};
  globalThis.location={origin:'https://example.com'};
  const stamp=Date.now();
  const mock=t.mock.method(globalThis,'fetch',async url=>url==='/snapshot/v1-'+stamp+'/index.json'
    ? Response.json({stores:[1],steam:[2],preview:[[1]]}) : new Response(null,{status:404}));
  const status=[{ran_at:new Date(stamp).toISOString()}];
  assert.equal((await LCCatalog.openArchive(status)).root,'/snapshot/v1-'+stamp+'/');
  assert.equal(mock.mock.callCount(),2);
  assert.equal(await LCCatalog.openArchive([{ran_at:new Date(stamp+1).toISOString()}]),null);
});
