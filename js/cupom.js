// Prepara a foto do cupom para o leitor de texto. Muitos cupons saem com as linhas encostadas uma na
// outra, e o leitor mistura as linhas ou desiste. Aqui a foto é clareada por igual, cada linha é achada
// (mesmo com o papel um pouco torto) e recortada, e as linhas são remontadas com espaço entre elas.
// Módulo puro (só contas com pixels), testado em tests/cupom.test.js.

/** Clareia por igual: divide cada ponto pela média em volta. Some sombra e o verso do papel que aparece fraco. */
export function clarear(cinza, w, h, raio = Math.round(Math.max(w, h) / 45)) {
  const soma = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let linha = 0;
    for (let x = 0; x < w; x++) {
      linha += cinza[y * w + x];
      soma[(y + 1) * (w + 1) + x + 1] = soma[y * (w + 1) + x + 1] + linha;
    }
  }
  const out = new Uint8ClampedArray(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - raio), y1 = Math.min(h, y + raio + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - raio), x1 = Math.min(w, x + raio + 1);
      const media = (soma[y1 * (w + 1) + x1] - soma[y0 * (w + 1) + x1] - soma[y1 * (w + 1) + x0] + soma[y0 * (w + 1) + x0]) / ((y1 - y0) * (x1 - x0));
      const r = cinza[y * w + x] / (media || 1); // 1 = papel; tinta fica bem abaixo
      out[y * w + x] = (r - 0.5) / 0.42 * 255;
    }
  }
  return out;
}

/** Quanta tinta tem em cada linha de pixels da faixa [y0, y1), seguindo a inclinação [k]. */
function perfil(tinta, w, h, y0, y1, k) {
  const p = new Float64Array(y1 - y0), meio = w / 2;
  for (let x = 0; x < w; x += 2) {
    const d = Math.round(k * (x - meio));
    for (let y = y0; y < y1; y++) { const yy = y + d; if (yy >= 0 && yy < h) p[y - y0] += tinta[yy * w + x]; }
  }
  return p;
}
const suavizar = (p, r) => p.map((_, i) => { let s = 0, n = 0; for (let j = Math.max(0, i - r); j <= Math.min(p.length - 1, i + r); j++) { s += p[j]; n++; } return s / n; });
const nitidez = (p) => { let s = 0; for (let i = 3; i < p.length; i++) s += (p[i] - p[i - 3]) ** 2; return s; };

function inclinacao(tinta, w, h, y0, y1) {
  let melhor = 0, nota = -1;
  for (let k = -0.08; k <= 0.0801; k += 0.005) { const n = nitidez(perfil(tinta, w, h, y0, y1, k)); if (n > nota) { nota = n; melhor = k; } }
  return melhor;
}

/**
 * Distância entre as linhas (em pixels), ou null. Testa cada passo: o perfil tem que se repetir nesse passo e
 * se opor no meio dele. Assim itens de duas linhas não viram passo dobrado, nem o contorno do dedo vira linha.
 */
function passoDasLinhas(perfis) {
  const min = 12, max = 80, fim = Math.round(max * 1.32), nota = new Float64Array(fim + 1);
  for (const bruto of perfis) for (let d = Math.round(min * 0.68); d <= fim; d++) {
    const lento = suavizar(bruto, d), p = bruto.map((v, i) => v - lento[i]);
    const desvio = Math.sqrt(p.reduce((s, v) => s + v * v, 0) / p.length);
    if (!desvio || d * 1.5 >= p.length * 0.75) continue;
    for (let i = 0; i < p.length; i++) p[i] = Math.max(-2, Math.min(2, p[i] / desvio));
    const c = (k) => { let s = 0; for (let i = k; i < p.length; i++) s += p[i] * p[i - k]; return s / (p.length - k); };
    nota[d] += c(d) - 0.5 * (c(Math.round(d / 2)) + c(Math.round(d * 1.5)));
  }
  // Vale o pico que mais se destaca dos vizinhos.
  const destaque = (d) => {
    for (let j = 1; j <= 3; j++) if (nota[d - j] > nota[d] || nota[d + j] > nota[d]) return 0;
    return nota[d] - (nota[Math.round(d * 0.68)] + nota[Math.round(d * 1.32)]) / 2;
  };
  let melhor = null;
  for (let d = min; d <= max; d++) if (destaque(d) > perfis.length * 0.08 && (!melhor || destaque(d) > destaque(melhor))) melhor = d;
  if (!melhor) return null;
  // Itens de duas linhas repetem de duas em duas: se na metade também tem pico, o passo é a metade.
  for (let d = Math.max(min, Math.round(melhor / 2) - 3); d <= Math.round(melhor / 2) + 3; d++) if (destaque(d) > destaque(melhor) * 0.4) return d;
  return melhor;
}

/**
 * Linhas de texto [início, fim] no perfil. Blocos com branco em volta são fáceis; dentro de um bloco de linhas
 * encostadas, escolhe os cortes que passam por menos tinta e ficam a um passo um do outro (programação dinâmica).
 */
function acharLinhas(p, passo, w) {
  const forte = Float64Array.from(p).sort()[Math.floor(p.length * 0.9)] || 1;
  const vazio = Math.max(forte * 0.04, w * 0.0015);
  const linhas = [];
  for (let y = 0; y < p.length; y++) {
    if (p[y] <= vazio) continue;
    const a = y;
    while (y < p.length && p[y] > vazio) y++;
    const b = y - 1, tam = b - a + 1;
    if (tam < passo * 0.3) continue;
    if (tam < passo * 1.35) { linhas.push([a, b]); continue; }
    const custo = new Float64Array(tam + 1).fill(Infinity), de = new Int32Array(tam + 1).fill(-1);
    custo[0] = 0;
    for (let i = 1; i <= tam; i++) {
      const tinta = i === tam ? 0 : p[a + i] / forte;
      for (let d = Math.round(passo * 0.7); d <= passo * 1.4 && d <= i; d++) {
        if (custo[i - d] === Infinity) continue;
        const c = custo[i - d] + tinta + 3 * ((d - passo) / passo) ** 2;
        if (c < custo[i]) { custo[i] = c; de[i] = i - d; }
      }
    }
    if (custo[tam] === Infinity) { linhas.push([a, b]); continue; }
    const cortes = [];
    for (let i = tam; i > 0; i = de[i]) cortes.unshift([a + de[i], a + i - 1]);
    linhas.push(...cortes);
  }
  return linhas;
}

/** Onde o papel começa e acaba: dedo, sombra e borda deixam colunas escuras em quase todas as linhas. */
function margens(claro, w, linhas) {
  const c = new Float64Array(w);
  let n = 0;
  for (const [a, b] of linhas) for (let y = a; y <= b; y += 2, n++) for (let x = 0; x < w; x++) c[x] += claro[y * w + x] < 215 ? 1 : 0;
  const cheia = suavizar(c, Math.round(w / 200)).map(v => v / n > 0.42);
  let x0 = 0, x1 = w;
  for (let x = 0; x < w * 0.25; x++) if (cheia[x]) x0 = x + Math.round(w / 150);
  for (let x = w - 1; x > w * 0.75; x--) if (cheia[x]) x1 = x - Math.round(w / 150);
  return [x0, x1];
}

/** Apaga pedacinhos da linha de cima ou de baixo que vieram no recorte: manchas baixas encostadas na borda. */
function tirarSobras(img, w, y0, y1, maxAlt) {
  const visto = new Uint8Array(w * (y1 - y0 + 1));
  for (const borda of [y0, y1]) for (let x = 0; x < w; x++) {
    if (img[borda * w + x] > 150 || visto[(borda - y0) * w + x]) continue;
    const pilha = [borda * w + x], mancha = [];
    visto[(borda - y0) * w + x] = 1;
    let menor = borda, maior = borda;
    while (pilha.length) {
      const i = pilha.pop(), y = Math.floor(i / w), xx = i % w;
      mancha.push(i);
      if (y < menor) menor = y; if (y > maior) maior = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const ny = y + dy, nx = xx + dx;
        if (ny < y0 || ny > y1 || nx < 0 || nx >= w) continue;
        const v = (ny - y0) * w + nx;
        if (!visto[v] && img[ny * w + nx] <= 190) { visto[v] = 1; pilha.push(ny * w + nx); }
      }
    }
    if (maior - menor + 1 <= maxAlt) for (const i of mancha) img[i] = 255;
  }
}

/**
 * Acha as linhas do cupom. [cinza]: um byte por ponto. Devolve o que o montarLinhas precisa, ou null
 * quando não parece um cupom (aí vale a foto inteira).
 */
export function separarLinhas(cinza, w, h) {
  const claro = clarear(cinza, w, h);
  const tinta = new Uint8Array(w * h);
  for (let i = 0; i < tinta.length; i++) tinta[i] = claro[i] < 110 ? 1 : 0;
  // O papel pode estar torto e curvo: mede a inclinação por faixa.
  const faixa = Math.round(h / 9), faixas = [];
  for (let y = 0; y + faixa / 2 < h; y += Math.round(faixa / 2)) {
    const y1 = Math.min(h, y + faixa), k = inclinacao(tinta, w, h, y, y1);
    faixas.push({ meio: (y + y1) / 2, k, p: perfil(tinta, w, h, y, y1, k) });
  }
  const passo = passoDasLinhas(faixas.map(f => f.p));
  if (!passo) return null;
  const kEm = (y) => {
    if (y <= faixas[0].meio) return faixas[0].k;
    for (let i = 1; i < faixas.length; i++) if (y <= faixas[i].meio) { const a = faixas[i - 1], b = faixas[i], t = (y - a.meio) / (b.meio - a.meio); return a.k + t * (b.k - a.k); }
    return faixas.at(-1).k;
  };
  // Perfil da folha toda, cada altura com a sua inclinação.
  const meio = w / 2, geral = new Float64Array(h);
  for (let y = 0; y < h; y++) { const k = kEm(y); for (let x = 0; x < w; x += 2) { const yy = y + Math.round(k * (x - meio)); if (yy >= 0 && yy < h) geral[y] += tinta[yy * w + x]; } }
  const linhas = acharLinhas(suavizar(geral, Math.max(1, Math.round(passo * 0.04))), passo, w);
  if (linhas.length < 3) return null;
  return { claro, w, h, passo, linhas: linhas.map(([a, b]) => ({ a, b, k: kEm((a + b) / 2) })), margens: margens(claro, w, linhas) };
}

/**
 * Monta a imagem com espaço entre as linhas. [cima], [baixo]: quanto pegar além do corte (em passos; as
 * vírgulas descem um pouco abaixo da linha). [suave]: quantas vezes suavizar a impressão pontilhada.
 * Devolve { cinza, w, h, linhas: [[y início, y fim]] }.
 */
export function montarLinhas(sep, { cima = 0.04, baixo = 0.1, suave = 1 } = {}) {
  const { claro, w, h, passo, linhas, margens: [x0, x1] } = sep;
  const meio = w / 2, folga = Math.round(passo * 0.45), acima = Math.round(passo * cima), abaixo = Math.round(passo * baixo);
  const alt = linhas.reduce((s, l) => s + l.b - l.a + 1 + acima + abaixo + folga, folga);
  let out = new Uint8ClampedArray(w * alt).fill(255);
  const onde = [];
  let yo = folga;
  for (const { a, b, k } of linhas) {
    const inicio = yo;
    for (let y = a - acima; y <= b + abaixo; y++, yo++) {
      for (let x = x0; x < x1; x++) { const yy = y + Math.round(k * (x - meio)); if (yy >= 0 && yy < h) out[yo * w + x] = claro[yy * w + x]; }
    }
    tirarSobras(out, w, inicio, yo - 1, passo * 0.3);
    onde.push([inicio, yo - 1]);
    yo += folga;
  }
  for (let i = 0; i < suave; i++) out = borrar(out, w, alt);
  return { cinza: out, w, h: alt, linhas: onde };
}

function borrar(g, w, h) {
  const t = new Uint8ClampedArray(g), o = new Uint8ClampedArray(g);
  for (let y = 0; y < h; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; t[i] = (g[i - 1] + 2 * g[i] + g[i + 1]) / 4; }
  for (let y = 1; y < h - 1; y++) for (let x = 0; x < w; x++) { const i = y * w + x; o[i] = (t[i - w] + 2 * t[i] + t[i + w]) / 4; }
  return o;
}
