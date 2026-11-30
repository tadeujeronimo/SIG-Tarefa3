// Funções geodésicas do PegaSinal.
// haversine, calcularAzimute, formatarDistancia e pontoCardeal vêm do
// lib/geodesia.js usado nas aulas (Aula 05 e Aula 06) do SIG-Web.

// Constantes Geodésicas Universais
const RAIO_MEDIO_TERRA_METROS = 6371000;
const GRAUS_PARA_RADIANOS = Math.PI / 180;
const RADIANOS_PARA_GRAUS = 180 / Math.PI;

/**
 * Calcula a distância ortodrômica entre dois pontos geográficos em metros (WGS 84).
 * Fórmula de Haversine pura e estável com Math.atan2.
 */
export function haversine(lat1, lng1, lat2, lng2) {
  const phi1 = lat1 * GRAUS_PARA_RADIANOS;
  const phi2 = lat2 * GRAUS_PARA_RADIANOS;
  const deltaPhi = (lat2 - lat1) * GRAUS_PARA_RADIANOS;
  const deltaLambda = (lng2 - lng1) * GRAUS_PARA_RADIANOS;

  const a =
    Math.sin(deltaPhi / 2) ** 2 +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) ** 2;

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return RAIO_MEDIO_TERRA_METROS * c;
}

/**
 * Calcula o azimute inicial (rumo de navegação) em graus decimais (0° a 360°).
 */
export function calcularAzimute(lat1, lng1, lat2, lng2) {
  const phi1 = lat1 * GRAUS_PARA_RADIANOS;
  const phi2 = lat2 * GRAUS_PARA_RADIANOS;
  const deltaLambda = (lng2 - lng1) * GRAUS_PARA_RADIANOS;

  const y = Math.sin(deltaLambda) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(deltaLambda);

  const theta = Math.atan2(y, x);
  const graus = (theta * RADIANOS_PARA_GRAUS + 360) % 360;

  return Math.round(graus * 10) / 10;
}

/**
 * Formata um valor numérico em metros para exibição limpa em UI (m ou km).
 */
export function formatarDistancia(metros) {
  if (!Number.isFinite(metros)) return "—";
  if (metros < 1000) {
    return `${Math.round(metros)} m`;
  }
  return `${(metros / 1000).toFixed(2).replace(".", ",")} km`;
}

/**
 * Retorna o ponto cardeal aproximado dado um azimute em graus (ex: N, NE).
 */
export function pontoCardeal(azimuteGraus) {
  const direcoes = ["N", "NE", "L", "SE", "S", "SO", "O", "NO", "N"];
  const indice = Math.round((azimuteGraus % 360) / 45);
  return direcoes[indice];
}

/**
 * Perímetro de um anel de pontos [{lat, lng}], fechando no primeiro ponto.
 * Soma das distâncias de Haversine entre vértices consecutivos.
 */
export function perimetro(pontos) {
  if (pontos.length < 2) return 0;
  let total = 0;
  for (let i = 0; i < pontos.length; i++) {
    const a = pontos[i];
    const b = pontos[(i + 1) % pontos.length];
    total += haversine(a.lat, a.lng, b.lat, b.lng);
  }
  return total;
}

/**
 * Área de um polígono com vértices em coordenadas planas (metros, ex.: UTM).
 * Fórmula de Gauss (shoelace). Retorna m².
 */
export function areaGauss(xy) {
  if (xy.length < 3) return 0;
  let soma = 0;
  for (let i = 0; i < xy.length; i++) {
    const [x1, y1] = xy[i];
    const [x2, y2] = xy[(i + 1) % xy.length];
    soma += x1 * y2 - x2 * y1;
  }
  return Math.abs(soma) / 2;
}

/**
 * Ponto em polígono por ray casting. ponto = [x, y]; anel = [[x, y], ...].
 */
export function pontoNoPoligono([x, y], anel) {
  let dentro = false;
  for (let i = 0, j = anel.length - 1; i < anel.length; j = i++) {
    const [xi, yi] = anel[i];
    const [xj, yj] = anel[j];
    const cruza = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (cruza) dentro = !dentro;
  }
  return dentro;
}
