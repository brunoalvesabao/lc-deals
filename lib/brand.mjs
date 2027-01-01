// A publicação copia a imagem original de img/brand sem alterar os pixels.
export function withBrand(html, files) {
  const icon = files.find(file => /\.(png|jpe?g|webp)$/i.test(file));
  if (!icon) return html;
  const src = 'img/brand/' + encodeURIComponent(icon);
  return html.replace('<!-- LC:icons -->',
    `<link rel="icon" href="${src}">\n<link rel="apple-touch-icon" href="${src}">`)
    .replace(/<!-- LC:brand -->[\s\S]*?<!-- \/LC:brand -->/,
      `<img src="${src}" width="52" height="52" alt="" fetchpriority="high">\n        <span>LC Deals</span>`);
}
