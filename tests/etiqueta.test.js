import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lerEtiqueta, precoEfetivo } from '../js/etiqueta.js';

test('maior número é o preço', () => {
  const r = lerEtiqueta({ texto: 'ARROZ TIO JOAO 5KG R$ 25,90 COD 123 0,52', palavras: [
    { texto: 'ARROZ', altura: 20 }, { texto: 'TIO', altura: 20 }, { texto: 'JOAO', altura: 20 }, { texto: '5KG', altura: 20 },
    { texto: 'R$', altura: 30 }, { texto: '25,90', altura: 80 }, { texto: '0,52', altura: 12 },
  ] });
  assert.equal(r.preco, 25.9);
  assert.equal(r.porKg, false);
});

test('centavos pequenos ao lado', () => {
  const r = lerEtiqueta({ texto: 'CAFE 18 90', palavras: [{ texto: 'CAFE', altura: 20 }, { texto: '18', altura: 90 }, { texto: '90', altura: 40 }] });
  assert.equal(r.preco, 18.9);
});

test('de/por, kg, leve pague e atacado', () => {
  assert.equal(lerEtiqueta('Picanha de R$ 89,90 por R$ 69,90 /kg').preco, 69.9);
  assert.equal(lerEtiqueta('Picanha de R$ 89,90 por R$ 69,90 /kg').de, 89.9);
  assert.equal(lerEtiqueta('Picanha R$ 69,90 /kg').porKg, true);
  const lp = lerEtiqueta('Iogurte LEVE 3 PAGUE 2 R$ 3,00');
  assert.deepEqual([lp.leve, lp.pague], [3, 2]);
  assert.equal(precoEfetivo(lp, 3), 2);
  const at = lerEtiqueta('Refrigerante R$ 9,99 a partir de 3 un R$ 8,49');
  assert.deepEqual(at.atacado, { min: 3, preco: 8.49 });
  assert.equal(precoEfetivo(at, 4), 8.49);
  assert.equal(precoEfetivo(at, 1), 9.99);
});

test('sem preço', () => {
  assert.equal(lerEtiqueta('sem numeros aqui'), null);
});

// "Goma de tapioca 1kg, Preço por unidade R$ 9,89", com números miúdos à direita.
// O leitor perdeu a vírgula ("989") e leu um "22" solto no texto miúdo: saía 989,22.
const goma = (numero, miudo = { texto: '22', x: 489, y: 1133, altura: 7, largura: 14 }) => ({
  texto: `GOMA DE TAPIOCA 1kg Preço Por Unidade R$ ${numero} ${miudo.texto}`,
  palavras: [
    { texto: 'TAPIOCA', x: 380, y: 1066, altura: 20, largura: 50 }, { texto: '1kg', x: 528, y: 1068, altura: 16, largura: 18 },
    { texto: 'Unidade', x: 410, y: 1103, altura: 13, largura: 46 }, { texto: 'R$', x: 351, y: 1148, altura: 12, largura: 18 },
    { texto: numero, x: 401, y: 1131, altura: 27, largura: 61 }, miudo,
  ],
});

test('número miúdo ao lado não vira centavos, e vírgula perdida volta', () => {
  assert.equal(lerEtiqueta(goma('989')).preco, 9.89);
  assert.equal(lerEtiqueta(goma('9,89')).preco, 9.89);
  assert.equal(lerEtiqueta(goma('989')).porKg, false);
  assert.equal(lerEtiqueta('R$ 989 22 GOMA TAPIOCA 1kg').preco, 989.22); // sem posições não dá para saber...
  assert.ok(lerEtiqueta('R$ 989 22 GOMA TAPIOCA 1kg').alternativas.includes(9.89)); // ...mas 9,89 aparece para tocar
  assert.ok(lerEtiqueta(goma('989,22')).alternativas.includes(9.89));
});

test('centavos sobrescritos encostados continuam valendo', () => {
  const p = (inteiro, larg) => lerEtiqueta({ texto: '', palavras: [
    { texto: 'R$', x: 10, y: 50, altura: 20, largura: 20 }, { texto: inteiro, x: 40, y: 20, altura: 80, largura: larg },
    { texto: '500g', x: 10, y: 0, altura: 12, largura: 30 }, { texto: '90', x: 44 + larg, y: 22, altura: 36, largura: 40 },
  ] }).preco;
  assert.equal(p('18', 90), 18.9);
  assert.equal(p('129', 130), 129.9);
});

// Dois queijos (0,272 kg e 0,248 kg, os dois a 36,90 o kg), com o tipo de erro que o OCR comete.
test('etiqueta da balança: total é o preço, com peso e preço por kg', () => {
  const p = (texto, altura) => ({ texto, altura });
  let r = lerEtiqueta({ texto: '', palavras: [p('30/18', 12), p('1OADE', 28), p('0,010', 14), p('0,272:', 13), p('36,90', 14), p('8', 35), p('10,04', 53), p('22%', 22)] });
  assert.equal(r.preco, 10.04); assert.equal(r.porKg, false);
  assert.deepEqual(r.pacotes, [{ qtd: 272, unidade: 'g', total: 10.04, porKg: 36.9 }]);
  r = lerEtiqueta({ texto: '', palavras: [p('0.010k', 21), p('0.272ka', 22), p('36,90', 21), p('10,04', 83), p('0.010kg', 21), p('0.248kg', 21), p('9,15', 88)] });
  assert.deepEqual(r.pacotes.map(x => [x.qtd, x.total]), [[272, 10.04], [248, 9.15]]);
});

test('etiqueta da balança com um número que não deu para ler', () => {
  const p = (texto, altura) => ({ texto, altura });
  let r = lerEtiqueta({ texto: 'TARA: PESO: 0,272kg TOTAL 10,04', palavras: [p('0,010kg', 12), p('0,272kg', 12), p('10,04', 53)] });
  assert.deepEqual([r.preco, r.qtd, r.unidade], [10.04, 272, 'g']);
  r = lerEtiqueta({ texto: 'TARA: PESO: 36,90 TOTAL 10,04', palavras: [p('36,90', 12), p('10,04', 53)] });
  assert.deepEqual([r.preco, r.qtd], [10.04, 272]);
  r = lerEtiqueta({ texto: 'TARA: PESO. 9,15', palavras: [p('TARA', 17), p('9,15', 56), p('29', 14)] });
  assert.equal(r.preco, 9.15); assert.ok(!r.pacotes);
});

test('etiqueta comum não vira balança', () => {
  assert.ok(!lerEtiqueta('Arroz 5kg R$ 25,90 5,18 o kg').pacotes);
  assert.ok(!lerEtiqueta('Refrigerante R$ 9,99 a partir de 3 un R$ 8,49').pacotes);
});
