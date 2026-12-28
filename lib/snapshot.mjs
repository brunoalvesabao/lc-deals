// O gatilho legado do Supabase roda também no INSERT antes do conflito de
// um upsert. Pular linhas idênticas evita inflar o histórico a cada rodada.
export function diffSnapshot(previous, rows, now = Date.now()) {
  const active = new Map();
  for (const r of rows) {
    if (!r.id || !r.title || !r.deal_url || !Number.isFinite(r.discount_price) || r.discount_price < 0) continue;
    if (r.expires_at && Date.parse(r.expires_at) <= now) continue;
    active.set(r.id, r);
  }
  if (!active.size) throw new Error('Nenhuma oferta válida recebida. Dados anteriores preservados.');
  const old = new Map(previous.map(r => [r.id, r]));
  const changed = [];
  for (const [id, row] of active) {
    const before = old.get(id);
    const mature = before && !before.is_lowest_ever && before.history_low == null &&
      Date.parse(before.first_seen_at) < now - 7 * 864e5 && row.discount_price <= before.own_low;
    if (!before || mature || Object.keys(row).some(k => {
      if (k === 'last_seen_at') return false;
      if (k === 'expires_at' && before[k] && row[k]) return Date.parse(row[k]) !== Date.parse(before[k]);
      return before[k] !== row[k];
    })) changed.push(row);
  }
  const stale = previous.filter(r => !active.has(r.id));
  const unexpired = previous.filter(r => !r.expires_at || Date.parse(r.expires_at) > now);
  if (unexpired.length >= 50 && active.size < unexpired.length / 2)
    throw new Error(`Coleta possivelmente incompleta (${active.size} de ${unexpired.length} ativos). Dados anteriores preservados.`);
  return { count: active.size, changed, stale };
}
