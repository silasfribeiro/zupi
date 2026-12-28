// Conferência da nota fiscal (NFC-e / cupom): lê o texto do OCR e compara com o que foi
// marcado na compra. Aponta item cobrado a mais, cobrado duas vezes, que não veio na nota,
// que veio sem estar na lista, e os descontos.
// Módulo puro, testado em tests/nota.test.js.
import { normalizar, paraNumero, chave, parecidas } from './texto.js';
import { ehPeso, valorDe } from './peso.js';

// Abreviações comuns nos cupons dos mercados.
const ABREV = {
  lte: 'leite', lt: 'leite', ite: 'leite', qjo: 'queijo', qj: 'queijo', mus: 'mussarela', muss: 'mussarela', mussar: 'mussarela',
  pres: 'presunto', mort: 'mortadela', iog: 'iogurte', req: 'requeijao', marg: 'margarina', mant: 'manteiga',
  refri: 'refrigerante', refrig: 'refrigerante', ref: 'refrigerante', bisc: 'biscoito', bolach: 'bolacha', achoc: 'achocolatado',
  choc: 'chocolate', acuc: 'acucar', acu: 'acucar', acucar: 'acucar', feij: 'feijao', fj: 'feijao', arr: 'arroz', mac: 'macarrao',
  macarr: 'macarrao', esp: 'espaguete', farin: 'farinha', far: 'farinha', ol: 'oleo', ole: 'oleo', azeit: 'azeite',
  det: 'detergente', deterg: 'detergente', sab: 'sabao', sabon: 'sabonete', amac: 'amaciante', desinf: 'desinfetante',
  agua: 'agua', ag: 'agua', sanit: 'sanitaria', pap: 'papel', hig: 'higienico', papel: 'papel', cr: 'creme', dent: 'dental',
  desod: 'desodorante', sh: 'shampoo', shamp: 'shampoo', cond: 'condicionador', abs: 'absorvente', fra: 'fralda', frald: 'fralda',
  fgo: 'frango', frg: 'frango', frang: 'frango', cne: 'carne', car: 'carne', bov: 'bovina', moid: 'moida', lingu: 'linguica',
  ling: 'linguica', calab: 'calabresa', salsic: 'salsicha', cerv: 'cerveja', cerj: 'cerveja', vinh: 'vinho', suc: 'suco',
  cafe: 'cafe', caf: 'cafe', torr: 'torrado', cha: 'cha', cond_: 'condensado', condens: 'condensado', ext: 'extrato',
  tom: 'tomate', mol: 'molho', maion: 'maionese', temp: 'tempero', bat: 'batata', ceb: 'cebola', cen: 'cenoura', ban: 'banana',
  lar: 'laranja', lim: 'limao', alf: 'alface', ovos: 'ovo', ovo: 'ovo', pao: 'pao', fr: 'frances', forma: 'forma',
  integ: 'integral', int: 'integral', desn: 'desnatado', semid: 'semidesnatado', uht: '', pct: '', un: '', kg: '', cx: '', lt_: '',
};

const QTD_PRECO = /(\d+(?:[.,]\d{1,3})?)\s*(un|und|unid|kg|g|l|lt|pc|pct|cx|fd|dz|bd)?\.?\s*[xX*×]\s*(?:r\$\s*)?(\d{1,5}[.,]\d{2})\s+(?:r\$\s*)?(-?\d{1,6}[.,]\d{2})\b/i;
const QTD_PRECO_SEM_X = /(\d+(?:[.,]\d{1,3})?)\s+(un|und|unid|kg|pc|pct|cx|fd|dz)\.?\s+(\d{1,5}[.,]\d{2})\s+(-?\d{1,6}[.,]\d{2})\b/i;
const INICIO_ITEM = /^\s*(\d{1,3})\s+(?:(\d{4,14})\s+)?([a-zA-ZÀ-ú].*)$/;

const corrigirOcr = (s) => String(s)
  .replace(/(?<=\d)[oO](?=\d|[.,])|(?<=[.,])[oO]|(?<=\d[.,]\d)[oO]/g, '0')
  .replace(/(?<=\d)[lI](?=\d)/g, '1')
  .replace(/(\d)\s*,\s*(\d{2})\b/g, '$1,$2');

/**
 * Lê o texto do cupom. Devolve { itens: [{ n, codigo, descricao, qtd, unidade, unit, total }],
 * descontos: [{ descricao, valor, item? }], total, descontoTotal, aPagar }.
 */
export function lerNota(texto) {
  const linhas = String(texto ?? '').split(/\r?\n/).map(l => corrigirOcr(l).trim()).filter(Boolean);
  const itens = [], descontos = [];
  let total = null, descontoTotal = null, aPagar = null;
  let pendente = null; // item cuja descrição veio numa linha e o preço na seguinte

  for (const l of linhas) {
    const n = normalizar(l);
    const valorNaLinha = () => { const m = l.match(/(-?\d{1,6}[.,]\d{2})(?!.*\d[.,]\d{2})/); return m ? Math.abs(paraNumero(m[1])) : null; };

    if (/\b(valor a pagar|total a pagar|a pagar)\b/.test(n)) { aPagar = valorNaLinha(); pendente = null; continue; }
    if (/\bdescontos?\b/.test(n) && /\b(total|r\$|valor)\b/.test(n) && !INICIO_ITEM.test(l)) { descontoTotal = valorNaLinha(); continue; }
    if (/\b(desc|desconto|promo|promocao|economia)\b/.test(n)) {
      const v = valorNaLinha();
      if (v) descontos.push({ descricao: l, valor: v, item: itens.length ? itens.length - 1 : null });
      continue;
    }
    if (/\b(valor total|total r\$|^total\b|subtotal|vl total|valor dos produtos)\b/.test(n) && !/\bitens\b/.test(n)) {
      const v = valorNaLinha(); if (v != null && total == null) total = v; pendente = null; continue;
    }
    if (/\b(qtd total|quantidade total|forma de pagamento|cartao|dinheiro|troco|pix|credito|debito|cpf|consumidor|chave de acesso|protocolo|tributos|lei 12741|nfc e|danfe)\b/.test(n)) {
      pendente = null; continue;
    }

    const qp = l.match(QTD_PRECO) || l.match(QTD_PRECO_SEM_X);
    // Linha só com "1 UN X 2,49 2,49": é o preço do item da linha anterior.
    if (qp && pendente && !/[a-z]{3}/i.test(l.slice(0, l.indexOf(qp[0])))) { itens.push(completar(pendente, qp)); pendente = null; continue; }
    const ini = l.match(INICIO_ITEM);
    if (ini) {
      let desc = ini[3];
      if (qp) desc = desc.slice(0, Math.max(0, desc.indexOf(qp[0]))).trim() || desc;
      const it = { n: Number(ini[1]), codigo: ini[2] && !/^0+$/.test(ini[2]) ? ini[2] : null, // 0000: código que não deu para ler
        descricao: limparDescricao(desc) };
      if (qp) { itens.push(completar(it, qp)); pendente = null; }
      else pendente = it;
      continue;
    }
    if (qp && pendente) { itens.push(completar(pendente, qp)); pendente = null; continue; }
    if (qp && !pendente) {
      // Linha só com descrição e preço, sem número do item
      const desc = l.slice(0, l.indexOf(qp[0])).trim();
      if (/[a-z]{3}/i.test(desc)) itens.push(completar({ n: itens.length + 1, codigo: null, descricao: limparDescricao(desc) }, qp));
      continue;
    }
    if (pendente && /[a-z]{3}/i.test(l) && !/\d[.,]\d{2}/.test(l)) pendente.descricao += ' ' + limparDescricao(l);
  }
  const somaItens = Math.round(itens.reduce((s, i) => s + i.total, 0) * 100) / 100;
  const somaDesc = Math.round(descontos.reduce((s, d) => s + d.valor, 0) * 100) / 100;
  return {
    itens, descontos,
    total: total ?? somaItens,
    descontoTotal: descontoTotal ?? (somaDesc || 0),
    aPagar: aPagar ?? Math.round(((total ?? somaItens) - (descontoTotal ?? somaDesc)) * 100) / 100,
    somaItens,
  };
}

function limparDescricao(d) {
  return String(d).replace(/\s+(un|und|kg|pc|pct|cx)\s*$/i, '').replace(/\s{2,}/g, ' ').trim();
}

function completar(it, m) {
  const qtd = paraNumero(m[1]);
  const unit = paraNumero(m[3]);
  const total = paraNumero(m[4]);
  return { ...it, qtd: qtd > 0 ? qtd : 1, unidade: (m[2] || 'un').toLowerCase(), unit, total };
}

// ---------------------------------------------------------------- Juntar várias leituras da mesma foto
// O OCR troca dígitos ("0,398" vira "0,388"). A foto é lida mais de uma vez e a conta do cupom decide:
// quantidade × preço = total do item, e total − desconto = a pagar.

const LINHA_PRECO = /(\d{1,3}\s?[.,]\s?\d{3}|\d{1,3})\s*([a-z0-9]{0,3})\.?\s*[xX×*]\s+\D{0,8}?(\d{1,4}[.,]\d{2})(?!\d)\D{0,8}?(?:\s(\d{1,5}[.,\s]\s?\d{2})(?!\d))?/i;
const NAO_E_ITEM = /\b(cod|desc|descricao|qtde?|unit|vl|cnpj|cpf|telefone|fone|documento|auxiliar|fiscal|eletronica|loja|pdv|distribuidora|atacadista|ltda)\b/;
const num = (t) => paraNumero(String(t).trim().replace(/\s*[.,\s]\s*(?=\d+$)/, ','));
const contaFecha = (q, u, t) => q * u - t > -0.0056 && q * u - t < 0.0106; // o caixa arredonda ou corta os centavos

function votar(valores) {
  const v = new Map();
  for (const x of valores) if (x != null && x > 0) v.set(x, (v.get(x) || 0) + 1);
  return [...v.entries()].sort((a, b) => b[1] - a[1]);
}
/** O número com um dígito trocado de cada vez: "0,388" → 0,088 … 0,398 … */
function umDigito(valor, casas) {
  const t = valor.toFixed(casas), out = [];
  for (let i = 0; i < t.length; i++) if (t[i] !== '.') for (let d = 0; d < 10; d++) { const x = Number(t.slice(0, i) + d + t.slice(i + 1)); if (x > 0 && x !== valor) out.push(x); }
  return out;
}

/** Quantidade, preço e total de um item, a partir das leituras. A combinação mais votada em que a conta fecha. */
function decidirPreco(lidos) {
  const Q = votar(lidos.map(l => l.q)), U = votar(lidos.map(l => l.u)), T = votar(lidos.map(l => l.t));
  const kg = votar(lidos.map(l => (/k/i.test(l.un) ? 1 : /[pu]/i.test(l.un) ? 2 : null)))[0]?.[0] === 1;
  const casas = kg || Q.some(([q]) => q % 1) ? 3 : 0;
  let melhor = null;
  const tentar = (q, u, t, votos) => {
    if (contaFecha(q, u, t) && (kg || q % 1 === 0) && (!melhor || votos > melhor.votos)) melhor = { q, u, t, votos, confere: true };
  };
  for (const [q, vq] of Q) for (const [u, vu] of U) for (const [t, vt] of T) {
    tentar(q, u, t, vq + vu + vt);
  }
  if (!melhor) for (const [q, vq] of Q) for (const [u, vu] of U) for (const [t, vt] of T) {
    for (const x of umDigito(q, casas)) tentar(x, u, t, vu + vt + vq / 2);
    for (const x of umDigito(u, 2)) tentar(q, x, t, vq + vt + vu / 2);
    for (const x of umDigito(t, 2)) tentar(q, u, x, vq + vu + vt / 2);
  }
  if (!melhor && Q[0] && U[0] && T[0]) {
    // Um dígito errado na quantidade e outro no total: só vale se existir um jeito só de a conta fechar.
    const u = U[0][0], ts = umDigito(T[0][0], 2), jeitos = [];
    for (const q of umDigito(Q[0][0], casas)) for (const t of ts) if (contaFecha(q, u, t) && Math.abs(q * u - t) < 0.0106) jeitos.push([q, t]);
    if (new Set(jeitos.map(([q]) => q)).size === 1) {
      const [q, t] = jeitos.sort((a, b) => Math.abs(Math.floor(a[0] * u * 100 + 1e-6) / 100 - a[1]) - Math.abs(Math.floor(b[0] * u * 100 + 1e-6) / 100 - b[1]))[0];
      melhor = { q, u, t, confere: true };
    }
  }
  if (!melhor) {
    const q = Q[0]?.[0] || 1, t = T[0]?.[0] ?? (U[0] ? Math.round(q * U[0][0] * 100) / 100 : null);
    if (t == null) return null;
    melhor = { q, u: U[0]?.[0] ?? t, t, confere: false };
  }
  return { ...melhor, un: kg ? 'KG' : 'UN' };
}

/** Tira o número do item e o código da frente: "004 7890000000017 TAPIOCA 1kg" → { codigo, texto }. */
function lerDescricao(l) {
  const ws = String(l).replace(/[|—_]+/g, ' ').trim().split(/\s+/);
  const ehCodigo = (w) => w.length >= 4 && (w.match(/\d/g) || []).length >= w.length / 2;
  const c = ws.slice(0, 4).findIndex(ehCodigo);
  let i = c + 1;
  if (c < 0) while (i < ws.length - 1 && ws[i].length <= 4 && /[\d!.:'"]/.test(ws[i])) i++;
  while (i < ws.length && !/[a-zA-ZÀ-ú0-9]/.test(ws[i])) i++;
  const fim = ws.slice(i).filter((w, n, t) => { const x = normalizar(w).length; return x && !(n === t.length - 1 && n > 1 && x === 1); });
  return { codigo: c >= 0 ? ws[c].replace(/\D/g, '') : '', texto: fim.join(' ') };
}
const letras = (t) => (String(t).match(/[a-zA-ZÀ-ú]/g) || []).length;
/** A leitura mais parecida com as outras. */
const consenso = (ts) => ts.map(t => [t, ts.reduce((s, o) => s + parecidas(t, o), 0)]).sort((a, b) => b[1] - a[1])[0]?.[0] || '';

/**
 * [leituras]: cada leitura da foto, com as linhas na mesma ordem ([[linha 1, linha 2, …], …]).
 * Devolve { texto, itens, conferem, fechou }: o cupom passado a limpo (para o lerNota), quantos itens
 * tem, em quantos a conta fecha e se o cupom inteiro fecha (não precisa ler de novo).
 */
export function juntarLeituras(leituras) {
  const n = Math.max(0, ...leituras.map(l => l.length));
  const saida = [];
  const T = [], D = [], A = [];
  let itens = 0, conferem = 0, soma = 0, somaDesc = 0, descricao = null, depoisDoFim = false;
  const valor = (l) => { const m = [...String(l).matchAll(/(\d{1,5})\s?[.,]\s?(\d{2})(?!\d)/g)].at(-1); return m ? Number(m[1] + '.' + m[2]) : null; };
  for (let i = 0; i < n; i++) {
    const alts = leituras.map(l => l[i] || '').filter(l => l.trim());
    if (!alts.length) continue;
    const ns = alts.map(normalizar);
    const alguma = (re) => ns.some(x => re.test(x));
    if (alguma(/\bpagar\b/)) { A.push(...alts.map(valor)); depoisDoFim = true; continue; }
    if (alguma(/\bdesc\w*\b/) && !alguma(/\bqtde?\b|\bcod\b/)) {
      const total = alguma(/\br\$|\btotal\b/) || depoisDoFim;
      if (total) { D.push(...alts.map(valor)); continue; }
      const v = votar(alts.map(valor))[0]?.[0];
      if (v && itens) { saida.push('DESCONTO ' + v.toFixed(2).replace('.', ',')); somaDesc += v; }
      continue;
    }
    if (alguma(/\bvalor t\w*l\b|\bsubtotal\b|^total\b/) && !alguma(/\bitens\b/)) { T.push(...alts.map(valor)); depoisDoFim = true; continue; }
    if (alguma(/\b(pagamento|qtd|cartao|cart|credito|debito|pix|dinheiro|troco)\b/)) { if (itens) { depoisDoFim = true; A.push(...alts.map(valor)); } continue; }
    if (depoisDoFim) continue;
    const lidos = alts.map(l => { const m = l.match(LINHA_PRECO); return m && { q: num(m[1]), un: m[2], u: num(m[3]), t: m[4] ? num(m[4]) : null, antes: l.slice(0, m.index) }; }).filter(Boolean);
    if (lidos.length && lidos.length >= alts.length / 3) {
      const p = decidirPreco(lidos);
      const naLinha = lidos.map(l => l.antes).filter(t => letras(t) >= 3);
      const ds = (naLinha.length ? naLinha : descricao || []).map(lerDescricao);
      descricao = null;
      if (!p) continue;
      itens++; if (p.confere) conferem++;
      soma += p.t;
      const codigo = consenso(ds.map(d => d.codigo).filter(Boolean)).padStart(4, '0');
      const qtd = p.un === 'KG' ? p.q.toFixed(3) : String(p.q);
      saida.push(`${itens} ${codigo.slice(0, 14)} ${consenso(ds.map(d => d.texto)) || 'Item ' + itens} ${qtd.replace('.', ',')} ${p.un} X ${p.u.toFixed(2).replace('.', ',')} ${p.t.toFixed(2).replace('.', ',')}`);
      continue;
    }
    if (letras(consenso(alts)) >= 4 && !alguma(NAO_E_ITEM)) descricao = alts;
  }
  const r = (v) => Math.round(v * 100) / 100;
  const todosConferem = itens > 0 && conferem === itens;
  const Ts = votar(T), Ds = votar(D), As = votar(A);
  let melhor = null;
  const extra = (lista, v, votos) => { const x = lista.find(e => e[0] === v); if (x) x[1] += votos; else if (v > 0) lista.push([v, votos]); };
  // A soma dos itens desempata, e vale mais que a leitura do total se só um dígito separa as duas.
  const quase = (lista, v) => lista.some(([x]) => x === v || umDigito(x, 2).includes(v));
  if (itens) {
    const s = r(soma), d = r(somaDesc);
    const certo = todosConferem && quase(Ts, s) && (!d || quase(Ds, d) || quase(As, r(s - d)));
    extra(Ts, s, certo ? 9 : 0.5); extra(Ds, d, certo ? 9 : 0.5); extra(As, r(s - d), certo ? 9 : 0.5);
  }
  for (const [t, vt] of Ts) for (const [d, vd] of [...Ds, [0, 0]]) for (const [a, va] of As) {
    if (Math.abs(t - d - a) < 0.006 && a > 0 && (!melhor || vt + vd + va > melhor.votos)) melhor = { t, d, a, votos: vt + vd + va };
  }
  if (melhor) {
    const v = (x) => x.toFixed(2).replace('.', ',');
    saida.push('VALOR TOTAL R$ ' + v(melhor.t));
    if (melhor.d) saida.push('DESCONTO TOTAL R$ ' + v(melhor.d));
    saida.push('VALOR A PAGAR R$ ' + v(melhor.a));
  }
  const fechou = todosConferem && melhor?.t === r(soma) && melhor.votos >= 27;
  return { texto: saida.join('\n'), itens, conferem, fechou };
}

/** Palavras da descrição do cupom, com abreviações expandidas e sem medidas ("1L", "5KG"). */
export function palavrasDaNota(desc) {
  return normalizar(desc).split(' ')
    .filter(w => w && !/^\d+(?:,\d+)?(?:kg|g|ml|l|lt|un|m|cm)?$/.test(w) && !/^\d/.test(w))
    .map(w => (w in ABREV ? ABREV[w] : w))
    .filter(Boolean)
    .map(w => chave(w));
}

// O cupom diz o tipo ("MUSS"), a lista diz o produto ("queijo").
const TIPOS = { queijo: ['mussarela', 'prato', 'parmesao', 'provolone', 'gorgonzola', 'coalho', 'ricota', 'cheddar', 'gouda', 'reino'] };
const CREME_DENTAL = /\bcr(?:eme)? d(?:ent\w*|tl)?\b|\boral b\b|\bcolgate\b|\bcloseup\b/;

/** Quanto um item da lista parece com uma linha da nota (0 a 1). */
export function combina(nomeItem, descricaoNota) {
  const a = chave(nomeItem).replace(/^(?:pasta|creme) (?:de )?dent\w*/, 'creme dental').split(' ').filter(Boolean);
  const b = palavrasDaNota(descricaoNota);
  const d = normalizar(descricaoNota);
  if (CREME_DENTAL.test(d) && !/\besc/.test(d)) b.push('creme', 'dental');
  if (!a.length || !b.length) return 0;
  const bate = (x, y) => x === y || (y.length >= 3 && x.startsWith(y)) || (x.length >= 3 && y.startsWith(x)) || !!TIPOS[x]?.includes(y);
  const achadas = a.filter(x => b.some(y => bate(x, y))).length;
  if (!achadas) return 0;
  // A primeira palavra do item ("leite", "arroz") é a mais importante.
  const primeira = b.some(y => bate(a[0], y)) ? 0.2 : 0;
  return Math.min(1, (achadas / a.length) * 0.8 + primeira);
}

const r2 = (v) => Math.round(v * 100) / 100;

const mesmoProduto = (a, b) => (a.codigo && a.codigo === b.codigo) || parecidas(a.descricao, b.descricao) >= 0.8;

/**
 * Compara os itens marcados na compra com a nota.
 * [marcados]: [{ id, nome, qtd, preco (unitário, da etiqueta), unidade, porKg }].
 * Devolve { linhas: [...], problemas, totalMarcado, totalNota, aPagar, descontos, economia }.
 * Tipos: ok | a_mais | duplicado | quantidade | nao_veio | nao_marcado.
 */
export function conferir(marcados, nota) {
  const itensNota = (nota?.itens || []).map((x, i) => ({ ...x, idx: i, usado: false,
    desconto: r2((nota.descontos || []).filter(d => d.item === i).reduce((s, d) => s + d.valor, 0)) }));
  const pares = [];
  // Todas as combinações com nota boa, da melhor para a pior (atribuição gulosa).
  for (const m of marcados) for (const x of itensNota) {
    const s = combina(m.nome, x.descricao);
    if (s >= 0.6) pares.push({ m, x, s });
  }
  pares.sort((a, b) => b.s - a.s);
  const casou = new Map(); // id do marcado → linhas da nota
  for (const p of pares) {
    if (p.x.usado) continue;
    const ja = casou.get(p.m.id) || [];
    // Uma segunda linha só casa com o mesmo item se for o mesmo produto (mesmo código ou mesma descrição).
    if (ja.length && !ja.some(y => mesmoProduto(y, p.x))) continue;
    p.x.usado = true; ja.push(p.x); casou.set(p.m.id, ja);
  }
  // O mesmo produto em outra linha (dois pacotes), mesmo que o OCR tenha errado letras do nome.
  for (const x of itensNota) if (!x.usado) for (const ls of casou.values()) if (ls.some(y => mesmoProduto(y, x))) { x.usado = true; ls.push(x); break; }

  const linhas = [];
  for (const m of marcados) {
    const ls = casou.get(m.id) || [];
    if (!ls.length) { linhas.push({ tipo: 'nao_veio', item: m, texto: `${m.nome} foi marcado, mas não aparece na nota.` }); continue; }
    const qtdNota = r2(ls.reduce((s, y) => s + y.qtd, 0));
    const totalNota = r2(ls.reduce((s, y) => s + y.total - y.desconto, 0));
    const qtdLista = Number(m.qtd) || 1;
    const porPeso = ls.some(y => y.unidade === 'kg') || m.porKg || ehPeso(m.unidade);
    const unitNota = ls[0].desconto && ls[0].qtd ? r2((ls[0].total - ls[0].desconto) / ls[0].qtd) : ls[0].unit; // já com o desconto do item
    const base = { item: m, nota: ls, qtdNota, totalNota };
    if (ls.length > 1 && !porPeso && qtdNota > qtdLista) {
      linhas.push({ ...base, tipo: 'duplicado', diferenca: r2(totalNota - unitNota * qtdLista),
        texto: `${m.nome} aparece ${ls.length} vezes na nota (você marcou ${fmtQtd(qtdLista)}). Pode ter sido passado duas vezes.` });
    } else if (!porPeso && qtdNota > qtdLista) {
      linhas.push({ ...base, tipo: 'quantidade', diferenca: r2(unitNota * (qtdNota - qtdLista)),
        texto: `${m.nome}: a nota cobra ${fmtQtd(qtdNota)}, você marcou ${fmtQtd(qtdLista)}.` });
    } else if (m.preco > 0 && !porPeso && unitNota > m.preco + 0.009) {
      linhas.push({ ...base, tipo: 'a_mais', diferenca: r2((unitNota - m.preco) * Math.min(qtdNota, qtdLista)),
        texto: `${m.nome}: etiqueta ${fmt(m.preco)}, cobrado ${fmt(unitNota)}.` });
    } else {
      linhas.push({ ...base, tipo: 'ok', texto: `${m.nome}: ${fmt(totalNota)}` });
    }
  }
  for (const x of itensNota.filter(y => !y.usado)) {
    linhas.push({ tipo: 'nao_marcado', nota: [x], totalNota: r2(x.total - x.desconto), texto: `${x.descricao} (${fmt(x.total - x.desconto)}) está na nota, mas não foi marcado na lista.` });
  }
  const problemas = linhas.filter(l => l.tipo !== 'ok' && l.tipo !== 'nao_marcado').length;
  const totalMarcado = r2(marcados.reduce((s, m) => s + valorDe(m), 0));
  return {
    linhas, problemas,
    totalMarcado,
    totalNota: nota?.total ?? 0,
    aPagar: nota?.aPagar ?? nota?.total ?? 0,
    descontos: nota?.descontos || [],
    economia: nota?.descontoTotal || 0,
    cobradoAMais: r2(linhas.filter(l => l.diferenca > 0).reduce((s, l) => s + l.diferenca, 0)),
  };
}

const fmt = (v) => 'R$ ' + (Number(v) || 0).toFixed(2).replace('.', ',');
const fmtQtd = (q) => String(q).replace('.', ',');

/** Chave de acesso de 44 dígitos e link de consulta, a partir do texto do QR Code da NFC-e. */
export function lerQrNfce(texto) {
  const s = String(texto ?? '');
  const p = s.match(/[?&]p=([^&]+)/i);
  const chaveAcesso = (p ? decodeURIComponent(p[1]).split('|')[0] : s).replace(/\D/g, '').slice(0, 44);
  if (chaveAcesso.length !== 44) return null;
  return { chave: chaveAcesso, url: /^https?:\/\//i.test(s) ? s : null, uf: chaveAcesso.slice(0, 2), cnpj: chaveAcesso.slice(6, 20) };
}
