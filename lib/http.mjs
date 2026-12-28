import { setTimeout as sleep } from 'node:timers/promises';

export async function request(url, options = {}, tries = 3, format = 'json') {
  const label = new URL(url).hostname;
  for (let i = 1; i <= tries; i++) {
    let wait = 1000 * i;
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(25000), ...options });
      if (response.ok) return await response[format]();
      if (response.status === 429) {
        const after = Number(response.headers.get('retry-after'));
        wait = Math.min(60000, (after > 0 ? after : 5 * i) * 1000);
      }
      await response.body?.cancel();
      const error = new Error(`HTTP ${response.status} em ${label}`);
      error.status = response.status;
      throw error;
    } catch (error) {
      if (i === tries || (error.status < 500 && ![408, 429].includes(error.status))) throw error;
      await sleep(wait);
    }
  }
}
