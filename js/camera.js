// Foto (etiqueta e nota), leitura de texto (OCR) e QR Code, tudo no próprio celular.
// O OCR é o Tesseract (roda no navegador, sem mandar a foto para lugar nenhum). Na primeira
// vez ele baixa o leitor de português (alguns MB); depois fica guardado no celular.

const TESSERACT = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';

/** Abre a câmera (ou a galeria) e devolve o arquivo da foto, ou null se cancelar. */
export function tirarFoto({ galeria = false } = {}) {
  return new Promise((res) => {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'image/*';
    if (!galeria) inp.setAttribute('capture', 'environment');
    inp.style.display = 'none';
    let feito = false;
    inp.onchange = () => { feito = true; res(inp.files?.[0] || null); inp.remove(); };
    // Se a pessoa cancelar, alguns celulares não avisam: ao voltar para a página, resolve null.
    window.addEventListener('focus', () => setTimeout(() => { if (!feito) { res(null); inp.remove(); } }, 1500), { once: true });
    document.body.appendChild(inp);
    inp.click();
  });
}

/** Carrega a foto num canvas reduzido, em tons de cinza e com mais contraste (o OCR acerta mais). */
export async function prepararImagem(arquivo, maxLado = 1600, { contraste = 1.35 } = {}) {
  const url = URL.createObjectURL(arquivo);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Não consegui abrir a foto.')); i.src = url; });
    const esc = Math.min(1, maxLado / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.round(img.naturalWidth * esc), h = Math.round(img.naturalHeight * esc);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, w, h);
    const colorida = ctx.getImageData(0, 0, w, h);
    const d = ctx.getImageData(0, 0, w, h);
    const px = d.data;
    for (let i = 0; i < px.length; i += 4) {
      const y = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
      const v = Math.max(0, Math.min(255, (y - 128) * contraste + 128));
      px[i] = px[i + 1] = px[i + 2] = v;
    }
    ctx.putImageData(d, 0, 0);
    c._colorida = colorida;
    return c;
  } finally { URL.revokeObjectURL(url); }
}

/** Miniatura em JPEG (data URL) para mostrar a foto na tela. */
export function miniatura(canvas, lado = 480) {
  const esc = Math.min(1, lado / Math.max(canvas.width, canvas.height));
  const c = document.createElement('canvas'); c.width = Math.round(canvas.width * esc); c.height = Math.round(canvas.height * esc);
  const ctx = c.getContext('2d');
  if (canvas._colorida) {
    const t = document.createElement('canvas'); t.width = canvas.width; t.height = canvas.height;
    t.getContext('2d').putImageData(canvas._colorida, 0, 0);
    ctx.drawImage(t, 0, 0, c.width, c.height);
  } else ctx.drawImage(canvas, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.7);
}

function carregarScript(src) {
  return new Promise((res, rej) => {
    if (document.querySelector(`script[src="${src}"]`)) return res();
    const s = document.createElement('script'); s.src = src; s.onload = res;
    s.onerror = () => rej(new Error('Não consegui carregar o leitor de texto. Na primeira vez é preciso internet.'));
    document.head.appendChild(s);
  });
}

let worker = null;
async function leitor(progresso) {
  if (worker) return worker;
  await carregarScript(TESSERACT);
  worker = await window.Tesseract.createWorker('por', 1, {
    logger: (m) => { if (progresso && m.status === 'loading language traineddata') progresso('Baixando o leitor de texto (só na primeira vez)…', m.progress); },
  });
  return worker;
}

/**
 * Lê o texto da imagem. [modo]: 'etiqueta' (texto espalhado, números grandes) ou 'nota'
 * (cupom: linhas em coluna). Devolve { texto, palavras: [{ texto, altura, x, y, confianca }] }.
 */
export async function lerTexto(canvas, { modo = 'etiqueta', progresso } = {}) {
  const w = await leitor(progresso);
  progresso?.('Lendo a foto…', null);
  await w.setParameters({ tessedit_pageseg_mode: modo === 'nota' ? '6' : '11', preserve_interword_spaces: '1' });
  const { data } = await w.recognize(canvas, {}, { text: true, blocks: true });
  let palavras = data.words;
  if (!palavras?.length && data.blocks) {
    palavras = [];
    for (const b of data.blocks) for (const p of b.paragraphs || []) for (const l of p.lines || []) for (const x of l.words || []) palavras.push(x);
  }
  return {
    texto: data.text || '',
    palavras: (palavras || []).filter(x => x.confidence > 30).map(x => ({
      texto: x.text, altura: x.bbox.y1 - x.bbox.y0, x: x.bbox.x0, y: x.bbox.y0, confianca: x.confidence,
    })),
  };
}

/** Procura um QR Code na foto (o da NFC-e). Devolve o texto dele ou null. */
export async function lerQr(canvas) {
  if (!window.jsQR) await carregarScript('lib/jsQR.js');
  const ctx = canvas.getContext('2d');
  const tentar = (img) => window.jsQR(img.data, img.width, img.height, { inversionAttempts: 'attemptBoth' });
  const r = tentar(canvas._colorida || ctx.getImageData(0, 0, canvas.width, canvas.height));
  return r?.data || null;
}
