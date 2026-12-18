import { test } from 'node:test';
import assert from 'node:assert/strict';
import { categorizar } from '../js/categorias.js';

test('categorias de produtos comuns', () => {
  const casos = {
    'Leite': 'frios', 'Sabão em pó': 'limpeza', 'Arroz': 'mercearia', 'Banana': 'hortifruti', 'Pão francês': 'padaria',
    'Coca-Cola 2L': 'bebidas', 'Papel higiênico': 'higiene', 'Peito de frango': 'acougue', 'Leite condensado Moça': 'frios',
    'Ração de gato': 'pet', 'Sorvete': 'congelados', 'Café': 'matinais', 'Biscoito recheado': 'doces',
  };
  for (const [nome, cat] of Object.entries(casos)) assert.equal(categorizar(nome), cat, nome);
});

test('produto desconhecido e correção do usuário', () => {
  assert.equal(categorizar('Xyzabc'), 'outros');
  assert.equal(categorizar('Xyzabc', { xyzabc: 'limpeza' }), 'limpeza');
});
