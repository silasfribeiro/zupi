// Lê o preço de uma etiqueta de gôndola a partir do texto do OCR.
// O OCR devolve palavras com o tamanho (altura) de cada uma: o preço de verdade é quase
// sempre o número maior da etiqueta. Também entende "R$ 12,99", "12⁹⁹" (centavos pequenos),
// preço por kg, etiqueta da balança, "de R$ 15,99 por R$ 12,99", "leve 3 pague 2" e preço de clube/cartão.
// Módulo puro, testado em tests/etiqueta.test.js.
import { normalizar } from './texto.js';

const PRECO = /^(?:r\$)?(\d{1,4})[.,](\d{2})$/i;

const soDigitos = (t) => String(t).replace(/[^\d]/g, '');

/** Índice da palavra com os centavos do número grande [i], ou -1: dois dígitos menores, encostados à direita. */
function centavosDe(palavras, i) {
  const w = palavras[i];
  const serve = (n) => n && /^\D?\d{2}\D?$/.test(String(n.texto).trim()) && (!w.altura || !n.altura || n.altura < w.altura * 0.85);
  const comLugar = w.altura > 0 && w.largura > 0 && w.x != null && w.y != null;
  if (!comLugar) return serve(palavras[i + 1]) && soDigitos(w.texto).length <= 3 ? i + 1 : -1;
  // Com a posição de cada palavra, número pequeno solto ao lado ("CX12", código) não vira centavo.
  return palavras.findIndex((n, j) => j !== i && serve(n) && n.altura >= w.altura * 0.28 &&
    n.x - (w.x + w.largura) > -0.25 * w.altura && n.x - (w.x + w.largura) < 0.45 * w.altura &&
    n.y >= w.y - 0.25 * w.altura && n.y + n.altura <= w.y + 1.25 * w.altura);
}

/** Preço alto demais para um item de mercado pode ser vírgula fora do lugar: oferece 9,89 para 989,22. */
const semVirgula = (v) => (v >= 100 ? [Number(String(Math.round(v * 100)).slice(0, 3)) / 100] : []);

/**
 * [entrada]: { texto, palavras?: [{ texto, altura, x, y, largura? }] } ou só o texto.
 * Devolve { preco, porKg, alternativas: [números], leve, pague, atacado: { min, preco } | null, clube, de } ou null.
 * Na etiqueta da balança vêm também [pacotes], e [qtd] e [unidade] do primeiro.
 */
export function lerEtiqueta(entrada) {
  const texto = typeof entrada === 'string' ? entrada : entrada?.texto || '';
  const palavras = (typeof entrada === 'object' && entrada?.palavras?.length)
    ? entrada.palavras
    : texto.split(/\s+/).filter(Boolean).map((t, i) => ({ texto: t, altura: 0, x: i, y: 0 }));
  const balanca = lerBalanca(palavras, texto);
  if (balanca.length) {
    return { preco: balanca[0].total, porKg: false, alternativas: [], de: null, leve: null, pague: null, atacado: null, clube: false,
      pacotes: balanca, qtd: balanca[0].qtd, unidade: balanca[0].unidade };
  }
  return lerPreco(palavras, texto);
}

function lerPreco(palavras, texto) {
  const norm = normalizar(texto);
  const cand = [];
  const maiorNumero = Math.max(0, ...palavras.filter(p => /\d/.test(p.texto)).map(p => p.altura || 0));
  const usadas = new Set();
  for (let i = 0; i < palavras.length; i++) {
    if (usadas.has(i)) continue;
    const w = palavras[i];
    const t = String(w.texto).replace(/[oO](?=\d)|(?<=\d)[oO]/g, '0').replace(/[^\d.,r$R]/g, '');
    const m = t.match(PRECO);
    if (m) { cand.push({ valor: Number(m[1] + '.' + m[2]), altura: w.altura || 0, i }); continue; }
    const comRs = /^r\$/i.test(t);
    const n = t.replace(/r\$/i, '');
    if (!/^\d{1,5}$/.test(n)) continue;
    // "12" grande com "99" pequeno encostado (centavos sobrescritos)
    const c = n.length <= 4 ? centavosDe(palavras, i) : -1;
    if (c >= 0) {
      cand.push({ valor: Number(n + '.' + soDigitos(palavras[c].texto)), altura: w.altura || 0, i });
      usadas.add(c); continue;
    }
    // "989" no lugar de "9,89": o OCR perdeu a vírgula. Só o número maior da etiqueta, ou colado no R$.
    const maior = w.altura > 0 && w.altura >= maiorNumero * 0.9 && /^\d+[.,]?$/.test(String(w.texto).trim());
    if (n.length >= 3 && (comRs || (n.length <= 4 && maior && !/^(?:g|gr|kg|ml|l|un|cm|w)$/i.test(palavras[i + 1]?.texto || '')))) {
      cand.push({ valor: Number(n) / 100, altura: w.altura || 0, i });
    }
  }
  if (!cand.length) {
    // Sem palavras: procura no texto corrido
    for (const m of norm.matchAll(/(?:r\$ ?)?(\d{1,4}),(\d{2})\b/g)) cand.push({ valor: Number(m[1] + '.' + m[2]), altura: 0, i: m.index });
  }
  if (!cand.length) return null;

  const antes = (c) => normalizar(palavras.slice(Math.max(0, c.i - 3), c.i).map(p => p.texto).join(' '));
  let escolhido;
  const porItem = cand.find(c => /\bpor\b/.test(antes(c)) && !/\bpor kg\b/.test(antes(c)));
  const deItem = cand.find(c => /\bde\b/.test(antes(c)) && !/\bde \d/.test(antes(c)));
  if (porItem && deItem && porItem !== deItem) escolhido = porItem;
  else {
    const maxAlt = Math.max(...cand.map(c => c.altura));
    escolhido = maxAlt > 0 ? cand.find(c => c.altura === maxAlt) : cand[0];
  }

  const leve = norm.match(/leve (\d+)\D{0,12}pague (\d+)/);
  const atacado = norm.match(/(?:a partir de|acima de|levando) (\d+) (?:un|unidades?|itens|pecas)?\D{0,20}?(\d{1,4}),(\d{2})/);
  const clube = /\b(clube|cartao|app|aplicativo|fidelidade|socio|cliente)\b/.test(norm);
  const porKg = !/\b(?:preco )?por unidade\b/.test(norm) && /(\/ ?kg|\bkg\b|\bquilo\b|\bkilo\b|preco por kg)/.test(norm) &&
    !/\b\d+ ?(?:kg|g)\b/.test(norm.replace(/(\d+),(\d+)/g, '')); // "arroz 5kg" é o peso do pacote, não preço por kg

  return {
    preco: escolhido.valor,
    porKg,
    alternativas: [...new Set([...semVirgula(escolhido.valor), ...cand.map(c => c.valor)])].filter(v => v !== escolhido.valor),
    de: porItem && deItem && porItem !== deItem ? deItem.valor : null,
    leve: leve ? Number(leve[1]) : null,
    pague: leve ? Number(leve[2]) : null,
    atacado: atacado ? { min: Number(atacado[1]), preco: Number(atacado[2] + '.' + atacado[3]) } : null,
    clube,
  };
}

/**
 * Etiqueta da balança (queijo, frios, carnes): tem peso, preço por kg e total, e também tara, datas e hora.
 * A conta diz quem é quem: peso × preço por kg = total. Devolve os pacotes achados na foto (pode ter mais
 * de um): [{ qtd, unidade, total, porKg }].
 */
function lerBalanca(palavras, texto) {
  const ts = palavras.map(p => String(p.texto).replace(/(?<=\d)[oO]|[oO](?=[.,\d])/g, '0'));
  const pesos = [], valores = [];
  for (const t of ts) {
    const p = t.match(/^(\d{1,2})[.,](\d{3})(?!\d)/), v = t.match(/^\D{0,2}(\d{1,4})[.,](\d{2})\D{0,2}$/);
    if (p) pesos.push(Number(p[1] + '.' + p[2]));
    else if (v) valores.push(Number(v[1] + '.' + v[2]));
  }
  const pacote = (kg, porKg, total) => ({ ...(kg >= 1 ? { qtd: kg, unidade: 'kg' } : { qtd: Math.round(kg * 1000), unidade: 'g' }), total, porKg });
  const achados = [], usados = new Set();
  for (const kg of pesos) for (const porKg of new Set(valores)) for (const total of new Set(valores)) {
    if (kg < 0.02 || total === porKg || usados.has(kg + '/' + total) || Math.abs(kg * porKg - total) > 0.015) continue;
    usados.add(kg + '/' + total);
    achados.push(pacote(kg, porKg, total));
  }
  if (achados.length) return achados;
  // Falta um dos três números: só completa a conta se a etiqueta for mesmo de balança.
  if (!/\b(tara|pesagem|peso liquido|peso liq)\b|\bpeso\b.*\btotal\b/.test(normalizar(texto))) return [];
  const total = lerPreco(palavras, texto)?.preco;
  const kg = Math.max(0, ...pesos);
  const outro = valores.filter(v => v !== total);
  if (total > 0 && kg >= 0.05) return [pacote(kg, null, total)];
  if (total > 0 && outro.length === 1 && total / outro[0] >= 0.02) return [pacote(Math.round(total / outro[0] * 1000) / 1000, outro[0], total)];
  return [];
}

/** Preço efetivo por unidade numa promoção "leve N pague M". */
export function precoEfetivo(etq, qtd = 1) {
  if (!etq) return null;
  if (etq.atacado && qtd >= etq.atacado.min) return etq.atacado.preco;
  if (etq.leve && etq.pague && qtd >= etq.leve) {
    const grupos = Math.floor(qtd / etq.leve), resto = qtd % etq.leve;
    return Math.round(((grupos * etq.pague + resto) * etq.preco / qtd) * 100) / 100;
  }
  return etq.preco;
}
