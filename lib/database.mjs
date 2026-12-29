import { setTimeout as sleep } from 'node:timers/promises';

// Uma consulta pode expirar enquanto várias lojas gravam. Refazer só a
// página afetada, sempre usando o mesmo cursor e uma consulta nova.
export async function readPage(query, wait = sleep) {
  for (let attempt = 0; ; attempt++) {
    const result = await query();
    const timeout = result.error?.code === '57014' || result.error?.code === 'PGRST003';
    if (!result.error || attempt >= 2 || !(timeout || [429, 502, 503, 504].includes(result.status))) return result;
    await wait(1000 * (2 ** attempt));
  }
}
