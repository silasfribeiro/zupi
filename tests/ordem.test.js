import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aprender, ordenar, perfilVazio, perfilGeral, posicao, confianca } from '../js/ordem.js';

const it = (chave, categoria) => ({ chave, categoria, nome: chave });

test('sem dados usa a ordem padrão de supermercado', () => {
  const l = ordenar([it('sabao', 'limpeza'), it('banana', 'hortifruti'), it('leite', 'frios')], perfilVazio());
  assert.deepEqual(l.map(x => x.chave), ['banana', 'leite', 'sabao']);
});

test('aprende que neste mercado bebidas vêm primeiro e limpeza depois', () => {
  let p = perfilVazio();
  const compra = [it('cerveja', 'bebidas'), it('refrigerante', 'bebidas'), it('sabao', 'limpeza'), it('detergente', 'limpeza'), it('banana', 'hortifruti')];
  p = aprender(p, compra);
  p = aprender(p, compra);
  // Produto novo de limpeza (nunca comprado) já cai depois das bebidas e antes do hortifrúti.
  const l = ordenar([it('banana', 'hortifruti'), it('amaciante', 'limpeza'), it('agua', 'bebidas')], p);
  assert.deepEqual(l.map(x => x.chave), ['agua', 'amaciante', 'banana']);
  assert.equal(confianca(p).nivel, 1);
});

test('item com lugar próprio (leite longe dos laticínios)', () => {
  let p = perfilVazio();
  for (let i = 0; i < 3; i++) p = aprender(p, [it('leite', 'frios'), it('arroz', 'mercearia'), it('feijao', 'mercearia'), it('queijo', 'frios'), it('iogurte', 'frios')]);
  assert.ok(posicao(p, 'leite', 'frios') < 0.1);
  assert.ok(posicao(p, 'queijo', 'frios') > 0.5);
});

test('compra pequena demais não ensina', () => {
  const p = aprender(perfilVazio(), [it('a', 'frios'), it('b', 'limpeza')]);
  assert.equal(p.compras, 0);
});

test('mudança no mercado é aprendida aos poucos', () => {
  let p = perfilVazio();
  const antes = [it('agua', 'bebidas'), it('x', 'mercearia'), it('sabao', 'limpeza')];
  const depois = [it('sabao', 'limpeza'), it('x', 'mercearia'), it('agua', 'bebidas')];
  for (let i = 0; i < 5; i++) p = aprender(p, antes);
  for (let i = 0; i < 4; i++) p = aprender(p, depois);
  assert.deepEqual(ordenar([it('agua', 'bebidas'), it('sabao', 'limpeza')], p).map(x => x.chave), ['sabao', 'agua']);
});

test('perfil geral junta mercados', () => {
  let a = aprender(perfilVazio(), [it('agua', 'bebidas'), it('y', 'mercearia'), it('sabao', 'limpeza')]);
  const g = perfilGeral([a, perfilVazio()]);
  assert.equal(g.compras, 1);
  assert.ok(g.cat.bebidas.pos < g.cat.limpeza.pos);
});

test('aprende no meio da compra, medindo contra o total de itens', () => {
  // 2 de 6 itens pegos: o primeiro fica no começo, o segundo a 1/5 do caminho.
  const p = aprender(perfilVazio(), [{ chave: 'banana', categoria: 'hortifruti' }, { chave: 'pao', categoria: 'padaria' }], { total: 6 });
  assert.equal(p.compras, 1);
  assert.equal(p.item.banana.pos, 0);
  assert.equal(p.item.pao.pos, 0.2);
  // Sem o total, 2 itens não bastam para ensinar.
  assert.equal(aprender(perfilVazio(), [{ chave: 'a', categoria: 'outros' }, { chave: 'b', categoria: 'outros' }]).compras, 0);
});
