// Conversão entre coordenadas geográficas (graus, EPSG:4326 / SIRGAS 2000)
// e UTM (metros). Fórmulas de Krüger na forma de Snyder (USGS, 1987).
// Elipsoide GRS80, o mesmo do SIRGAS 2000; a diferença para o WGS 84 é
// de frações de milímetro, irrelevante aqui.
//
// Por que UTM? O Web Mercator (EPSG:3857) do Leaflet serve para DESENHAR,
// mas distorce escala (1/cos φ). Para MEDIR área e montar uma grade com
// células de exatamente 500 x 500 m, usamos a projeção UTM do fuso local.

const a = 6378137.0;
const f = 1 / 298.257222101;
const k0 = 0.9996;
const e2 = f * (2 - f);
const ep2 = e2 / (1 - e2);
const RAD = Math.PI / 180;

/** Fuso UTM a partir da longitude: floor((λ + 180) / 6) + 1 */
export function fusoUTM(lng) {
  return Math.floor((lng + 180) / 6) + 1;
}

/** Código EPSG do fuso no SIRGAS 2000 (Brasil): 31978 = 18S ... 31985 = 25S */
export function epsgSirgas(fuso, sul = true) {
  return sul ? 31960 + fuso : 31954 + fuso;
}

function meridianoCentral(fuso) {
  return ((fuso - 1) * 6 - 180 + 3) * RAD;
}

function arcoMeridiano(phi) {
  const e4 = e2 * e2;
  const e6 = e4 * e2;
  return a * (
    (1 - e2 / 4 - (3 * e4) / 64 - (5 * e6) / 256) * phi -
    ((3 * e2) / 8 + (3 * e4) / 32 + (45 * e6) / 1024) * Math.sin(2 * phi) +
    ((15 * e4) / 256 + (45 * e6) / 1024) * Math.sin(4 * phi) -
    ((35 * e6) / 3072) * Math.sin(6 * phi)
  );
}

/**
 * Graus -> UTM. Pode-se forçar o fuso (útil para manter uma área inteira
 * no mesmo fuso). Retorna { e, n, fuso, sul }.
 */
export function paraUTM(lat, lng, fusoForcado) {
  const fuso = fusoForcado ?? fusoUTM(lng);
  const phi = lat * RAD;
  const lam = lng * RAD;
  const lam0 = meridianoCentral(fuso);

  const sinP = Math.sin(phi);
  const cosP = Math.cos(phi);
  const tanP = Math.tan(phi);

  const N = a / Math.sqrt(1 - e2 * sinP * sinP);
  const T = tanP * tanP;
  const C = ep2 * cosP * cosP;
  const A = cosP * (lam - lam0);
  const M = arcoMeridiano(phi);

  const e = k0 * N * (
    A + ((1 - T + C) * A ** 3) / 6 +
    ((5 - 18 * T + T * T + 72 * C - 58 * ep2) * A ** 5) / 120
  ) + 500000;

  let n = k0 * (
    M + N * tanP * (
      (A * A) / 2 +
      ((5 - T + 9 * C + 4 * C * C) * A ** 4) / 24 +
      ((61 - 58 * T + T * T + 600 * C - 330 * ep2) * A ** 6) / 720
    )
  );

  const sul = lat < 0;
  if (sul) n += 10000000;
  return { e, n, fuso, sul };
}

/** UTM -> graus. Retorna { lat, lng }. */
export function deUTM(e, n, fuso, sul = true) {
  const x = e - 500000;
  const y = sul ? n - 10000000 : n;
  const lam0 = meridianoCentral(fuso);

  const M = y / k0;
  const mu = M / (a * (1 - e2 / 4 - (3 * e2 * e2) / 64 - (5 * e2 ** 3) / 256));
  const e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2));

  const phi1 = mu +
    ((3 * e1) / 2 - (27 * e1 ** 3) / 32) * Math.sin(2 * mu) +
    ((21 * e1 * e1) / 16 - (55 * e1 ** 4) / 32) * Math.sin(4 * mu) +
    ((151 * e1 ** 3) / 96) * Math.sin(6 * mu) +
    ((1097 * e1 ** 4) / 512) * Math.sin(8 * mu);

  const sin1 = Math.sin(phi1);
  const cos1 = Math.cos(phi1);
  const tan1 = Math.tan(phi1);
  const N1 = a / Math.sqrt(1 - e2 * sin1 * sin1);
  const T1 = tan1 * tan1;
  const C1 = ep2 * cos1 * cos1;
  const R1 = (a * (1 - e2)) / (1 - e2 * sin1 * sin1) ** 1.5;
  const D = x / (N1 * k0);

  const phi = phi1 - ((N1 * tan1) / R1) * (
    (D * D) / 2 -
    ((5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * ep2) * D ** 4) / 24 +
    ((61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * ep2 - 3 * C1 * C1) * D ** 6) / 720
  );

  const lam = lam0 + (
    D - ((1 + 2 * T1 + C1) * D ** 3) / 6 +
    ((5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * ep2 + 24 * T1 * T1) * D ** 5) / 120
  ) / cos1;

  return { lat: phi / RAD, lng: lam / RAD };
}
