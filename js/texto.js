// Texto em português: normalizar, números por extenso, singular e semelhança entre nomes.
// Módulo puro (sem navegador), testado em tests/texto.test.js.

/** Minúsculas, sem acentos, sem pontuação (mantém vírgula e ponto de números), espaços simples. */
export function normalizar(s) {
  return String(s ?? '')
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/(\d)[.,](\d)/g, '$1\u0001$2')      // protege 4,99 e 1.5
    .replace(/r\$/g, ' r$ ')
    .replace(/[^a-z0-9$\u0001\s]/g, ' ')
    .replace(/\u0001/g, ',')
    .replace(/\s+/g, ' ')
    .trim();
}

const VALORES = {
  zero: 0, um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9,
  dez: 10, onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezessete: 17,
  dezoito: 18, dezenove: 19, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70,
  oitenta: 80, noventa: 90, cem: 100, cento: 100, duzentos: 200, duzentas: 200, trezentos: 300, trezentas: 300,
  quatrocentos: 400, quatrocentas: 400, quinhentos: 500, quinhentas: 500, seiscentos: 600, seiscentas: 600,
  setecentos: 700, setecentas: 700, oitocentos: 800, oitocentas: 800, novecentos: 900, novecentas: 900,
};

/**
 * Troca números por extenso por dígitos num texto já normalizado:
 * "vinte e cinco" → "25", "cento e vinte" → "120", "mil e quinhentos" → "1500".
 * "vinte e cinco e noventa" → "25 e 90" (o "e" só junta parte menor: 20 + 5, não 25 + 90).
 * "um/uma" sozinhos viram 1 (na lista de compras, "um leite" é quantidade).
 */
export function numerosPorExtenso(texto) {
  const t = String(texto).split(' ').filter(Boolean);
  const out = [];
  let i = 0;
  while (i < t.length) {
    if (!(t[i] in VALORES) && t[i] !== 'mil') { out.push(t[i]); i++; continue; }
    let total = 0, atual = 0, ultimo = Infinity, j = i, fim = i;
    while (j < t.length) {
      const w = t[j];
      if (w === 'mil') {
        total += (atual || 1) * 1000; atual = 0; ultimo = 1000; j++; fim = j; continue;
      }
      if (w in VALORES) {
        const v = VALORES[w];
        if (j > i && t[j - 1] !== 'e' && t[j - 1] !== 'mil') break; // "dois tres" são dois números
        if (v >= ultimo) break;
        atual += v; ultimo = v; j++; fim = j; continue;
      }
      if (w === 'e' && j + 1 < t.length && t[j + 1] in VALORES && VALORES[t[j + 1]] < ultimo) { j++; continue; }
      break;
    }
    out.push(String(total + atual));
    i = fim;
  }
  return out.join(' ');
}

/** Converte "4,99" / "4.99" / "1.234,50" em número. */
export function paraNumero(s) {
  if (typeof s === 'number') return s;
  let t = String(s ?? '').trim().replace(/r\$|\s/gi, '');
  if (!t) return NaN;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  return Number(t);
}

const CONECTORES = new Set(['de', 'do', 'da', 'dos', 'das', 'em', 'com', 'sem', 'para', 'pra', 'p', 'tipo', 'sabor']);
const INVARIAVEIS = new Set(['lapis', 'onibus', 'pires', 'virus', 'atlas', 'gas', 'mais', 'menos', 'chips', 'tenis', 'oculos', 'pires', 'cuscuz', 'ananas', 'arroz', 'gras', 'minas']);

/** Singular de uma palavra (com ou sem acento): pães → pão, limões → limão, papéis → papel, ovos → ovo. */
export function singularPalavra(p) {
  const w = String(p);
  const base = w.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (base.length <= 3 || INVARIAVEIS.has(base) || !base.endsWith('s')) return w;
  if (/[áéíóúâêô]s$/i.test(w)) return w; // francês, inglês, gás: já são singular
  const troca = (n, por) => w.slice(0, w.length - n) + por;
  if (/(o|a)es$/.test(base) && /[õã]es$/i.test(w)) return troca(3, 'ão');
  if (/aos$/.test(base) && /ãos$/i.test(w)) return troca(1, '');
  if (base.endsWith('oes') || base.endsWith('aes')) return troca(3, 'ao');
  if (base.endsWith('eis')) return troca(3, /é/i.test(w.slice(-3)) ? 'el' : 'el');
  if (base.endsWith('ais')) return troca(2, 'l');
  if (base.endsWith('ois')) return troca(2, 'l');
  if (base.endsWith('res') || base.endsWith('zes')) return troca(2, '');
  if (base.endsWith('ns')) return troca(2, 'm');
  if (base.endsWith('ses') && base.length > 5) return troca(2, '');
  return troca(1, '');
}

/** Singular de um nome de produto: só as palavras antes de "de/em/com..." ("molho de tomates" fica igual). */
export function singular(nome) {
  const ws = String(nome ?? '').trim().split(/\s+/).filter(Boolean);
  let parar = false;
  return ws.map((w, i) => {
    const n = normalizar(w);
    if (CONECTORES.has(n)) parar = true;
    if (parar || i > 2) return w;
    return singularPalavra(w);
  }).join(' ');
}

/** Chave de um produto: singular, sem acento, sem artigos. "Os Pães Franceses" → "pao frances". */
export function chave(nome) {
  return normalizar(singular(String(nome ?? '').trim()))
    .split(' ').filter(w => w && !['o', 'a', 'os', 'as'].includes(w)).join(' ');
}

/** Primeira letra maiúscula. */
export const capitalizar = (s) => { const t = String(s ?? '').trim(); return t ? t[0].toUpperCase() + t.slice(1) : t; };

function levenshtein(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m) return n; if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}

/** Quanto dois textos se parecem letra a letra (0 a 1). */
export function parecidas(a, b) {
  const x = normalizar(a), y = normalizar(b), n = Math.max(x.length, y.length);
  return n ? 1 - levenshtein(x, y) / n : 0;
}

/** Quanto [falado] parece com [nome] (0 a 1). Usado em "risca o arroz" para achar o item certo. */
export function semelhanca(falado, nome) {
  const a = chave(falado), b = chave(nome);
  if (!a || !b) return 0;
  if (a === b) return 1;
  const ta = a.split(' '), tb = b.split(' ');
  const pal = (x, y) => x === y || (x.length >= 4 && y.startsWith(x)) || (y.length >= 4 && x.startsWith(y)) ||
    (Math.min(x.length, y.length) >= 5 && levenshtein(x, y) <= 1);
  const achadas = ta.filter(x => tb.some(y => pal(x, y))).length;
  if (!achadas) {
    const d = levenshtein(a, b);
    return Math.max(0, 1 - d / Math.max(a.length, b.length)) * 0.8;
  }
  // Todas as palavras faladas estão no nome ("arroz" ↔ "arroz integral"): forte.
  const cobertura = achadas / ta.length;
  const extra = achadas / tb.length;
  return 0.6 * cobertura + 0.4 * extra;
}

/** Item mais parecido com o texto falado, ou null se nenhum passa de [minimo]. */
export function maisParecido(falado, itens, nomeDe = (x) => x.nome, minimo = 0.55) {
  let melhor = null, nota = minimo;
  for (const it of itens) {
    const s = semelhanca(falado, nomeDe(it));
    if (s > nota || (s === nota && melhor == null && s > minimo)) { melhor = it; nota = s; }
  }
  return melhor;
}
