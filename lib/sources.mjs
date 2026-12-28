import {shops} from './pc.mjs';

// O atalho "itad" continua executando todo o catálogo de PC.
export function sources(input = '') {
  const pc = shops.map(s => s.key);
  const all = ['steam','nuuvem_gift',...pc.filter(x => x !== 'steam'),'itad','epic_free','xbox','nintendo','playstation','instant_gaming','loaded','meta'];
  const wanted = new Set(input.split(',').map(k => k.trim()).filter(Boolean));
  if (!wanted.size) return all;
  for (const key of wanted) if (!all.includes(key)) throw new Error('Fonte desconhecida');
  if (wanted.has('itad')) for (const id of pc) wanted.add(id);
  return all.filter(key => wanted.has(key));
}
