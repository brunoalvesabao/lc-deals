// Sinais públicos de interesse. A posição nas listas da loja começa em 1.
globalThis.LCRanking = {
  lists(message) {
    const ranks = new Map();
    const put = (id, key, value) => {
      if (!/^\d+$/.test(id) || !(value > 0)) return;
      const k = 'nintendo:' + id;
      if (!ranks.has(k)) ranks.set(k, {});
      ranks.get(k)[key] = Number(value);
    };
    try {
      const data = JSON.parse(message || '{}');
      for (const list of ['best', 'featured']) data[list]?.forEach((id, i) => put(id, list, i + 1));
      for (const [id, rank] of Object.entries(data.trend || {})) put(id, 'trend', rank);
    } catch { return new Map(); }
    return ranks;
  },
  // Aplica somente a lista consultada. Um NSUID pode aparecer nas duas
  // vitrines e ter uma posição diferente em cada uma.
  update(rows, ranks, shelf) {
    for (const rank of ranks.values()) delete rank[shelf.tab];
    const pending = new Map();
    shelf.items.forEach((item, index) => {
      if (!ranks.has(item.id)) ranks.set(item.id, {});
      ranks.get(item.id)[shelf.tab] = index + 1;
      pending.set(item.id, item);
    });
    for (let i = 0; i < rows.length && pending.size; i++) {
      const prior = rows[i];
      const item = pending.get(prior.id);
      if (!item) continue;
      pending.delete(prior.id);
      if (prior.checkedAt > shelf.time) continue;
      rows[i] = { ...prior, ...item, checkedAt: shelf.time, unconfirmed: false, _end: undefined,
        is_lowest_ever: prior.discount_price === item.discount_price && prior.is_lowest_ever };
    }
    for (const item of pending.values()) rows.push({...item, checkedAt: shelf.time});
  },
  score(group, ranks) {
    const interest = Math.min(100, 9 * Math.log1p(group.want || 0));
    let nintendo = 0;
    for (const row of group.offers) {
      const position = ranks.get(row.id);
      if (!position) continue;
      nintendo = Math.max(nintendo,
        position.best ? 100 - 0.4 * position.best : 0,
        position.featured ? 94 - 0.25 * position.featured : 0,
        position.trend ? 90 / (1 + position.trend / 150) : 0);
    }
    // Desconto e histórico só refinam o resultado. Preço baixo não dá pontos.
    const quality = Math.max(0, (group.mc || 0) - 60) / 2;
    return Math.max(interest, nintendo) + quality + Math.min(1, group.maxOff / 100) * 4 + (group.lowest ? 2 : 0);
  },
};
