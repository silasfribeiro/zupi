import { test } from 'node:test';
import assert from 'node:assert/strict';
import { completar } from '../js/sugerir.js';
import { interpretar } from '../js/voz.js';

const nomes = (t, o) => completar(t, o).map(x => x.nome);

test('completa pelo começo do nome, com acento', () => {
  assert.equal(nomes('fei')[0], 'Feijão');
  assert.ok(nomes('caf').includes('Café'));
  assert.ok(nomes('higi').includes('Papel higiênico'), 'acha também no meio do nome');
});

test('o que a pessoa já compra vem primeiro', () => {
  assert.equal(nomes('lei', { conhecidos: ['Leite de aveia'] })[0], 'Leite de aveia');
});

test('completa só o último item e mantém a quantidade', () => {
  assert.equal(completar('arroz, 2 lei')[0].frase, 'arroz, 2 Leite');
  assert.equal(completar('arroz e fei')[0].frase, 'arroz e Feijão');
  assert.equal(completar('300 g de presu')[0].frase, '300 g de Presunto');
  assert.equal(completar('arroz,fei')[0].frase, 'arroz, Feijão');
});

test('a frase completa vira os itens certos', () => {
  const r = interpretar(completar('arroz, 2 lei')[0].frase);
  assert.deepEqual(r.itens.map(i => [i.nome, i.qtd]), [['Arroz', 1], ['Leite', 2]]);
});

test('não repete o que já está na lista, nem sugere com uma letra ou num comando', () => {
  assert.ok(!nomes('fei', { naLista: ['Feijão'] }).includes('Feijão'));
  assert.deepEqual(nomes('f'), []);
  assert.deepEqual(nomes(''), []);
  assert.deepEqual(nomes('tira o arr'), []);
});
