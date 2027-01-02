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

test('creme de comida vai para a comida; creme de pele e de cabelo, para a higiene', () => {
  const casos = {
    frios: ['Creme de ricota', 'Creme de ricota light', 'Creme de leite', 'Creme de leite fresco', 'Creme de queijo', 'Creme azedo', 'Creme vegetal', 'Creme chantilly'],
    mercearia: ['Creme de cebola', 'Creme de milho', 'Creme de galinha e milho', 'Creme de palmito', 'Creme de amendoim', 'Creme de alho'],
    doces: ['Creme de avelã', 'Creme de avelã Nutella', 'Creme de chocolate', 'Biscoito creme'],
    higiene: ['Creme', 'Cremes', 'Creme dental', 'Creme dental Colgate', 'Creme hidratante', 'Creme hidratante de aveia', 'Creme para as mãos', 'Creme para os pés', 'Creme de pentear',
      'Creme de barbear', 'Creme de cabelo', 'Creme facial', 'Creme corporal de amêndoas', 'Creme Nivea', 'Creme Skala mel', 'Creme de pele com água de coco', 'Creme Xyzabc'],
  };
  for (const [cat, nomes] of Object.entries(casos)) for (const nome of nomes) assert.equal(categorizar(nome), cat, nome);
  assert.equal(categorizar('Creme de ricota', { 'creme de ricota': 'higiene' }), 'higiene', 'a escolha da pessoa vale mais');
});
