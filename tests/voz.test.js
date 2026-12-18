import { test } from 'node:test';
import assert from 'node:assert/strict';
import { interpretar, resumo } from '../js/voz.js';

test('adiciona 2 leites e sabão em pó', () => {
  const c = interpretar('adiciona 2 leites e sabão em pó');
  assert.equal(c.acao, 'adicionar');
  assert.deepEqual(c.itens.map(i => [i.nome, i.qtd]), [['Leite', 2], ['Sabão em pó', 1]]);
});

test('sem verbo vira adicionar, com quantidades por extenso', () => {
  const c = interpretar('dois pães, uma manteiga e meia dúzia de ovos');
  assert.equal(c.acao, 'adicionar');
  assert.deepEqual(c.itens.map(i => [i.nome, i.qtd]), [['Pão', 2], ['Manteiga', 1], ['Ovo', 6]]);
});

test('unidades', () => {
  const c = interpretar('coloca 1 kg de carne moída e dois litros de leite');
  assert.deepEqual(c.itens.map(i => [i.nome, i.qtd, i.unidade]), [['Carne moída', 1, 'kg'], ['Leite', 2, 'L']]);
  const d = interpretar('um quilo e meio de batata');
  assert.deepEqual(d.itens.map(i => [i.nome, i.qtd, i.unidade]), [['Batata', 1.5, 'kg']]);
});

test('risca o arroz', () => {
  const c = interpretar('risca o arroz');
  assert.equal(c.acao, 'marcar');
  assert.equal(c.itens[0].nome, 'Arroz');
});

test('peguei o café por 18,90', () => {
  const c = interpretar('peguei o café por 18,90');
  assert.equal(c.acao, 'marcar');
  assert.equal(c.itens[0].nome.toLowerCase(), 'cafe');
  assert.equal(c.itens[0].preco, 18.9);
});

test('remover e desmarcar', () => {
  assert.equal(interpretar('tira o detergente').acao, 'remover');
  assert.equal(interpretar('desmarca o leite').acao, 'desmarcar');
  assert.equal(interpretar('limpa os marcados').acao, 'limpar_marcados');
});

test('preço falado', () => {
  let c = interpretar('o arroz custou 25,90');
  assert.equal(c.acao, 'preco'); assert.equal(c.itens[0].preco, 25.9);
  c = interpretar('arroz vinte e cinco e noventa reais');
  assert.equal(c.acao, 'preco'); assert.equal(c.itens[0].preco, 25.9);
  c = interpretar('banana 6,99 o quilo');
  assert.equal(c.acao, 'preco'); assert.equal(c.itens[0].porKg, true);
});

test('resumo', () => {
  assert.equal(resumo(interpretar('adiciona 2 leites e sabão em pó')), 'Adicionado: 2 Leite e Sabão em pó');
});
