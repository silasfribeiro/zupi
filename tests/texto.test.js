import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizar, numerosPorExtenso, singular, chave, semelhanca, maisParecido, paraNumero } from '../js/texto.js';

test('normalizar tira acento e pontuação, mantém decimais', () => {
  assert.equal(normalizar('Sabão em Pó, R$ 4,99!'), 'sabao em po r$ 4,99');
});

test('números por extenso', () => {
  assert.equal(numerosPorExtenso('dois leites'), '2 leites');
  assert.equal(numerosPorExtenso('vinte e cinco reais'), '25 reais');
  assert.equal(numerosPorExtenso('cento e vinte e cinco'), '125');
  assert.equal(numerosPorExtenso('mil e quinhentos'), '1500');
  assert.equal(numerosPorExtenso('vinte e cinco e noventa'), '25 e 90');
  assert.equal(numerosPorExtenso('um leite e uma manteiga'), '1 leite e 1 manteiga');
});

test('singular de produtos', () => {
  assert.equal(singular('leites'), 'leite');
  assert.equal(singular('pães'), 'pão');
  assert.equal(singular('limões'), 'limão');
  assert.equal(singular('ovos'), 'ovo');
  assert.equal(singular('papéis'), 'papel');
  assert.equal(singular('arroz'), 'arroz');
  assert.equal(singular('molho de tomates'), 'molho de tomates');
  assert.equal(singular('nozes'), 'noz');
  assert.equal(singular('pão francês'), 'pão francês');
  assert.equal(singular('pães franceses'), 'pão frances');
});

test('chave junta variações', () => {
  assert.equal(chave('Os Pães'), chave('pão'));
  assert.equal(chave('Sabão em Pó'), 'sabao em po');
});

test('semelhança acha o item certo', () => {
  assert.ok(semelhanca('arroz', 'Arroz integral') > 0.6);
  assert.ok(semelhanca('arroz', 'Feijão') < 0.3);
  const itens = [{ nome: 'Arroz integral' }, { nome: 'Feijão preto' }, { nome: 'Sabão em pó' }];
  assert.equal(maisParecido('o arroz', itens).nome, 'Arroz integral');
  assert.equal(maisParecido('sabão', itens).nome, 'Sabão em pó');
  assert.equal(maisParecido('cerveja', itens), null);
});

test('paraNumero', () => {
  assert.equal(paraNumero('1.234,50'), 1234.5);
  assert.equal(paraNumero('4.99'), 4.99);
  assert.equal(paraNumero('R$ 12,90'), 12.9);
});
