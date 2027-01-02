import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lerNota, conferir, combina, lerQrNfce, juntarLeituras, acertarNota, corrigirLinha } from '../js/nota.js';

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

// Cupom inventado, com o tipo de erro que o leitor comete em cupom de linhas encostadas.
const A = ['ITEM | COD | DESC | QTDE | UN | VL. UNIT', '0o1 10203 PAO CASEIRO', '0,358 Ka x 20,00 7,16', '002 5544 MUSS FATIADA PD', '0,460 Kg x 40,00 16,00',
  'Desconto no 1ten 2 - 4,00', '003 5544 HUSS FATIADA PD', '0,250 kg x 40,00 10,00', 'Desconto no item 3 - 2,50', '004 7890000000017 TAPIOCA 1kg', '2,000 PC x 8,50 17 00',
  'QTD. TOTAL DE ITENS 5', 'VALOR TOTAL R$ 10,16', 'DESCONTO R$ 6,50', 'VALOR A PAGAR R$ 43,66', 'Cart Credito 43,66'];
const B = [...A]; B[2] = '0,338 Kg x 20,00 7,16'; B[4] = '0,400 Kg x 40,00 16,00'; B[6] = '003 5544 MUSS FATIADA PD'; B[12] = 'VALOR TCTAL R$ 50,16';

test('junta duas leituras: a conta de cada item acha o dígito errado', () => {
  const j = juntarLeituras([A, B]);
  assert.deepEqual([j.itens, j.conferem, j.fechou], [4, 4, true]);
  const n = lerNota(j.texto);
  assert.deepEqual(n.itens.map(i => [i.qtd, i.unit, i.total]), [[0.358, 20, 7.16], [0.4, 40, 16], [0.25, 40, 10], [2, 8.5, 17]]);
  assert.match(n.itens[0].descricao, /PAO CASEIRO/);
  assert.deepEqual([n.total, n.descontoTotal, n.aPagar], [50.16, 6.5, 43.66]);
  assert.deepEqual(n.descontos.map(d => [d.item, d.valor]), [[1, 4], [2, 2.5]]);
});

test('dois pacotes de queijo casam com um item, já com o desconto', () => {
  const n = lerNota(juntarLeituras([A, B]).texto);
  const r = conferir([{ id: 'p', nome: 'Pão', qtd: 1, preco: 7.16 }, { id: 'q', nome: 'Queijo', qtd: 650, unidade: 'g', preco: 19.5, pacote: true }, { id: 't', nome: 'Tapioca', qtd: 2, preco: 8.5 }], n);
  assert.equal(r.problemas, 0);
  assert.equal(r.linhas.find(l => l.item?.id === 'q').totalNota, 19.5);
  assert.equal(r.linhas.filter(l => l.tipo === 'nao_marcado').length, 0);
});

test('nomes que o cupom escreve de outro jeito', () => {
  assert.ok(combina('Queijo', 'MUSS FATIADA PD') >= 0.6);
  assert.ok(combina('Pasta de dente', 'CR D MENTA 90G') >= 0.6);
  assert.ok(combina('Queijo', 'PAO CASEIRO') < 0.6);
});

test('leitura que não é cupom não inventa item', () => {
  const j = juntarLeituras([['bom dia', 'rua 12', 'x']]);
  assert.deepEqual([j.itens, j.fechou], [0, false]);
});

test('hortifruti com outro nome na nota', () => {
  for (const [a, b] of [['Banana', 'BANANA NANICA KG'], ['Mexerica', 'TANG PONKAN KG'], ['Mandioca', 'AIPIM KG'], ['Pimentão', 'PIM VERDE KG'], ['Mamão papaia', 'MAMAO HAVAI KG']]) assert.ok(combina(a, b) >= 0.6, a + ' / ' + b);
  assert.ok(combina('Maçã', 'MAC ESPAGUETE 500G') < 0.6);
});

// ---------------------------------------------------------------- Ligar itens, com nomes e valores inventados
const li = (descricao, qtd, unit, unidade = 'un', codigo = null) => ({ descricao, qtd, unit, total: Math.round(qtd * unit * 100) / 100, unidade, codigo });
const notaDe = (itens, impresso) => { const s = Math.round(itens.reduce((t, i) => t + i.total, 0) * 100) / 100; return { itens, descontos: [], somaItens: s, impresso: impresso === undefined ? s : impresso, total: impresso ?? s, aPagar: impresso ?? s }; };
const so = (r, id) => r.linhas.find(l => l.item?.id === id);

test('nomes com alternativas, marca e letra trocada pelo leitor', () => {
  for (const [a, b] of [['Carne (acém, músculo ou paleta)', 'CNE MUSCULO BOV kg'], ['Requeijão copo', 'REG CREMOSO 180G'], ['Leite', 'LITE INTEG 1L'], ['Sabão líquido', 'L ROUPA ALVO 2L'],
    ['Sabão alvo', 'LAVA ROUPA ALVO 2L'], ['Peito ou coxa de frango', 'COXA FGO kg'], ['Macarrão', 'MAC PARAF 500G'], ['Salsicha', 'SALSIC HOT DOG']]) assert.ok(combina(a, b) >= 0.6, a + ' / ' + b);
  for (const [a, b] of [['Macarrão', 'MACA GALA kg'], ['Maçã', 'MACARR PARAF 500G'], ['Salsicha', 'SAL REFINADO 1KG'], ['Melancia', 'MEL SILVESTRE 300G'], ['Sabão em pó', 'AMAC ROUPA 2L'], ['Cafeteira', 'CAFE TORRADO 500G']]) assert.ok(combina(a, b) < 0.6, a + ' / ' + b);
});

test('sem o nome na nota: a mesma quantidade e o mesmo preço ligam, à vista', () => {
  const r = conferir([{ id: 's', nome: 'Suco', qtd: 3, preco: 6.35 }, { id: 'a', nome: 'Arroz', qtd: 1, preco: 21.9 }], notaDe([li('ZIBRA 1L UVA', 3, 6.35), li('ARROZ BRANCO 5KG', 1, 21.9)]));
  assert.deepEqual([so(r, 's').tipo, so(r, 's').peloValor, so(r, 's').nota[0].descricao], ['ok', true, 'ZIBRA 1L UVA']);
  assert.equal(so(r, 'a').peloValor, undefined, 'pelo nome não precisa do selo');
  assert.equal(r.problemas, 0);
  // "Não é este" desfaz, e o aviso volta
  const d = conferir([{ id: 's', nome: 'Suco', qtd: 3, preco: 6.35, naoSao: ['ZIBRA 1L UVA'] }], notaDe([li('ZIBRA 1L UVA', 3, 6.35)]));
  assert.deepEqual([so(d, 's').tipo, so(d, 's').sugestao, d.linhas.at(-1).tipo], ['nao_veio', undefined, 'nao_marcado']);
});

test('item que não veio continua avisado, mesmo com um valor igual na nota', () => {
  const faltou = (item, linhas) => { const r = conferir([{ id: 'x', ...item }], notaDe(linhas)); assert.equal(so(r, 'x').tipo, 'nao_veio', item.nome + ' / ' + linhas[0].descricao); assert.equal(r.problemas, 1); return so(r, 'x').sugestao?.descricao; };
  assert.equal(faltou({ nome: 'Suco', qtd: 1, preco: 6.35 }, [li('ZIBRA 1L UVA', 1, 6.35)]), 'ZIBRA 1L UVA', 'uma unidade: só sugere');
  assert.equal(faltou({ nome: 'Suco', qtd: 2, preco: 6.35 }, [li('DET NEUTRO 500ML', 2, 6.35)]), undefined, 'outro corredor');
  assert.equal(faltou({ nome: 'Suco', qtd: 2, preco: 6.35 }, [li('CERV LATA 350', 2, 6.35)]), 'CERV LATA 350', 'é um produto conhecido, com outro nome');
  assert.equal(faltou({ nome: 'Suco', qtd: 2, preco: 6.35 }, [li('ZIBRA UVA', 2, 6.35), li('KORA 900', 2, 6.35)]), undefined, 'duas linhas servem');
  assert.equal(faltou({ nome: 'Suco', qtd: 2, preco: 6.35 }, [li('ZIBRA UVA', 1, 12.7)]), undefined, 'só o total bate');
  assert.equal(faltou({ nome: 'Suco', qtd: 2, preco: 6.35 }, [li('ZIBRA UVA', 2, 6.45)]), undefined, 'preço diferente');
  assert.equal(faltou({ nome: 'Detergente', qtd: 2, preco: 9.9 }, [li('XX 77 kg', 2, 9.9, 'kg')]), undefined);
  // Dois itens da lista com o mesmo preço, uma linha só: não dá para saber qual veio
  const r = conferir([{ id: '1', nome: 'Suco', qtd: 2, preco: 6.35 }, { id: '2', nome: 'Chocolate', qtd: 2, preco: 6.35 }], notaDe([li('ZIBRA 200', 2, 6.35)]));
  assert.deepEqual(r.linhas.map(l => l.tipo), ['nao_veio', 'nao_veio', 'nao_marcado']);
});

test('peso exato e pedaço do nome também ligam pelo valor', () => {
  const r = conferir([{ id: 'c', nome: 'Picanha', qtd: 612, unidade: 'g', preco: 42.82, pacote: true }, { id: 'b', nome: 'Pão de forma Zibra', qtd: 1, preco: 9.35 }],
    notaDe([li('CORTE NOBRE BJ', 0.612, 69.97, 'kg'), li('ZIBRA TRAD 500G', 1, 9.35)]));
  assert.deepEqual([so(r, 'c').peloValor, so(r, 'b').peloValor, r.problemas], [true, true, 0]);
});

// Leituras de uma foto, com dígitos trocados em lugares diferentes. O total impresso é 53,37.
const leituras = (x) => [
  ['001 7890000000024 ARROZ ZIBRA 5KG', `1,000 Un x ${x[0]} ${x[1]}`, '002 7890000000031 KORA 1L UVA', '3,000 Un x 6,35 19,05', '003 7890000000048 CR RICOTA MINA 300G', `1,000 Pt x ${x[2]} ${x[3]}`, 'QTD. TOTAL DE ITENS 5', `VALOR TOTAL R$ ${x[4]}`, 'VALOR A PAGAR R$ 53,37', 'Cart Credito 53,37'],
];

test('o total impresso mostra qual item foi lido errado', () => {
  // 21,49 lido 21,48 no total do item, e 12,83 lido 12,63
  const j = juntarLeituras([...leituras(['21,49', '21,48', '12,63', '12,63', '53,37']), ...leituras(['21,49', '21,48', '12,83', '12,63', '3,37']), ...leituras(['21,48', '21,49', '12,63', '12,83', '53,37'])]);
  const n = lerNota(j.texto);
  assert.deepEqual(n.itens.map(i => i.total), [21.49, 19.05, 12.83]);
  assert.deepEqual([j.fechou, n.total, n.aPagar, n.impresso], [true, 53.37, 53.37, 53.37]);
});

test('unidade inteira: 1 × 21,49 não dá 21,48', () => {
  const j = juntarLeituras([...leituras(['21,49', '21,48', '12,83', '12,83', '53,37']), ...leituras(['21,49', '21,48', '12,83', '12,83', '53,37'])]);
  assert.deepEqual([lerNota(j.texto).itens[0].total, j.fechou], [21.49, true]);
});

test('a soma não fecha e não dá para saber onde: fica o impresso, com aviso', () => {
  const L = leituras(['21,49', '21,49', '12,83', '12,83', '53,37']).map(l => l.filter((_, i) => i !== 2 && i !== 3)); // uma linha ficou fora da foto
  const n = lerNota(juntarLeituras([...L, ...L]).texto);
  assert.deepEqual([n.itens.length, n.total, n.somaItens], [2, 53.37, 34.32]);
  const r = conferir([{ id: 'a', nome: 'Arroz', qtd: 1, preco: 21.49 }, { id: 'r', nome: 'Creme de ricota', qtd: 1, preco: 12.83 }], n);
  assert.deepEqual([r.soma, r.problemas], [{ lidos: 34.32, impresso: 53.37 }, 1]);
});

test('nota já guardada: o preço marcado e a conta acertam os dígitos', () => {
  const marcados = [{ id: 'a', nome: 'Arroz', qtd: 1, preco: 21.49 }, { id: 'r', nome: 'Creme de ricota', qtd: 1, preco: 12.83 }];
  // Guardada pela 1.2: sem o total impresso, só a soma dos itens
  const velha = { ...notaDe([{ ...li('ARROZ ZIBRA', 1, 21.49), total: 21.48 }, li('CR RICOTA', 1, 12.63)]), impresso: undefined };
  const n = acertarNota(velha, marcados);
  assert.deepEqual([n.itens[0].total, n.total, n.aPagar], [21.49, 34.12, 34.12]);
  const r = conferir(marcados, n);
  assert.deepEqual([so(r, 'a').tipo, so(r, 'r').tipo], ['ok', 'leitura'], 'sem prova, pergunta');
  const certa = corrigirLinha(n, 1, { unit: 12.83 });
  assert.deepEqual([certa.total, conferir(marcados, certa).problemas], [34.32, 0]);
  assert.equal(conferir(marcados, corrigirLinha(n, 1, { unit: 12.63 })).problemas, 0, 'a pessoa confirmou o que foi lido');
  assert.equal(acertarNota({ ...notaDe([li('ARROZ ZIBRA', 1, 21.48)]), impresso: null }, marcados).total, 21.49, 'um centavo: 9 lido como 8');
  assert.equal(acertarNota(notaDe([li('ARROZ ZIBRA', 1, 21.48)]), marcados).total, 21.48, 'com o total impresso confirmando, fica o da nota');
  // Com o total impresso, a diferença diz qual é
  assert.deepEqual(acertarNota(notaDe([li('ARROZ ZIBRA', 1, 21.49), li('CR RICOTA', 1, 12.63)], 34.32), marcados).itens[1].total, 12.83);
  // Com a soma batendo, o preço mais baixo é de verdade
  assert.equal(so(conferir(marcados, notaDe([li('ARROZ ZIBRA', 1, 21.49), li('CR RICOTA', 1, 12.63)])), 'r').tipo, 'ok');
});

test('cobrado a mais de verdade não some por causa do preço marcado', () => {
  const marcados = [{ id: 'r', nome: 'Creme de ricota', qtd: 1, preco: 12.83 }];
  const r = conferir(marcados, acertarNota(notaDe([li('CR RICOTA', 1, 13.83)]), marcados));
  assert.deepEqual([so(r, 'r').tipo, so(r, 'r').duvida, r.cobradoAMais], ['a_mais', undefined, 1]);
  const semTotal = conferir(marcados, acertarNota(notaDe([li('CR RICOTA', 1, 13.83)], null), marcados));
  assert.deepEqual([so(semTotal, 'r').tipo, so(semTotal, 'r').duvida], ['a_mais', true]);
});
