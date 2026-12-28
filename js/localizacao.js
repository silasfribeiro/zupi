// Localização do aparelho, para reconhecer o mercado. Só no navegador; as contas ficam em lugar.js.
import * as D from './dados.js';
import { mercadoAqui, PRECISAO_GUARDAR } from './lugar.js';

export const localizacaoDisponivel = () => !!navigator.geolocation;
export const localizacaoLigada = () => localizacaoDisponivel() && D.ajuste('localizacao') === true;
export const localizacaoRecusada = () => D.ajuste('localizacao') === false;
export const definirLocalizacao = (v) => D.definirAjuste('localizacao', v);

const IDADE_MAX = 60e3; // posição mais velha que isso pode ser de antes de chegar no mercado
const esperar = (ms) => new Promise(r => setTimeout(r, ms));
const ler = (timeout) => new Promise((res, rej) => navigator.geolocation.getCurrentPosition(res, rej, { enableHighAccuracy: true, timeout, maximumAge: IDADE_MAX / 2 }));

/**
 * Posição de agora: { lat, lng, precisao }. O Android às vezes entrega primeiro a última posição
 * conhecida, ou falha uma vez logo depois da permissão: tenta de novo até vir uma posição recente.
 */
export async function ondeEstou({ timeout = 12000 } = {}) {
  if (!localizacaoDisponivel()) throw new Error('Este aparelho não informa a localização.');
  let erro = null;
  for (let i = 0; i < 4; i++) {
    if (i) await esperar(1500);
    try {
      const p = await ler(timeout);
      if (Date.now() - p.timestamp <= IDADE_MAX) return { lat: p.coords.latitude, lng: p.coords.longitude, precisao: p.coords.accuracy };
    } catch (e) {
      erro = e;
      if (e.code === 1) { const r = new Error('Permita a localização para o Zupi. Se o celular não perguntou, instale a versão nova do app.'); r.permissao = true; throw r; }
      if (e.code === 3) break;
    }
  }
  throw new Error(erro?.code === 3 ? 'A localização demorou demais. Tente de novo.' : 'Não consegui achar a localização. Confira se ela está ligada no celular.');
}

/** Guarda onde fica o mercado (a pessoa disse que está nele) e liga o reconhecimento. */
export async function guardarMercadoAqui(id) {
  const pos = await ondeEstou();
  if (!(pos.precisao <= PRECISAO_GUARDAR)) throw new Error('A localização está imprecisa. Ative a localização exata do Zupi e tente de novo.');
  definirLocalizacao(true);
  D.guardarLugar(id, pos);
}

/** Id do mercado cadastrado em que a pessoa está, ou null. Nunca pede permissão nem mostra erro. */
export async function descobrirMercado(preferido = null) {
  if (!localizacaoLigada() || !Object.keys(D.lugares()).length) return null;
  try {
    const st = await navigator.permissions?.query({ name: 'geolocation' }).then(x => x.state, () => null);
    if (st === 'denied') return null;
    return mercadoAqui(await ondeEstou(), D.lugares(), preferido);
  } catch (_) { return null; }
}
