// Conferência da nota fiscal (NFC-e / cupom): lê o texto do OCR e compara com o que foi
// marcado na compra. Aponta item cobrado a mais, cobrado duas vezes, que não veio na nota,
// que veio sem estar na lista, e os descontos.
// Módulo puro, testado em tests/nota.test.js.
import { normalizar, paraNumero, chave } from './texto.js';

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
      const it = { n: Number(ini[1]), codigo: ini[2] || null, descricao: limparDescricao(desc) };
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

/** Palavras da descrição do cupom, com abreviações expandidas e sem medidas ("1L", "5KG"). */
export function palavrasDaNota(desc) {
  return normalizar(desc).split(' ')
    .filter(w => w && !/^\d+(?:,\d+)?(?:kg|g|ml|l|lt|un|m|cm)?$/.test(w) && !/^\d/.test(w))
    .map(w => (w in ABREV ? ABREV[w] : w))
    .filter(Boolean)
    .map(w => chave(w));
}

/** Quanto um item da lista parece com uma linha da nota (0 a 1). */
export function combina(nomeItem, descricaoNota) {
  const a = chave(nomeItem).split(' ').filter(Boolean);
  const b = palavrasDaNota(descricaoNota);
  if (!a.length || !b.length) return 0;
  const bate = (x, y) => x === y || (y.length >= 3 && x.startsWith(y)) || (x.length >= 3 && y.startsWith(x));
  const achadas = a.filter(x => b.some(y => bate(x, y))).length;
  if (!achadas) return 0;
  // A primeira palavra do item ("leite", "arroz") é a mais importante.
  const primeira = b.some(y => bate(a[0], y)) ? 0.2 : 0;
  return Math.min(1, (achadas / a.length) * 0.8 + primeira);
}

const r2 = (v) => Math.round(v * 100) / 100;

/**
 * Compara os itens marcados na compra com a nota.
 * [marcados]: [{ id, nome, qtd, preco (unitário, da etiqueta), unidade }].
 * Devolve { linhas: [...], problemas, totalMarcado, totalNota, aPagar, descontos, economia }.
 * Tipos: ok | a_mais | duplicado | quantidade | nao_veio | nao_marcado.
 */
export function conferir(marcados, nota) {
  const itensNota = (nota?.itens || []).map((x, i) => ({ ...x, idx: i, usado: false }));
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
    if (ja.length && !ja.some(y => (y.codigo && y.codigo === p.x.codigo) || normalizar(y.descricao) === normalizar(p.x.descricao))) continue;
    p.x.usado = true; ja.push(p.x); casou.set(p.m.id, ja);
  }

  const linhas = [];
  for (const m of marcados) {
    const ls = casou.get(m.id) || [];
    if (!ls.length) { linhas.push({ tipo: 'nao_veio', item: m, texto: `${m.nome} foi marcado, mas não aparece na nota.` }); continue; }
    const qtdNota = r2(ls.reduce((s, y) => s + y.qtd, 0));
    const totalNota = r2(ls.reduce((s, y) => s + y.total, 0));
    const qtdLista = Number(m.qtd) || 1;
    const porPeso = ls.some(y => y.unidade === 'kg') || m.unidade === 'kg';
    const unitNota = ls[0].unit;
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
    linhas.push({ tipo: 'nao_marcado', nota: [x], totalNota: x.total, texto: `${x.descricao} (${fmt(x.total)}) está na nota, mas não foi marcado na lista.` });
  }
  const problemas = linhas.filter(l => l.tipo !== 'ok' && l.tipo !== 'nao_marcado').length;
  const totalMarcado = r2(marcados.reduce((s, m) => s + (Number(m.preco) || 0) * (Number(m.qtd) || 1), 0));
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
