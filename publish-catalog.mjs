import { createClient } from '@supabase/supabase-js';
import { archive, columns, parts } from './lib/archive.mjs';
import { readPage } from './lib/database.mjs';

// A leitura usa o mesmo acesso público que o site. A chave de serviço é
// usada apenas para gravar a cópia no bucket exclusivo do catálogo.
globalThis.window = {};
await import('./config.js');
const {supabaseUrl, anonKey} = window.LC_CONFIG;
if (new URL(supabaseUrl).origin !== new URL(process.env.SUPABASE_URL).origin) throw new Error('Projeto incorreto');
const options = {auth:{persistSession:false,autoRefreshToken:false}};
const db = createClient(supabaseUrl,anonKey,options);
const admin = createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,options);
const {storage} = admin;
const name = 'lc-public-catalog';
const bucket = storage.from(name);
const check = ({error,data}) => { if (error) throw error; return data; };

async function read(table, fields, key) {
  const rows = [];
  let after;
  for (;;) {
    const batch = check(await readPage(() => {
      const q = db.from(table).select(fields).order(key).limit(1000);
      return after == null ? q : q.gt(key, after);
    }));
    rows.push(...batch);
    if (batch.length < 1000) return rows;
    const last = batch.at(-1)[key];
    if (!last || last === after) throw new Error('Paginação interrompida em ' + table);
    after = last;
  }
}

async function version() {
  const result = check(await db.from('sync_runs').select('ran_at').order('ran_at',{ascending:false}).limit(1));
  const stamp = Date.parse(result[0]?.ran_at);
  if (!Number.isFinite(stamp)) throw new Error('Versão de catálogo inválida');
  return 'v1-' + stamp;
}

const buckets = check(await storage.listBuckets());
const existing = buckets.find(b => b.id === name);
if (existing && !existing.public) throw new Error('O bucket existente não é público');
if (!existing) check(await storage.createBucket(name,{public:true,allowedMimeTypes:['application/gzip','application/json']}));

async function publish(prefix) {
  if (check(await bucket.list(prefix)).some(f => f.name === 'index.json')) {
    console.log('Versão já publicada');
    return true;
  }

  const meta = new Map((await read('game_meta','game_key,metascore,waitlisted','game_key')).map(r=>[r.game_key,r]));
  console.log('Metadados públicos:',meta.size);
  const data = archive(await read('deals',columns.join(','),'id'),meta);
  const index = {preview:data.preview,stores:[],steam:[]};
  for (const group of ['stores','steam']) {
    for (const part of parts(data[group])) {
      const filename = group + '-' + index[group].length + '.gz';
      check(await bucket.upload(prefix + '/' + filename,part.body,{
        contentType:'application/gzip',cacheControl:'86400',upsert:true,
      }));
      index[group].push(part.count);
      console.log(filename,part.count,part.body.length);
    }
  }
  // Só publica o índice depois de gravar e validar todas as partes.
  if (await version() !== prefix) {
    console.log('Outra coleta foi concluída durante a geração. Refazendo o catálogo.');
    return false;
  }
  check(await bucket.upload(prefix + '/index.json',JSON.stringify(index),{
    contentType:'application/json',cacheControl:'86400',upsert:true,
  }));
  console.log('Publicado',prefix,data.stores.length + data.steam.length);

  // Guarda a versão anterior para quem abriu o site durante a troca.
  const older = check(await bucket.list()).map(f=>f.name).filter(n=>/^v1-\d{13}$/.test(n) && n < prefix).sort().reverse();
  for (const dir of older.slice(1)) {
    const files = check(await bucket.list(dir)).map(f=>f.name)
      .filter(n=>/^(?:index\.json|(?:stores|steam)-\d+\.gz)$/.test(n)).map(n=>dir+'/'+n);
    if (files.length) check(await bucket.remove(files));
  }
  return true;
}

for (let attempt = 1; attempt <= 3; attempt++) {
  const prefix = await version();
  if (await publish(prefix)) {
    check(await admin.from('lc_catalog_release').upsert({id:true, stamp:Number(prefix.slice(3))}));
    break;
  }
  if (attempt === 3) throw new Error('As ofertas mudaram durante as três tentativas de publicação.');
}
