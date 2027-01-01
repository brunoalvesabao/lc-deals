// Uma implantação pode acontecer antes de o Actions publicar o índice.
// Neste caso, inclua no site uma cópia da mesma versão pública. Não usa
// a chave de serviço e não altera o banco ou o bucket.
import { cp, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { archive, columns, parts } from './lib/archive.mjs';
import { withBrand } from './lib/brand.mjs';
const out = 'dist';
await mkdir(out, {recursive:true});
const html = await readFile('index.html', 'utf8');
await writeFile(out + '/index.html', withBrand(html, await readdir('img/brand')));
for (const file of ['config.js','catalog.js','ranking.js','img']) {
  await cp(file, out + '/' + file, {recursive:true});
}

globalThis.window = {};
await import('./config.js');
await import('./catalog.js');

async function read(table, select, key) {
  const rows = [];
  const params = {select, order:key+'.asc', limit:1000};
  for (;;) {
    const page = await LCCatalog.read(table, params);
    rows.push(...page);
    if (page.length < 1000) return rows;
    const after = 'gt.' + page.at(-1)[key];
    if (after === params[key]) throw new Error('Cursor repetido');
    params[key] = after;
  }
}

async function build() {
  if (process.env.VERCEL_ENV === 'preview') return;
  const status = await LCCatalog.read('sync_runs');
  const stamp = Math.max(...status.map(s => Date.parse(s.ran_at)));
  if (!Number.isFinite(stamp) || await LCCatalog.openArchive(status, false, false)) return;
  const [meta,rows] = await Promise.all([
    read('game_meta','game_key,metascore,waitlisted','game_key'),
    read('deals',columns.join(','),'id'),
  ]);
  const data = archive(rows, new Map(meta.map(m=>[m.game_key,m])));
  const base = out + '/snapshot/v1-' + stamp + '/';
  const index = {preview:data.preview,stores:[],steam:[]};
  await mkdir(base, {recursive:true});
  for (const group of ['stores','steam']) {
    for (const part of parts(data[group])) {
      await writeFile(base + group + '-' + index[group].length + '.gz',part.body);
      index[group].push(part.count);
    }
  }
  const statusAfter = await LCCatalog.read('sync_runs');
  if (Math.max(...statusAfter.map(s => Date.parse(s.ran_at))) !== stamp) return;
  await writeFile(base + 'index.json',JSON.stringify(index));
  console.log('Cópia local da versão',stamp, data.stores.length + data.steam.length);
}

try { await build(); }
catch (error) { console.warn('Mantendo a leitura pelo Supabase.', error.message); }
