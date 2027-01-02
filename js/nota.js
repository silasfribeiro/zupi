// Conferência da nota fiscal (NFC-e / cupom): lê o texto do OCR e compara com o que foi
// marcado na compra. Aponta item cobrado a mais, cobrado duas vezes, que não veio na nota,
// que veio sem estar na lista, e os descontos.
// Módulo puro, testado em tests/nota.test.js.
import { normalizar, paraNumero, chave, parecidas } from './texto.js';
import { ehPeso, emKg, valorDe, estimado, kgEstimado } from './peso.js';
import { categorizar, ehProduto } from './categorias.js';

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
  lar: 'laranja', lim: 'limao', alf: 'alface', pim: 'pimentao', abobr: 'abobrinha', mexer: 'mexerica', tang: 'tangerina', ovos: 'ovo', ovo: 'ovo', pao: 'pao', fr: 'frances', forma: 'forma',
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
    impresso: total, // o total escrito no cupom; null: não deu para ler, vale a soma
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
/** Por peso, o caixa arredonda ou corta os centavos. Em unidades inteiras a conta é exata: 1 × 14,49 não dá 14,48. */
export const contaFecha = (q, u, t) => (Number.isInteger(q) ? Math.abs(q * u - t) < 0.0051 : q * u - t > -0.0056 && q * u - t < 0.0106);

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
  const outras = new Map(); // total → a melhor conta que dá esse total
  const tentar = (q, u, t, votos) => {
    if (!contaFecha(q, u, t) || !(kg || q % 1 === 0)) return;
    if (!(outras.get(t)?.votos >= votos)) outras.set(t, { q, u, t, votos });
    if (!melhor || votos > melhor.votos) melhor = { q, u, t, votos, confere: true };
  };
  for (const [q, vq] of Q) for (const [u, vu] of U) for (const [t, vt] of T) {
    tentar(q, u, t, vq + vu + vt);
  }
  // As leituras não concordam: um dígito trocado também pode ser a resposta, se o total do cupom disser.
  const unanime = melhor && Q.length === 1 && U.length === 1 && T.length === 1;
  if (!unanime) {
    const lida = melhor;
    for (const [q, vq] of Q) for (const [u, vu] of U) for (const [t, vt] of T) {
      for (const x of umDigito(q, casas)) tentar(x, u, t, vu + vt + vq / 2);
      for (const x of umDigito(u, 2)) tentar(q, x, t, vq + vt + vu / 2);
      for (const x of umDigito(t, 2)) tentar(q, u, x, vq + vu + vt / 2);
    }
    if (lida) melhor = lida;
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
  outras.delete(melhor.t);
  return { ...melhor, un: kg ? 'KG' : 'UN', outras: melhor.votos ? [...outras.values()].map(o => ({ ...o, custo: melhor.votos - o.votos })).sort((a, b) => a.custo - b.custo).slice(0, 6) : [] };
}

/**
 * Troca a leitura de até três itens para a soma dar [falta] centavos a mais, pelas contas alternativas de cada um.
 * Só quando há um jeito claramente melhor que os outros. Devolve [[item, conta]] ou null.
 */
function fecharSoma(precos, falta) {
  const alts = precos.flatMap((p, i) => p.outras.map(o => ({ i, o, d: Math.round((o.t - p.t) * 100), c: Math.max(0.1, o.custo) })));
  const achados = [];
  const porDelta = new Map();
  for (const a of alts) porDelta.set(a.d, [...(porDelta.get(a.d) || []), a]);
  for (const a of porDelta.get(falta) || []) achados.push([a]);
  alts.forEach((a, x) => alts.slice(x + 1).forEach((b, y) => {
    if (a.i === b.i) return;
    if (a.d + b.d === falta) achados.push([a, b]);
    for (const c of porDelta.get(falta - a.d - b.d) || []) if (c.i !== a.i && c.i !== b.i && alts.indexOf(c) > x + 1 + y) achados.push([a, b, c]);
  }));
  const custo = (l) => l.reduce((s, a) => s + a.c, 0) + (l.length - 1); // mexer em menos itens é mais provável
  achados.sort((a, b) => custo(a) - custo(b));
  if (!achados.length || (achados[1] && custo(achados[1]) - custo(achados[0]) < 0.5)) return null;
  return achados[0].map(a => [a.i, a.o]);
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
  const precos = []; // um por item, na ordem; a linha de cada um em [saida] é montada no fim
  let itens = 0, somaDesc = 0, descricao = null, depoisDoFim = false;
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
      itens++;
      const codigo = consenso(ds.map(d => d.codigo).filter(Boolean)).padStart(4, '0');
      precos.push({ ...p, nome: `${itens} ${codigo.slice(0, 14)} ${consenso(ds.map(d => d.texto)) || 'Item ' + itens}` });
      saida.push(precos.length - 1);
      continue;
    }
    if (letras(consenso(alts)) >= 4 && !alguma(NAO_E_ITEM)) descricao = alts;
  }
  const r = (v) => Math.round(v * 100) / 100;
  const br = (v, casas = 2) => v.toFixed(casas).replace('.', ',');
  const somar = () => r(precos.reduce((s, p) => s + p.t, 0));
  const conferem = precos.filter(p => p.confere).length, todosConferem = itens > 0 && conferem === itens;
  const Ts = votar(T), Ds = votar(D), As = votar(A), d0 = r(somaDesc);

  // O total impresso: total − desconto = a pagar, com os números que as leituras viram.
  const impressos = new Map();
  const votos = (lista, v) => lista.find(([x]) => x === v)?.[1] || 0;
  const possiveis = [[0, 0.1], ...Ds, ...(d0 && !votos(Ds, d0) ? [[d0, 1]] : [])].filter(([d]) => !d0 || d >= d0 - 0.005);
  for (const [d, vd] of possiveis) for (const t of new Set([...Ts.map(([x]) => x), ...As.map(([x]) => r(x + d))])) {
    const vt = votos(Ts, t), va = votos(As, r(t - d)), v = vt + va + vd;
    if (t - d > 0 && !(impressos.get(t)?.v >= v)) impressos.set(t, { t, d, v, lidos: vt + va });
  }
  const quase = (lista, v) => lista.some(([x]) => x === v || umDigito(x, 2).includes(v));
  const lista = [...impressos.values()].sort((a, b) => b.v - a.v);
  const igual = todosConferem ? lista.find(x => x.t === somar()) : null;
  let total = igual || null; // confirmado pela soma
  // Uma leitura firme do total manda: procura o item que foi lido errado.
  const firme = lista[0]?.lidos >= 2 && lista[0].lidos > (lista[1]?.lidos || 0) ? lista[0] : null;
  if (!total && todosConferem && firme) {
    const trocas = fecharSoma(precos, Math.round((firme.t - somar()) * 100));
    if (trocas) { for (const [i, o] of trocas) Object.assign(precos[i], { q: o.q, u: o.u, t: o.t }); total = firme; }
  }
  const fechou = !!total;
  // Total lido uma vez só, a um dígito da soma: o erro está nele, vale a soma. Senão, fica o impresso e a tela avisa.
  const soma = somar(), pelaSoma = !total && todosConferem && !(firme?.lidos >= 3) && quase(Ts, soma) && (!d0 || quase(Ds, d0) || quase(As, r(soma - d0)));
  if (!total && !pelaSoma) total = lista[0] || null;
  const texto = saida.map(l => {
    if (typeof l !== 'number') return l;
    const p = precos[l];
    return `${p.nome} ${p.un === 'KG' ? br(p.q, 3) : br(p.q, 0)} ${p.un} X ${br(p.u)} ${br(p.t)}`;
  });
  if (total) {
    texto.push('VALOR TOTAL R$ ' + br(total.t));
    if (total.d) texto.push('DESCONTO TOTAL R$ ' + br(total.d));
    texto.push('VALOR A PAGAR R$ ' + br(r(total.t - total.d)));
  }
  return { texto: texto.join('\n'), itens, conferem, fechou };
}

/** Palavras da descrição do cupom, com abreviações expandidas e sem medidas ("1L", "5KG"). */
export function palavrasDaNota(desc) {
  return normalizar(desc).split(' ')
    .filter(w => w && !/^\d+(?:,\d+)?(?:kg|g|ml|l|lt|un|m|cm)?$/.test(w) && !/^\d/.test(w))
    .flatMap(w => (w in ABREV ? [ABREV[w]] : [w, abrevTrocada(w)]))
    .filter(Boolean)
    .map(w => chave(w));
}
/** Abreviação com uma letra que o leitor troca ("REG" é REQ) ou com um I a mais ("LITE" é LTE). */
function abrevTrocada(w) {
  if (w.length < 3 || w.length > 6) return null;
  const troca = { g: 'q', q: 'g', c: 'g', o: 'q', i: 'l', l: 'i', f: 'e', e: 'f', u: 'v', v: 'u', w: 'm', h: 'm' };
  for (let i = 0; i < w.length; i++) {
    const a = w.slice(0, i) + (troca[w[i]] || '#') + w.slice(i + 1), b = w[i] === 'i' ? w.slice(0, i) + w.slice(i + 1) : '';
    for (const x of [a, b]) if (x.length >= 3 && ABREV[x]) return ABREV[x];
  }
  return null;
}

// O cupom diz o tipo ("MUSS"), a lista diz o produto ("queijo").
const TIPOS = { queijo: ['mussarela', 'prato', 'parmesao', 'provolone', 'gorgonzola', 'coalho', 'ricota', 'cheddar', 'gouda', 'reino'] };
// O mesmo produto com outro nome na etiqueta do mercado.
const IGUAIS = [['tangerina', 'mexerica', 'bergamota', 'ponkan', 'murcott'], ['mandioca', 'aipim', 'macaxeira'], ['mandioquinha', 'baroa'], ['papaia', 'papaya', 'havai']];
const CREME_DENTAL = /\bcr(?:eme)? d(?:ent\w*|tl)?\b|\boral b\b|\bcolgate\b|\bcloseup\b/;

// Palavras curtas que o cupom escreve inteiras: "SAL" não é o começo de "salsicha", nem "MACA" o de "macarrão".
const INTEIRAS = new Set('sal mel maca cafe cha pao uva alho pera ovo mate coco cola cera pano soda vela milho leite arroz fita'.split(' '));
// Roupa no cupom é produto de lavar, a não ser com estas palavras.
const LAVA_ROUPA = /\broupas?\b/, OUTRO_DE_ROUPA = /\b(amac\w*|cesto|varal|cabide|tira|alvej\w*|escova|guarda|saco|perfum\w*|passa\w*)\b/;

const comecoDe = (x, y) => y.length >= 3 && x.startsWith(y) && !INTEIRAS.has(y); // y: palavra do cupom, pode estar cortada
const bate = (x, y) => x === y || comecoDe(x, y) || (x.length >= 3 && y.startsWith(x) && (x.length >= 5 || y.length - x.length <= 2)) ||
  !!TIPOS[x]?.includes(y) || IGUAIS.some(g => g.includes(x) && g.includes(y));

/** Os jeitos de ler o nome: "Bife (contra, patinho ou baby)" é bife contra, bife patinho ou bife baby. */
function leiturasDoNome(nome) {
  const m = String(nome).match(/^([^(]*)\(([^)]*)\)?(.*)$/), fora = m ? `${m[1]} ${m[3]}`.trim() : '';
  const partes = (t) => t.split(/\s*[,/]\s*|\s+ou\s+/i).map(x => x.trim()).filter(Boolean);
  if (!m || !fora) return partes(String(nome).replace(/[()]/g, ' '));
  const op = partes(m[2]);
  return [...op.map(o => `${fora} ${o}`), ...(op.length ? [] : [fora])];
}

/** Quanto um item da lista parece com uma linha da nota (0 a 1). */
export function combina(nomeItem, descricaoNota) {
  const b = palavrasDaNota(descricaoNota);
  const d = normalizar(descricaoNota);
  if (CREME_DENTAL.test(d) && !/\besc/.test(d)) b.push('creme', 'dental');
  if (LAVA_ROUPA.test(d) && !OUTRO_DE_ROUPA.test(d)) b.push('sabao', 'lava');
  if (!b.length) return 0;
  return Math.max(0, ...leiturasDoNome(nomeItem).map(nome => {
    const a = chave(nome).replace(/^(?:pasta|creme) (?:de )?dent\w*/, 'creme dental').split(' ').filter(Boolean);
    const achadas = a.filter(x => b.some(y => bate(x, y))).length;
    if (!achadas) return 0;
    // A primeira palavra do item ("leite", "arroz") é a mais importante.
    return Math.min(1, (achadas / a.length) * 0.8 + (b.some(y => bate(a[0], y)) ? 0.2 : 0));
  }));
}

const r2 = (v) => Math.round(v * 100) / 100;

const mesmoPreco = (a, b) => Math.abs(a - b) < 0.011;
/** Dois pacotes do mesmo produto têm o mesmo código ou, com o código ilegível, quase o mesmo nome e o mesmo preço. */
const mesmoProduto = (a, b) => (a.codigo && a.codigo === b.codigo) || (mesmoPreco(a.unit, b.unit) && parecidas(a.descricao, b.descricao) >= 0.8);

// ---------------------------------------------------------------- Ligar pelo valor
// O cupom às vezes não traz o nome do produto ("ZIBRA 1L UVA" é o suco). Um item que sobrou de um lado e uma linha que
// sobrou do outro, com a mesma quantidade e o mesmo preço, podem ser a mesma coisa. Mas ligar errado esconde uma cobrança
// errada: sem prova suficiente, o item continua como "não veio" e a linha entra só como sugestão.

/** A quantidade e o preço batem? 'forte': quantidade ou peso e preço por unidade; 'valor': só o total; null: não. */
function mesmoValor(m, x) {
  if (!(m.preco > 0)) return null;
  const unit = x.desconto && x.qtd ? r2((x.total - x.desconto) / x.qtd) : x.unit, total = r2(x.total - x.desconto);
  const serve = (p) => mesmoPreco(p, x.unit) || mesmoPreco(p, unit);
  const kg = emKg(m.qtd, m.unidade);
  if (x.unidade === 'kg') {
    if (m.porKg) return kg != null && Math.abs(kg - x.qtd) < 0.0021 && serve(m.preco) ? 'forte' : null;
    if (kg != null && Math.abs(kg - x.qtd) > 0.0021) return null;
    return Math.abs(valorDe(m) - total) < 0.021 ? (kg != null ? 'forte' : 'valor') : null;
  }
  if (m.porKg || kg != null || (Number(m.qtd) || 1) !== x.qtd || !serve(m.preco)) return null;
  return x.qtd > 1 ? 'forte' : 'valor';
}

const DA_CASA = new Set(['limpeza', 'higiene', 'bebe', 'pet', 'utilidades']);
/** A linha é claramente outro produto? 'outro': de outro corredor; 'duvida': tem nome de um produto conhecido; '': nada contra. */
function contradiz(m, x) {
  const ws = palavrasDaNota(x.descricao);
  // Fruta fora da balança é sabor: suco, gelatina, iogurte.
  const cat = (t) => { const c = categorizar(t); return c === 'outros' || (c === 'hortifruti' && x.unidade !== 'kg') ? null : c; };
  const doItem = m.categoria && m.categoria !== 'outros' ? m.categoria : cat(m.nome), frase = cat(ws.join(' ')), primeira = ws[0] ? cat(ws[0]) : null;
  if (x.unidade === 'kg' && doItem && (DA_CASA.has(doItem) || doItem === 'bebidas')) return 'outro';
  if (doItem && frase && DA_CASA.has(doItem) !== DA_CASA.has(frase)) return 'outro';
  if (doItem && primeira && primeira !== doItem) return 'outro';
  return primeira && ehProduto(ws[0]) ? 'duvida' : '';
}

/** Liga o que sobrou: [soltos] da lista e [linhas] da nota. Devolve { ligados: [[m, x]], sugestoes: Map(id → x) }. */
function ligarPeloValor(soltos, linhas) {
  const ligados = [], sugestoes = new Map();
  const todos = soltos.flatMap(m => linhas.filter(x => !m.naoSao?.includes(x.descricao)).map(x => ({ m, x, v: mesmoValor(m, x), nome: combina(m.nome, x.descricao) > 0 }))).filter(p => p.v);
  const unico = (p, lista) => lista.filter(o => o.m === p.m).length === 1 && lista.filter(o => o.x === p.x).length === 1;
  const ligar = (p) => ligados.push([p.m, p.x]);
  const livre = (p) => !ligados.some(([m, x]) => m === p.m || x === p.x);
  // Um pedaço do nome e o mesmo valor.
  const comNome = todos.filter(p => p.nome);
  for (const p of comNome) if (unico(p, comNome)) ligar(p);
  // Sem nada do nome: só com a mesma quantidade (mais de uma, ou o peso exato), o mesmo preço, sem outro candidato e sem nada contra.
  const resto = todos.filter(livre);
  for (const p of resto) {
    const contra = contradiz(p.m, p.x);
    if (contra === 'outro' || !unico(p, resto)) continue;
    if (p.v === 'forte' && !contra) ligar(p); else sugestoes.set(p.m.id, p.x);
  }
  return { ligados, sugestoes };
}

/**
 * Compara os itens marcados na compra com a nota.
 * [marcados]: [{ id, nome, qtd, preco (unitário, da etiqueta), unidade, porKg }].
 * Item estimado (por kg, pesado no caixa): [naNota] é a linha que a pessoa apontou; [etiqueta], o preço por kg que ela viu.
 * [naoSao]: linhas que a pessoa disse que não são este item.
 * Devolve { linhas: [...], problemas, totalMarcado, totalNota, aPagar, descontos, economia, soma? }.
 * Tipos: ok | a_mais | duplicado | quantidade | leitura | nao_veio | nao_marcado. [peloValor]: ligado sem o nome bater.
 * [soma]: { lidos, impresso }, quando os itens lidos não somam o total impresso.
 */
export function conferir(marcados, nota) {
  const itensNota = (nota?.itens || []).map((x, i) => ({ ...x, idx: i, usado: false,
    desconto: r2((nota.descontos || []).filter(d => d.item === i).reduce((s, d) => s + d.valor, 0)) }));
  const pares = [];
  // Todas as combinações com nota boa, da melhor para a pior (atribuição gulosa).
  for (const m of marcados) for (const x of itensNota) {
    const s = m.naNota === x.descricao ? 2 : m.naoSao?.includes(x.descricao) ? 0 : combina(m.nome, x.descricao);
    if (s >= 0.6) pares.push({ m, x, s });
  }
  pares.sort((a, b) => b.s - a.s);
  const casou = new Map(); // id do marcado → linhas da nota
  for (const p of pares) {
    if (p.x.usado) continue;
    const ja = casou.get(p.m.id) || [];
    // Uma segunda linha só casa com o mesmo item se for o mesmo produto (mesmo código ou mesma descrição).
    if (ja.length && (ja[0].descricao === p.m.naNota ? p.s < 2 : !ja.some(y => mesmoProduto(y, p.x)))) continue;
    p.x.usado = true; ja.push(p.x); casou.set(p.m.id, ja);
  }
  // O mesmo produto em outra linha (dois pacotes), mesmo que o OCR tenha errado letras do nome.
  for (const x of itensNota) if (!x.usado) for (const [id, ls] of casou) {
    const m = marcados.find(y => y.id === id);
    if (ls[0].descricao === m.naNota || m.naoSao?.includes(x.descricao)) continue; // a pessoa apontou a linha: é só ela
    if (ls.some(y => mesmoProduto(y, x))) { x.usado = true; ls.push(x); break; }
  }

  // Estimado que não casou pelo nome: a única linha por peso com o mesmo preço por kg e um peso possível é ele.
  const serve = (m, x) => !x.usado && x.unidade === 'kg' && Math.abs(x.unit - m.preco) < 0.006 && x.qtd > kgEstimado(m) / 3 && x.qtd < kgEstimado(m) * 3;
  const soltos = marcados.filter(m => estimado(m) && !casou.has(m.id));
  for (const m of soltos) {
    const xs = itensNota.filter(x => serve(m, x));
    if (xs.length === 1 && soltos.filter(o => Math.abs(o.preco - m.preco) < 0.006).length === 1) { xs[0].usado = true; casou.set(m.id, xs); }
  }
  const { ligados, sugestoes } = ligarPeloValor(marcados.filter(m => !casou.has(m.id) && !estimado(m)), itensNota.filter(x => !x.usado));
  for (const [m, x] of ligados) { x.usado = true; casou.set(m.id, [x]); }
  const peloValor = new Set(ligados.map(([m]) => m.id));
  const confirmada = !nota || (nota.impresso != null && Math.abs(nota.impresso - nota.somaItens) < 0.006);

  const linhas = [];
  for (const m of marcados) {
    const ls = casou.get(m.id) || [];
    if (!ls.length) {
      const x = sugestoes.get(m.id);
      linhas.push({ tipo: 'nao_veio', item: m, ...(x ? { sugestao: { descricao: x.descricao, total: r2(x.total - x.desconto) } } : {}),
        texto: x ? `${m.nome} foi marcado, mas não achei esse nome na nota. Pode ser ${x.descricao}, de ${fmt(x.total - x.desconto)}, o mesmo valor que você marcou.` : `${m.nome} foi marcado, mas não aparece na nota.` });
      continue;
    }
    const qtdNota = r2(ls.reduce((s, y) => s + y.qtd, 0));
    const totalNota = r2(ls.reduce((s, y) => s + y.total - y.desconto, 0));
    const qtdLista = Number(m.qtd) || 1;
    const porPeso = ls.some(y => y.unidade === 'kg') || m.porKg || ehPeso(m.unidade);
    const unitNota = ls[0].desconto && ls[0].qtd ? r2((ls[0].total - ls[0].desconto) / ls[0].qtd) : ls[0].unit; // já com o desconto do item
    const base = { item: m, nota: ls, qtdNota, totalNota, ...(peloValor.has(m.id) ? { peloValor: true } : {}) };
    // Um dígito separa o lido do marcado, e a soma do cupom não provou a leitura: pode ser a foto.
    const emDuvida = !confirmada && !porPeso && m.preco > 0 && ls.length === 1 && !ls[0].certo && !ls[0].desconto && Math.abs(ls[0].unit - m.preco) > 0.011 && umDigito(ls[0].unit, 2).includes(m.preco);
    if (ls.length > 1 && !porPeso && qtdNota > qtdLista) {
      linhas.push({ ...base, tipo: 'duplicado', diferenca: r2(totalNota - unitNota * qtdLista),
        texto: `${m.nome} aparece ${ls.length} vezes na nota (você marcou ${fmtQtd(qtdLista)}). Pode ter sido passado duas vezes.` });
    } else if (!porPeso && qtdNota > qtdLista) {
      linhas.push({ ...base, tipo: 'quantidade', diferenca: r2(unitNota * (qtdNota - qtdLista)),
        texto: `${m.nome}: a nota cobra ${fmtQtd(qtdNota)}, você marcou ${fmtQtd(qtdLista)}.` });
    } else if (m.preco > 0 && !porPeso && unitNota > m.preco + 0.009) {
      linhas.push({ ...base, tipo: 'a_mais', diferenca: r2((unitNota - m.preco) * Math.min(qtdNota, qtdLista)),
        ...(emDuvida ? { duvida: true } : {}), texto: `${m.nome}: etiqueta ${fmt(m.preco)}, cobrado ${fmt(unitNota)}.${emDuvida ? ' Pode ser erro de leitura: veja no cupom.' : ''}` });
    } else if (m.porKg && ls.every(y => y.unidade === 'kg') && unitNota > (m.etiqueta || m.preco) + 0.009) {
      const visto = m.etiqueta || m.preco;
      linhas.push({ ...base, tipo: 'a_mais', diferenca: r2((unitNota - visto) * qtdNota),
        texto: `${m.nome}: etiqueta ${fmt(visto)}/kg, cobrado ${fmt(unitNota)}/kg.` });
    } else if (emDuvida) {
      linhas.push({ ...base, tipo: 'leitura', duvida: true, texto: `${m.nome}: li ${fmt(ls[0].unit)} na nota, e você marcou ${fmt(m.preco)}. Veja no cupom qual é o certo.` });
    } else {
      linhas.push({ ...base, tipo: 'ok', texto: `${m.nome}: ${fmt(totalNota)}` });
    }
  }
  for (const x of itensNota.filter(y => !y.usado)) {
    linhas.push({ tipo: 'nao_marcado', nota: [x], totalNota: r2(x.total - x.desconto), texto: `${x.descricao} (${fmt(x.total - x.desconto)}) está na nota, mas não foi marcado na lista.` });
  }
  const problemas = linhas.filter(l => l.tipo !== 'ok' && l.tipo !== 'nao_marcado').length;
  const soma = nota?.impresso != null && !confirmada ? { lidos: nota.somaItens, impresso: nota.impresso } : null;
  const totalMarcado = r2(marcados.reduce((s, m) => s + valorDe(m), 0));
  return {
    linhas, problemas: problemas + (soma ? 1 : 0), ...(soma ? { soma } : {}),
    totalMarcado,
    totalNota: nota?.total ?? 0,
    aPagar: nota?.aPagar ?? nota?.total ?? 0,
    descontos: nota?.descontos || [],
    economia: nota?.descontoTotal || 0,
    cobradoAMais: r2(linhas.filter(l => l.diferenca > 0).reduce((s, l) => s + l.diferenca, 0)),
  };
}

/** A nota com outra leitura da linha [n]. Quando o total era a soma dos itens (não deu para ler o impresso), ele acompanha. */
export function corrigirLinha(nota, n, { unit, certo = true }) {
  const x = nota.itens[n], total = r2(x.qtd * unit);
  const itens = nota.itens.map((y, i) => (i === n ? { ...y, unit, total, ...(certo ? { certo } : {}) } : y));
  const mudou = r2(total - x.total), somaItens = r2(itens.reduce((s, y) => s + y.total, 0));
  const pelaSoma = nota.impresso == null && Math.abs(nota.total - nota.somaItens) < 0.006;
  return { ...nota, itens, somaItens, ...(pelaSoma ? { total: r2(nota.total + mudou), aPagar: r2(nota.aPagar + mudou) } : {}) };
}

/**
 * Acerta dígitos que a foto trocou, com três provas: quantidade × preço, o total impresso e o preço que a pessoa marcou.
 * Serve também para a nota guardada por versões antigas, sem precisar de outra foto.
 */
export function acertarNota(nota, marcados) {
  const bom = (x) => Number.isInteger(x.qtd) && x.unidade !== 'kg';
  const pares = () => conferir(marcados, nota).linhas.filter(l => l.item?.preco > 0 && !l.item.porKg && !l.item.valorNota && l.nota?.length === 1 && bom(l.nota[0]));
  // 1 × 14,49 não dá 14,48: o certo é o que a pessoa marcou ou, sem isso, o que fecha com o total.
  const marcado = new Map(pares().map(l => [l.nota[0].idx, l.item.preco]));
  nota.itens.forEach((x, n) => {
    if (!bom(x) || contaFecha(x.qtd, x.unit, x.total)) return;
    const falta = nota.impresso != null ? r2(nota.impresso - nota.somaItens) : null, pelaConta = r2(x.qtd * x.unit);
    const p = marcado.get(n), outro = r2(x.total / x.qtd);
    const u = p && mesmoPreco(p, x.unit) ? x.unit : p && mesmoPreco(p, outro) ? outro : falta === 0 ? outro : falta != null && mesmoPreco(falta, pelaConta - x.total) ? x.unit : null;
    if (u && contaFecha(x.qtd, u, u === x.unit ? pelaConta : x.total)) nota = corrigirLinha(nota, n, { unit: u, certo: false });
  });
  // Sem o total impresso, um centavo a menos que o marcado é um 9 lido como 8.
  if (nota.impresso == null) for (const l of pares()) if (!l.nota[0].certo && Math.abs(l.item.preco - l.nota[0].unit - 0.01) < 0.001) nota = corrigirLinha(nota, l.nota[0].idx, { unit: l.item.preco, certo: false });
  // Os itens não somam o total impresso: o preço marcado, a um dígito do lido, explica a diferença?
  if (nota.impresso != null && Math.abs(nota.impresso - nota.somaItens) > 0.006) {
    const falta = Math.round((nota.impresso - nota.somaItens) * 100);
    const ms = pares().filter(l => umDigito(l.nota[0].unit, 2).includes(l.item.preco)).map(l => ({ n: l.nota[0].idx, unit: l.item.preco, d: Math.round((l.item.preco - l.nota[0].unit) * l.nota[0].qtd * 100) }));
    const jeitos = [...ms.filter(a => a.d === falta).map(a => [a]), ...ms.flatMap((a, i) => ms.slice(i + 1).filter(b => a.d + b.d === falta).map(b => [a, b]))];
    if (jeitos.length === 1) for (const a of jeitos[0]) nota = corrigirLinha(nota, a.n, { unit: a.unit, certo: false });
  }
  return nota;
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
