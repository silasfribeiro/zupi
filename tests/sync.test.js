import { test } from 'node:test';
import assert from 'node:assert/strict';
import { merge, temNovidade, codificarLista, decodificarLista } from '../js/sync.js';

const agora = Date.now();

test('junta mudanças dos dois lados; mais novo vence', () => {
  const a = { v: 1, c: { itens: { x: { id: 'x', nome: 'Leite', pego: false, _m: agora - 1000 }, y: { id: 'y', nome: 'Pão', _m: agora } } }, del: {} };
  const b = { v: 1, c: { itens: { x: { id: 'x', nome: 'Leite', pego: true, _m: agora }, z: { id: 'z', nome: 'Ovo', _m: agora } } }, del: {} };
  const j = merge(a, b);
  assert.equal(j.c.itens.x.pego, true);
  assert.deepEqual(Object.keys(j.c.itens).sort(), ['x', 'y', 'z']);
  assert.ok(temNovidade(j, a));
  assert.ok(!temNovidade(j, j));
});

test('lápide apaga, mas edição mais nova ressuscita', () => {
  const a = { v: 1, c: { itens: { x: { id: 'x', _m: agora - 5000 } } }, del: {} };
  const b = { v: 1, c: { itens: {} }, del: { x: agora - 1000 } };
  assert.equal(merge(a, b).c.itens.x, undefined);
  const c = { v: 1, c: { itens: { x: { id: 'x', _m: agora } } }, del: {} };
  assert.ok(merge(b, c).c.itens.x);
});

test('link da lista ida e volta, com acentos', () => {
  const h = codificarLista({ nome: 'Mercado do mês', arquivo: 'abc123', itens: [{ nome: 'Sabão em pó', qtd: 2, pego: true }, { nome: 'Pão', qtd: 1 }] });
  const d = decodificarLista(h);
  assert.equal(d.nome, 'Mercado do mês');
  assert.equal(d.arquivo, 'abc123');
  assert.deepEqual(d.itens.map(i => [i.nome, i.qtd, i.pego]), [['Sabão em pó', 2, true], ['Pão', 1, false]]);
  assert.equal(decodificarLista('#/l/-/lixo!!'), null);
});
