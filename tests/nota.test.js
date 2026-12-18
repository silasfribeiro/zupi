import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lerNota, conferir, combina, lerQrNfce } from '../js/nota.js';

const CUPOM = `SUPERMERCADO EXEMPLO LTDA
CNPJ 00.000.000/0001-00
DOCUMENTO AUXILIAR DA NOTA FISCAL DE CONSUMIDOR ELETRONICA
001 7891000100103 LEITE UHT INTEGRAL ITALAC 1L 2 UN X 4,99 9,98
002 7896006711117 ARROZ TIO JOAO T1 5KG 1 UN X 27,90 27,90
003 7891024134702 DET LIQ YPE NEUTRO 500ML
1 UN X 2,49 2,49
004 7891024134702 DET LIQ YPE NEUTRO 500ML 1 UN X 2,49 2,49
005 7894900011517 REFRIG COCA COLA 2L 1 UN X 10,99 10,99
DESCONTO ITEM 005 -1,00
006 7891000053508 BISC RECH OREO 90G 1 UN X 3,99 3,99
Qtd. total de itens 7
Valor total R$ 57,84
Descontos R$ 1,00
Valor a pagar R$ 56,84
Cartao de Credito 56,84`;

test('lê os itens do cupom', () => {
  const n = lerNota(CUPOM);
  assert.equal(n.itens.length, 6);
  assert.deepEqual(n.itens[0], { n: 1, codigo: '7891000100103', descricao: 'LEITE UHT INTEGRAL ITALAC 1L', qtd: 2, unidade: 'un', unit: 4.99, total: 9.98 });
  assert.equal(n.itens[2].descricao, 'DET LIQ YPE NEUTRO 500ML');
  assert.equal(n.total, 57.84);
  assert.equal(n.descontoTotal, 1);
  assert.equal(n.aPagar, 56.84);
  assert.equal(n.descontos.length, 1);
});

test('combina nomes da lista com o cupom', () => {
  assert.ok(combina('Leite', 'LEITE UHT INTEGRAL ITALAC 1L') >= 0.8);
  assert.ok(combina('Detergente', 'DET LIQ YPE NEUTRO 500ML') >= 0.8);
  assert.ok(combina('Refrigerante', 'REFRIG COCA COLA 2L') >= 0.8);
  assert.ok(combina('Arroz', 'LEITE UHT INTEGRAL') < 0.5);
});

test('conferência aponta a mais, duplicado, não veio e não marcado', () => {
  const n = lerNota(CUPOM);
  const marcados = [
    { id: 'a', nome: 'Leite', qtd: 2, preco: 4.99 },
    { id: 'b', nome: 'Arroz', qtd: 1, preco: 25.90 },   // etiqueta 25,90, cobrado 27,90
    { id: 'c', nome: 'Detergente', qtd: 1, preco: 2.49 }, // passou 2 vezes
    { id: 'd', nome: 'Refrigerante', qtd: 1, preco: 10.99 },
    { id: 'e', nome: 'Sabão em pó', qtd: 1, preco: 15 },  // não veio
  ];
  const r = conferir(marcados, n);
  const tipo = (id) => r.linhas.find(l => l.item?.id === id)?.tipo;
  assert.equal(tipo('a'), 'ok');
  assert.equal(tipo('b'), 'a_mais');
  assert.equal(r.linhas.find(l => l.item?.id === 'b').diferenca, 2);
  assert.equal(tipo('c'), 'duplicado');
  assert.equal(tipo('d'), 'ok');
  assert.equal(tipo('e'), 'nao_veio');
  assert.ok(r.linhas.some(l => l.tipo === 'nao_marcado' && /OREO/.test(l.texto)));
  assert.equal(r.problemas, 3);
  assert.equal(r.economia, 1);
  assert.equal(r.cobradoAMais, 4.49);
});

test('QR da NFC-e', () => {
  const q = lerQrNfce('https://www.fazenda.sp.gov.br/nfce/qrcode?p=35241200000000000100650010000123451000123456|2|1|1|abc');
  assert.equal(q.chave.length, 44);
  assert.equal(q.uf, '35');
  assert.equal(lerQrNfce('nada'), null);
});
