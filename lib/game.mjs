export function gameKey(title) {
  return String(title || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[™®©]/g, '')
    .replace(/\((?=[^)]*\b(ps4|ps5|xbox|switch|pc|windows)\b)[^)]*\)/gi, ' ')
    .replace(/\s*[-–:|]\s*(ps4|ps5|xbox series x\|s|xbox one|xbox|nintendo switch|switch|pc)((\s*(e|&|and|\/|,)\s*)(ps4|ps5|xbox series x\|s|xbox one))*\s*$/i, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function pct(orig, sale) {
  if (!orig || orig <= 0 || sale == null) return 0;
  return Math.max(0, Math.round((1 - sale / orig) * 100));
}
