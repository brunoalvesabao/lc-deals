import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseDocument } from 'htmlparser2';
import { selectAll, selectOne } from 'css-select';

test('símbolos e nomes das plataformas são vetoriais e têm área de desenho própria', () => {
  const svg = readFileSync(new URL('../img/platforms/marks.svg', import.meta.url), 'utf8');
  const doc = parseDocument(svg, {xmlMode:true});
  assert.equal(selectAll('image, foreignObject, script', doc).length, 0);
  for (const id of ['pc','switch','two','switch-name','xbox','xbox-name','ps','ps-full']) {
    const matches = selectAll('symbol#' + id, doc);
    assert.equal(matches.length, 1, id);
    const [symbol] = matches;
    const box = symbol.attribs.viewBox.split(' ').map(Number);
    assert.ok(box[2] > 0 && box[3] > 0, id);
    assert.ok(selectOne('path[d]',symbol), id);
  }
});
