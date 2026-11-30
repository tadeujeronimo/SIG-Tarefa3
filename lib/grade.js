// Grade regular de cobertura: um "raster" de 500 m em UTM.
// Cada célula guarda a classe mediana das medições que caem nela.
// A grade é entregue ao Leaflet como polígonos GeoJSON para que cada
// célula tenha sua própria tabela de atributos.

import { paraUTM, deUTM } from "./utm.js";
import { haversine, calcularAzimute, pontoCardeal } from "./geodesia.js";

export const TAMANHO_CELULA = 500; // metros

export const CLASSES = [
  { id: 0, nome: "Sem sinal", cor: "#b2182b", dica: "Nada funciona aqui." },
  { id: 1, nome: "Só mensagem", cor: "#ef8a62", dica: "Mensagem de texto passa; páginas e fotos demoram." },
  { id: 2, nome: "Navega", cor: "#67a9cf", dica: "WhatsApp, e-mail e mapas funcionam; vídeo trava." },
  { id: 3, nome: "Vídeo/chamada", cor: "#2166ac", dica: "Dá para chamada de vídeo e streaming." },
];

/**
 * Identificador da célula que contém o ponto. Não há teste geométrico:
 * em UTM, a célula sai de uma simples divisão inteira por 500.
 */
export function celulaDoPonto(lat, lng) {
  const { e, n, fuso, sul } = paraUTM(lat, lng);
  const i = Math.floor(e / TAMANHO_CELULA);
  const j = Math.floor(n / TAMANHO_CELULA);
  return { id: `${fuso}${sul ? "S" : "N"}-E${i}-N${j}`, fuso, sul, i, j };
}

/** Decodifica o id de volta para fuso, hemisfério e índices. */
export function decodificarCelula(id) {
  const m = /^(\d+)([NS])-E(-?\d+)-N(-?\d+)$/.exec(id);
  if (!m) return null;
  return { fuso: Number(m[1]), sul: m[2] === "S", i: Number(m[3]), j: Number(m[4]) };
}

/** Anel do polígono da célula em [lng, lat] (ordem do GeoJSON). */
export function poligonoCelula({ fuso, sul, i, j }) {
  const s = TAMANHO_CELULA;
  const cantos = [
    [i * s, j * s],
    [(i + 1) * s, j * s],
    [(i + 1) * s, (j + 1) * s],
    [i * s, (j + 1) * s],
    [i * s, j * s],
  ];
  return cantos.map(([e, n]) => {
    const p = deUTM(e, n, fuso, sul);
    return [Number(p.lng.toFixed(6)), Number(p.lat.toFixed(6))];
  });
}

/** Centro da célula em graus. */
export function centroCelula({ fuso, sul, i, j }) {
  const s = TAMANHO_CELULA;
  return deUTM((i + 0.5) * s, (j + 0.5) * s, fuso, sul);
}

/** Mediana de uma escala ordinal (pega o valor do meio; empate fica com o menor). */
function medianaOrdinal(valores) {
  const ord = [...valores].sort((x, y) => x - y);
  return ord[Math.floor((ord.length - 1) / 2)];
}

/**
 * Filtra as medições pelos filtros da tela.
 * filtros = { operadora: "Todas" | "Vivo" ..., tecnologia: "Todas" | "4G" ..., dias: número | null }
 */
export function filtrarMedicoes(medicoes, filtros = {}) {
  const limite = filtros.dias ? Date.now() - filtros.dias * 86400000 : null;
  return medicoes.filter((m) => {
    const p = m.properties;
    if (filtros.operadora && filtros.operadora !== "Todas" && p.operadora !== filtros.operadora) return false;
    if (filtros.tecnologia && filtros.tecnologia !== "Todas" && p.tecnologia !== filtros.tecnologia) return false;
    if (limite && new Date(p.data).getTime() < limite) return false;
    return true;
  });
}

/**
 * Agregação zonal: agrupa as medições (Features de ponto) por célula.
 * Retorna um FeatureCollection de polígonos com os atributos de cada célula.
 */
export function agregarGrade(medicoes) {
  const grupos = new Map();
  for (const m of medicoes) {
    const [lng, lat] = m.geometry.coordinates;
    const id = m.properties.celula || celulaDoPonto(lat, lng).id;
    if (!grupos.has(id)) grupos.set(id, []);
    grupos.get(id).push(m.properties);
  }

  const features = [];
  for (const [id, lista] of grupos) {
    const cel = decodificarCelula(id);
    if (!cel) continue;

    const porOperadora = {};
    for (const p of lista) {
      const op = p.operadora || "?";
      (porOperadora[op] ??= []).push(p);
    }
    const operadoras = Object.entries(porOperadora)
      .map(([nome, ms]) => ({
        nome,
        classe: medianaOrdinal(ms.map((x) => x.classe)),
        n: ms.length,
        ultima: ms.reduce((max, x) => (x.data > max ? x.data : max), ""),
      }))
      .sort((x, y) => y.classe - x.classe || y.n - x.n);

    features.push({
      type: "Feature",
      geometry: { type: "Polygon", coordinates: [poligonoCelula(cel)] },
      properties: {
        id,
        classe: medianaOrdinal(lista.map((x) => x.classe)),
        n: lista.length,
        ultima: lista.reduce((max, x) => (x.data > max ? x.data : max), ""),
        operadoras,
      },
    });
  }
  return { type: "FeatureCollection", features };
}

/**
 * Confiança da célula a partir do número de medições.
 */
export function confianca(n) {
  if (n >= 20) return "alta";
  if (n >= 5) return "média";
  return "baixa";
}

/**
 * Vizinho mais próximo com sinal melhor que o da célula de origem.
 * Procura num raio de `raioCelulas` (padrão 3 = 1,5 km) e devolve
 * distância (Haversine), azimute e ponto cardeal a partir do ponto.
 */
export function melhorVizinho(grade, idOrigem, lat, lng, raioCelulas = 3) {
  const origem = decodificarCelula(idOrigem);
  if (!origem) return null;
  const indice = new Map(grade.features.map((f) => [f.properties.id, f.properties]));
  const classeOrigem = indice.get(idOrigem)?.classe ?? -1;

  let melhor = null;
  for (let di = -raioCelulas; di <= raioCelulas; di++) {
    for (let dj = -raioCelulas; dj <= raioCelulas; dj++) {
      if (di === 0 && dj === 0) continue;
      const cel = { ...origem, i: origem.i + di, j: origem.j + dj };
      const id = `${cel.fuso}${cel.sul ? "S" : "N"}-E${cel.i}-N${cel.j}`;
      const props = indice.get(id);
      if (!props || props.classe <= classeOrigem) continue;
      const c = centroCelula(cel);
      const d = haversine(lat, lng, c.lat, c.lng);
      const candidato = { id, classe: props.classe, distancia: d, lat: c.lat, lng: c.lng };
      if (!melhor || candidato.classe > melhor.classe || (candidato.classe === melhor.classe && d < melhor.distancia)) {
        melhor = candidato;
      }
    }
  }
  if (melhor) {
    melhor.azimute = calcularAzimute(lat, lng, melhor.lat, melhor.lng);
    melhor.cardeal = pontoCardeal(melhor.azimute);
  }
  return melhor;
}
