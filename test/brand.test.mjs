import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { withBrand } from '../lib/brand.mjs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
test('a marca atual permanece até o envio do ícone', () => {
  assert.equal(withBrand(html, ['.gitkeep']), html);
});
test('cabeçalho, aba e atalho usam o mesmo arquivo original', () => {
  const page = withBrand(html, ['.gitkeep','LC Deals #1.JPG']);
  const file = 'img/brand/LC%20Deals%20%231.JPG';
  assert.ok(page.includes('<link rel="icon" href="' + file + '">'));
  assert.ok(page.includes('<link rel="apple-touch-icon" href="' + file + '">'));
  assert.ok(page.includes('<img src="' + file + '"'));
  assert.ok(!page.includes('<b>LC</b>'));
});
