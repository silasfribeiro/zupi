// Lê o preço de uma etiqueta de gôndola a partir do texto do OCR.
// O OCR devolve palavras com o tamanho (altura) de cada uma: o preço de verdade é quase
// sempre o número maior da etiqueta. Também entende "R$ 12,99", "12⁹⁹" (centavos pequenos),
// preço por kg, "de R$ 15,99 por R$ 12,99", "leve 3 pague 2" e preço de clube/cartão.
// Módulo puro, testado em tests/etiqueta.test.js.
import { normalizar } from './texto.js';

const PRECO = /^(?:r\$)?(\d{1,4})[.,](\d{2})$/i;

/**
 * [entrada]: { texto, palavras?: [{ texto, altura, x, y, largura? }] } ou só o texto.
 * Devolve { preco, porKg, alternativas: [números], leve, pague, atacado: { min, preco } | null, clube, de } ou null.
 */
export function lerEtiqueta(entrada) {
  const texto = typeof entrada === 'string' ? entrada : entrada?.texto || '';
  const palavras = (typeof entrada === 'object' && entrada?.palavras?.length)
    ? entrada.palavras
    : texto.split(/\s+/).filter(Boolean).map((t, i) => ({ texto: t, altura: 0, x: i, y: 0 }));
  const norm = normalizar(texto);

  const cand = [];
  for (let i = 0; i < palavras.length; i++) {
    const w = palavras[i];
    const t = String(w.texto).replace(/[oO](?=\d)|(?<=\d)[oO]/g, '0').replace(/[^\d.,r$R]/g, '');
    let m = t.match(PRECO);
    if (m) { cand.push({ valor: Number(m[1] + '.' + m[2]), altura: w.altura || 0, i }); continue; }
    // "12" grande seguido de "99" pequeno (centavos sobrescritos)
    const n = palavras[i + 1];
    const t2 = n ? String(n.texto).replace(/[^\d]/g, '') : '';
    if (/^\d{1,4}$/.test(t.replace(/r\$/i, '')) && /^\d{2}$/.test(t2) && n &&
        (!w.altura || !n.altura || n.altura < w.altura * 0.85)) {
      cand.push({ valor: Number(t.replace(/r\$/i, '') + '.' + t2), altura: w.altura || 0, i });
      i++; continue;
    }
    // "1299" colado (OCR perdeu a vírgula) só se for o maior texto e tiver R$ antes
    m = t.match(/^r\$(\d{3,5})$/i);
    if (m) cand.push({ valor: Number(m[1]) / 100, altura: w.altura || 0, i });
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
  const porKg = /(\/ ?kg|\bkg\b|\bquilo\b|\bkilo\b|preco por kg)/.test(norm) &&
    !/\b\d+ ?(?:kg|g)\b/.test(norm.replace(/(\d+),(\d+)/g, '')); // "arroz 5kg" é o peso do pacote, não preço por kg

  return {
    preco: escolhido.valor,
    porKg,
    alternativas: [...new Set(cand.map(c => c.valor))].filter(v => v !== escolhido.valor),
    de: porItem && deItem && porItem !== deItem ? deItem.valor : null,
    leve: leve ? Number(leve[1]) : null,
    pague: leve ? Number(leve[2]) : null,
    atacado: atacado ? { min: Number(atacado[1]), preco: Number(atacado[2] + '.' + atacado[3]) } : null,
    clube,
  };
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
