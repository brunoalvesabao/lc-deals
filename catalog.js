// As posições correspondem à projeção em supabase/migration-004.sql.
globalThis.LCCatalog = {
  unpack([id,game_key,title,store,platform,category,original_price,discount_price,discount_pct,
    currency,history_low,own_low,is_lowest_ever,image_url,deal_url,expires_at,first_seen_at,m,w]) {
    return {id,game_key,title,store,platform,category,original_price,discount_price,discount_pct,
      currency,history_low,own_low,is_lowest_ever,image_url,deal_url,expires_at,first_seen_at,m,w};
  },
  async read(path, params = {}) {
    const {supabaseUrl, anonKey} = window.LC_CONFIG;
    const url = new URL(supabaseUrl + '/rest/v1/' + path);
    url.search = new URLSearchParams(params);
    for (let i = 0; ; i++) {
      try {
        const res = await fetch(url, {headers: {apikey: anonKey}, signal: AbortSignal.timeout(18000)});
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const result = await res.json();
        if (!Array.isArray(result)) throw new Error('Resposta inválida');
        return result;
      } catch (e) {
        if (i >= 2) throw e;
        await new Promise(resolve => setTimeout(resolve, 600 * (i + 1)));
      }
    }
  },
  // Reutiliza páginas públicas somente enquanto a versão do catálogo é a mesma.
  // A lista de status continua vindo do servidor em cada visita.
  async pages(status) {
    if (!globalThis.caches || !globalThis.CompressionStream || !globalThis.DecompressionStream) return this.read;
    const prefix = 'lc-catalog-v1-';
    const stamp = Math.max(...status.map(s => Date.parse(s.ran_at)));
    if (!Number.isFinite(stamp) || stamp < Date.now() - 12 * 3600000) return this.read;
    const name = prefix + stamp;
    const cache = await caches.open(name);
    for (const key of await caches.keys()) {
      if (key.startsWith(prefix) && Number(key.slice(prefix.length)) < stamp) await caches.delete(key);
    }
    return async (path, params = {}) => {
      const key = location.origin + '/' + path + '?' + new URLSearchParams(params);
      try {
        const entry = await cache.match(key);
        if (entry) return await new Response(entry.body.pipeThrough(new DecompressionStream('gzip'))).json();
      } catch { /* sem espaço, bloqueado ou cache inválido */ }
      const data = await this.read(path, params);
      try {
        const zipped = new Response(JSON.stringify(data)).body.pipeThrough(new CompressionStream('gzip'));
        await cache.put(key, new Response(zipped));
      } catch { /* o armazenamento local é opcional */ }
      return data;
    };
  },
  async all(status = [], onStores) {
    const read = status.length ? await this.pages(status).catch(() => this.read) : this.read;
    const ends = await read('rpc/lc_catalog_cursors');
    const rows = [];
    // A Steam pode representar mais de 70% do catálogo. Só adie páginas
    // inteiras da Steam, mantendo as duas fronteiras junto às outras lojas.
    const first = [], steam = [];
    for (let i = 0; i <= ends.length; i++) {
      const inside = ends[i-1]?.startsWith('steam:itad-') && ends[i]?.startsWith('steam:itad-');
      (inside ? steam : first).push(i);
    }
    const worker = async queue => {
      while (queue.length) {
        const i = queue.shift();
        const range = {after_id: ends[i-1] || ''};
        if (ends[i]) range.through_id = ends[i];
        for (;;) {
          const page = await read('rpc/lc_catalog_page', range);
          for (const item of page) rows.push(this.unpack(item));
          const last = page.at(-1)?.[0];
          if (page.length < 4000 || last === range.through_id) break;
          if (!last || last === range.after_id) throw new Error('Página repetida');
          range.after_id = last;
        }
      }
    };
    const batch = queue => Promise.all(Array.from({length: Math.min(3, queue.length)}, () => worker(queue)));
    await batch(first);
    if (steam.length) {
      onStores?.(rows.slice());
      await batch(steam);
    }
    return rows;
  },
  unconfirmed(row, runs) {
    const source = row.store === 'nuuvem' && row.category === 'gift_card' ? 'nuuvem_gift'
      : row.id.startsWith('epic:free-') ? 'epic_free'
      : row.id.includes(':giveaway-') || row.id.includes(':bundle-') ? 'itad'
      : row.store;
    return runs[source]?.ok === false;
  },
  comparePrices(a, b) {
    return Number(!!a.unconfirmed) - Number(!!b.unconfirmed) || a.discount_price - b.discount_price;
  },
  currencyNote(row) {
    if (row.store === 'fanatical') return 'Cobrança em US$. O preço em reais é uma estimativa.';
    if (row.currency && row.currency !== 'BRL') return 'Preço convertido para reais.';
    return '';
  },
  // Usa outra loja apenas para o mesmo título e edição, sem aproximar nomes.
  // Não reaproveita imagens entre pacotes, cartões, expansões ou jogos homônimos.
  covers(rows) {
    const art = new Map();
    for (const r of rows) {
      if (r.category !== 'game_deal' || !r.game_key || !r.image_url?.includes('/boxart.')) continue;
      const existing = art.get(r.game_key);
      if (existing === undefined) art.set(r.game_key, r.image_url);
      else if (existing?.split('?')[0] !== r.image_url.split('?')[0]) art.set(r.game_key, null);
    }
    return art;
  },
  image(row, covers) {
    if (row.category !== 'game_deal' || row.image_url?.includes('/boxart.')) return row.image_url;
    return covers.get(row.game_key) || row.image_url;
  },
};
