// Onde fica cada mercado: descobre em qual mercado cadastrado a pessoa está.
// Módulo puro, testado em tests/lugar.test.js. Quem lê o GPS é o localizacao.js.

export const RAIO = 150;              // metros: cobre o prédio e o estacionamento de um mercado grande
export const PRECISAO_GUARDAR = 150;  // pior que isso não serve para guardar o lugar
const PRECISAO_ACHAR = 300;           // pior que isso (localização "aproximada") não serve para reconhecer
const FOLGA_MAX = 100;
const EMPATE = 40;                    // dois mercados quase à mesma distância: não dá para saber

/** Distância em metros entre dois pontos { lat, lng }. */
export function distancia(a, b) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Mercado em que a pessoa está, ou null. [pos]: { lat, lng, precisao }. [lugares]: { id: { lat, lng } }.
 * Com dois mercados vizinhos no mesmo lugar, fica o [preferido] (o que já estava escolhido) ou nenhum.
 */
export function mercadoAqui(pos, lugares, preferido = null) {
  if (!pos || !(pos.precisao <= PRECISAO_ACHAR)) return null;
  const limite = RAIO + Math.min(pos.precisao, FOLGA_MAX);
  const perto = Object.entries(lugares || {})
    .map(([id, l]) => ({ id, d: distancia(pos, l) }))
    .filter(x => x.d <= limite)
    .sort((a, b) => a.d - b.d);
  if (!perto.length) return null;
  const empatados = perto.filter(x => x.d - perto[0].d < EMPATE);
  if (empatados.length === 1) return perto[0].id;
  return empatados.some(x => x.id === preferido) ? preferido : null;
}

/** Guarda só o necessário: 4 casas (cerca de 10 m). */
export const lugarDe = (pos) => ({ lat: Math.round(pos.lat * 1e4) / 1e4, lng: Math.round(pos.lng * 1e4) / 1e4 });
