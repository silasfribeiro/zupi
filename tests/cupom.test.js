import { test } from 'node:test';
import assert from 'node:assert/strict';
import { separarLinhas, montarLinhas } from '../js/cupom.js';

/** "Cupom" desenhado com tracinhos no lugar das letras: linhas de [passo] pixels, letras de [alt], papel torto [k]. */
function desenhar({ linhas = 24, passo = 36, alt = 33, k = 0.03, w = 900 } = {}) {
  const h = 200 + linhas * passo + 200, g = new Uint8ClampedArray(w * h).fill(205);
  let s = 7; const acaso = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let l = 0; l < linhas; l++) {
    const dupla = l % 2; // como no cupom: descrição no meio, números nas pontas
    for (let x = 90; x < w - 90; x += 20) {
      if (dupla ? x > 350 && x < 560 : x > 140 && x < 300) continue;
      if (acaso() < 0.15) continue;
      const y0 = 200 + l * passo, meio = acaso() < 0.5;
      const ponto = (xx, yy) => { const y = Math.round(yy + k * (xx - w / 2)); if (y >= 0 && y < h) g[y * w + xx] = 60; };
      for (let y = 0; y < alt; y++) for (let e = 0; e < 4; e++) { ponto(x + e, y0 + y); if (meio) ponto(x + 9 + e, y0 + y); }
      for (let xx = x; xx < x + 13; xx++) for (let e = 0; e < 4; e++) { ponto(xx, y0 + e); if (!meio) ponto(xx, y0 + alt - 1 - e); }
    }
  }
  return { g, w, h };
}

test('acha as linhas quase encostadas, mesmo com o papel torto', () => {
  for (const k of [0, 0.03, -0.045]) {
    const { g, w, h } = desenhar({ k });
    const sep = separarLinhas(g, w, h);
    assert.ok(sep, `k ${k}`);
    assert.ok(Math.abs(sep.passo - 36) <= 1, `passo ${sep.passo}, k ${k}`);
    assert.ok(Math.abs(sep.linhas.length - 24) <= 1, `${sep.linhas.length} linhas, k ${k}`);
    assert.ok(sep.linhas.every(l => Math.abs(l.k - k) < 0.012));
  }
});

test('monta com branco entre as linhas', () => {
  const { g, w, h } = desenhar();
  const m = montarLinhas(separarLinhas(g, w, h), { suave: 0 });
  assert.equal(m.cinza.length, m.w * m.h);
  for (let i = 1; i < m.linhas.length; i++) {
    const y = Math.round((m.linhas[i - 1][1] + m.linhas[i][0]) / 2);
    assert.ok(m.cinza.slice(y * m.w, (y + 1) * m.w).every(v => v === 255), 'entre as linhas ' + i);
  }
});

test('foto lisa não vira cupom', () => {
  assert.equal(separarLinhas(new Uint8ClampedArray(400 * 600).fill(180), 400, 600), null);
});
