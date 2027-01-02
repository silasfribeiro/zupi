// Peso: o que se compra a peso (queijo, frios, carnes), como ler um peso falado ou digitado
// e quanto vale um item quando o preço é por kg.
// Módulo puro, testado em tests/peso.test.js.
import { normalizar, numerosPorExtenso, paraNumero, chave } from './texto.js';

export const ehPeso = (unidade) => unidade === 'kg' || unidade === 'g';

const r3 = (v) => Math.round(v * 1000) / 1000;

/** Peso em kg: (400, 'g') → 0.4. Sem unidade de peso, null. */
export function emKg(qtd, unidade) {
  const n = Number(qtd) || 0;
  if (!(n > 0) || !ehPeso(unidade)) return null;
  return unidade === 'g' ? n / 1000 : n;
}

// Balcão de frios e açougue. Frutas e verduras ficam de fora: quase sempre se fala por unidade.
const FRIOS = 'queijo|mussarela|mucarela|parmesao|provolone|gorgonzola|presunto|apresuntado|mortadela|salame|peito de peru|blanquet|copa'.split('|');
const CARNES = 'carne|patinho|alcatra|picanha|contrafile|contra file|maminha|fraldinha|acem|musculo|costela|costelinha|cupim|lagarto|coxao|file|bife|frango|peito de frango|coxa|sobrecoxa|asa|linguica|calabresa|bacon|porco|lombo|pernil|bisteca|peixe|tilapia|salmao|bacalhau|merluza|camarao|charque|figado|coracao'.split('|');
// Começam igual, mas vêm em pacote ou em unidade.
const EMBALADOS = /^(?:queijo ralado|queijo petit|carne de (?:soja|lata|hamburguer)|carne enlatada|frango (?:assado|empanado)|file de sardinha|coracao de (?:alcachofra|palmito))\b/;

const comecaCom = (k, lista) => lista.some(p => k === p || k.startsWith(p + ' '));

/** 'frios', 'carnes' ou null: o jeito como este produto é vendido no balcão. */
export function balcao(nome) {
  const k = chave(nome);
  if (!k || EMBALADOS.test(k)) return null;
  return comecaCom(k, FRIOS) ? 'frios' : comecaCom(k, CARNES) ? 'carnes' : null;
}
export const vendidoAPeso = (nome) => balcao(nome) != null;

/** Falta perguntar o peso? Só quando foi falado sem quantidade ("queijo", não "2 queijos"). */
export const faltaPeso = (it) => !it.unidade && (it.qtd || 1) === 1 && vendidoAPeso(it.nome);

/** Pesos prontos para tocar, conforme o balcão. */
export function pesosComuns(nome) {
  return balcao(nome) === 'carnes'
    ? [{ qtd: 500, unidade: 'g' }, { qtd: 1, unidade: 'kg' }, { qtd: 1.5, unidade: 'kg' }, { qtd: 2, unidade: 'kg' }]
    : [{ qtd: 200, unidade: 'g' }, { qtd: 300, unidade: 'g' }, { qtd: 400, unidade: 'g' }, { qtd: 500, unidade: 'g' }];
}

/**
 * Lê um peso: "400 gramas", "400g", "meio quilo", "um quilo e meio", "0,385 kg".
 * Só o número: a partir de 20 é grama ("400"), abaixo disso é quilo ("1,5"). Não entendeu: null.
 */
export function lerPeso(texto) {
  const t = numerosPorExtenso(normalizar(texto)).replace(/(\d)([a-z])/g, '$1 $2');
  if (/^meio (?:quilo|kilo|kg)\b/.test(t)) return { qtd: 500, unidade: 'g' };
  const m = t.match(/^(\d+(?:,\d+)?)\s*(kg|kgs|quilos?|kilos?|g|gr|gramas?)?( e meio)?(?:\s+(kg|quilos?|kilos?))?\b/);
  if (!m) return null;
  let qtd = paraNumero(m[1]);
  const un = m[2] || m[4];
  const unidade = un ? (/^g/.test(un) ? 'g' : 'kg') : (qtd >= 20 ? 'g' : 'kg');
  if (m[3] && unidade === 'kg') qtd += 0.5;
  return qtd > 0 ? { qtd: r3(qtd), unidade } : null;
}

/**
 * Quantidade depois de pedir de novo um produto que já está na lista. [ja] e [n]: { qtd, unidade }.
 * Pesos se somam (300 g + 1 kg = 1,3 kg); sem peso falado, fica o peso que já tinha.
 */
export function somarQtd(ja, n) {
  const a = emKg(ja.qtd, ja.unidade), b = emKg(n.qtd, n.unidade);
  if (a != null && b != null) {
    if (ja.unidade === n.unidade) return { qtd: r3(ja.qtd + n.qtd), unidade: ja.unidade };
    const kg = r3(a + b);
    return kg >= 1 ? { qtd: kg, unidade: 'kg' } : { qtd: Math.round(kg * 1000), unidade: 'g' };
  }
  if (a != null && !n.unidade) return { qtd: ja.qtd, unidade: ja.unidade };
  const mesma = (ja.unidade || null) === (n.unidade || null);
  return { qtd: mesma ? r3((ja.qtd || 1) + (n.qtd || 1)) : (n.qtd || 1), unidade: n.unidade || ja.unidade || null };
}

/**
 * O preço marcado já é o total ("queijo 400 g, 24 reais")? O item guarda isso em [pacote]. Os marcados
 * em kg antes dessa versão não têm, e neles o preço é de cada quilo.
 */
export const precoDoPacote = (it) => !it?.porKg && (it?.unidade === 'g' || it?.unidade === 'ml' || !!it?.pacote);

/**
 * Tem preço por kg, mas só vai ser pesado no caixa? O valor é uma estimativa: unidades vezes o peso médio de uma
 * ([pesoUn], em gramas) ou, sem média, um quilo. O preço por kg continua sendo real.
 */
export const estimado = (it) => !!it?.porKg && it.preco > 0 && !(it.valorNota > 0) && emKg(it.qtd, it.unidade) == null;
export const kgEstimado = (it) => (it?.pesoUn > 0 ? r3((Number(it.qtd) || 1) * it.pesoUn / 1000) : 1);

/** Quanto custa o item inteiro. Preço por kg: vezes o peso (o da nota vale como foi cobrado). */
export function valorDe(it) {
  const p = Number(it?.preco) || 0;
  if (it?.valorNota > 0) return it.valorNota;
  if (it?.porKg) return p * (emKg(it.qtd, it.unidade) ?? kgEstimado(it));
  if (precoDoPacote(it)) return p;
  return p * (Number(it?.qtd) || 1);
}

/** Valor previsto pelo último preço pago [ult], ajustado para o peso de agora quando dá. [pesoUn]: gramas de uma unidade. */
export function valorPrevisto(it, ult, pesoUn = null) {
  if (it.preco > 0) return valorDe(it);
  if (!(ult?.preco > 0)) return null;
  const kg = emKg(it.qtd, it.unidade);
  if (!ult.porKg && ult.kg > 0 && kg != null) return ult.preco / ult.kg * kg;
  // "1×" é o que aparece quando ninguém disse quanto: aí vale um quilo. "10 bananas" usa o peso médio.
  return valorDe({ qtd: it.qtd, unidade: it.unidade, pacote: it.pacote, preco: ult.preco, porKg: ult.porKg, pesoUn: it.qtd > 1 ? pesoUn : null });
}

const r2 = (v) => Math.round((v + Number.EPSILON) * 100) / 100;

/** Preço por kg de um item com peso (o da etiqueta da balança, se veio dela), ou null. */
export function precoPorKg(it) {
  if (!(it?.preco > 0)) return null;
  if (it.porKg) return it.preco;
  const kg = emKg(it.qtd, it.unidade);
  if (kg == null || !precoDoPacote(it)) return null;
  const daEtiqueta = new Set((it.pacotes || []).map(p => p.porKg || 0));
  return daEtiqueta.size === 1 && !daEtiqueta.has(0) ? [...daEtiqueta][0] : r2(it.preco / kg);
}

// ---------------------------------------------------------------- Vários pacotes no mesmo item
// Dois queijos com pesos e preços diferentes são um item só. Cada pacote: { qtd, unidade, total, porKg? }.

/** Junta os pacotes no item: soma o peso (ou a quantidade) e o preço. */
export function somarPacotes(pacotes) {
  const ps = pacotes.filter(p => p.total > 0);
  if (!ps.length) return null;
  const pesos = ps.map(p => emKg(p.qtd, p.unidade));
  const soma = { preco: r2(ps.reduce((s, p) => s + p.total, 0)), porKg: false, pacote: true, pacotes: ps };
  if (pesos.every(k => k != null)) {
    const kg = r3(pesos.reduce((s, k) => s + k, 0));
    return { ...soma, ...(kg >= 1 ? { qtd: kg, unidade: 'kg' } : { qtd: Math.round(kg * 1000), unidade: 'g' }) };
  }
  const un = ps.every(p => p.unidade === ps[0].unidade) ? ps[0].unidade || null : null;
  return { ...soma, qtd: r3(ps.reduce((s, p, i) => s + (pesos[i] != null ? 1 : p.qtd || 1), 0)), unidade: un };
}

/** Item que já tem preço, como lista de pacotes (para somar mais um). */
export function pacotesDe(it) {
  if (!(it?.preco > 0)) return [];
  if (it.pacotes?.length) return it.pacotes;
  return [{ qtd: it.qtd || 1, unidade: it.unidade || null, total: r2(valorDe(it)), porKg: it.porKg ? it.preco : null }];
}

/** Mudou a quantidade ou o peso de um item com pacotes: a soma não vale mais, fica o preço médio (por kg ou por unidade). */
export function desfazerPacotes(it) {
  if (!it.pacotes) return {};
  const kg = precoPorKg(it);
  return kg ? { pacotes: null, pacote: false, preco: kg, porKg: true }
    : { pacotes: null, pacote: false, porKg: false, preco: it.preco > 0 ? r2(it.preco / (it.qtd || 1)) : it.preco };
}

/** Quanto o + e o − mudam na quantidade: 100 g, meio quilo ou uma unidade. */
export function mudarQtd(it, sinal) {
  const passo = { g: 100, ml: 100, kg: 0.5, L: 0.5 }[it.unidade] || 1;
  const q = Number(it.qtd) || 1;
  // Peso quebrado (385 g) vai para o próximo número redondo.
  const n = sinal > 0 ? Math.floor(r3(q / passo) + 1) * passo : Math.ceil(r3(q / passo) - 1) * passo;
  return n > 0 ? r3(n) : null; // null: não dá para diminuir mais
}

/**
 * Quantos % o preço mudou de [antes] para [agora], ou 0. Compara o preço de cada um ou de cada quilo,
 * nunca o total. Os dois no formato do histórico: { preco, porKg, kg? }. Um a peso e o outro não: 0.
 */
export function variacao(agora, antes) {
  if (!(agora?.preco > 0) || !(antes?.preco > 0)) return 0;
  const doKg = (p) => (p.porKg ? p.preco : p.kg > 0 ? p.preco / p.kg : null);
  const a = doKg(agora), b = doKg(antes);
  if ((a == null) !== (b == null)) return 0;
  const [x, y] = a == null ? [agora.preco, antes.preco] : [a, b];
  return Math.abs(x - y) < 0.01 ? 0 : Math.round((x / y - 1) * 100) || 0;
}
