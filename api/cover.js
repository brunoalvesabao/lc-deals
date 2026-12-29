// Para títulos sem imagem no feed. A busca nunca substitui a edição solicitada
// pelo primeiro resultado, nem usa a imagem de um pacote para o jogo base.
const normalize = name => String(name || '').replace(/[™®©]/g, '').normalize('NFC')
  .trim().replace(/\s+/g, ' ').toLowerCase();

export function exactApp(title, items) {
  if (!Array.isArray(items)) return null;
  const hits = items.filter(item => normalize(item.name) === normalize(title));
  if (hits.length !== 1) return null;
  const [app] = hits;
  return app.type === 'app' && !app.streamingvideo && Number.isSafeInteger(app.id) && app.id > 0 ? app.id : null;
}

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).end();
  const title = req.query?.title;
  if (typeof title !== 'string' || title.length > 160 || !normalize(title) || /[\u0000-\u001f]/.test(title))
    return res.status(400).end();

  try {
    const signal = AbortSignal.timeout(5500);
    const params = new URLSearchParams({term:title, cc:'BR', l:'english'});
    const search = await fetch('https://store.steampowered.com/api/storesearch/?' + params, { signal });
    if (!search.ok) return res.status(503).end();
    const data = await search.json();
    const id = exactApp(title, data.items);
    if (id) {
      // URLs montadas exclusivamente com o ID numérico da Steam.
      const base = 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/' + id + '/';
      for (const file of ['library_600x900.jpg', 'header.jpg']) {
        const img = await fetch(base + file, {method:'HEAD', signal});
        if (!img.ok || !img.headers.get('content-type')?.startsWith('image/')) continue;
        res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=604800');
        res.setHeader('Location', base + file);
        return res.status(302).end();
      }
    }
    res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=86400');
    return res.status(204).end();
  } catch {
    return res.status(503).end();
  }
}
