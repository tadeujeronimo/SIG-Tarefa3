// Gera public/medicoes-exemplo.geojson: medições FICTÍCIAS ao redor de
// Sobral (CE), só para o mapa não começar vazio na demonstração.
// Uso: node scripts/gerar-exemplo.mjs
import { writeFileSync } from "node:fs";
import { celulaDoPonto } from "../lib/grade.js";
import { haversine } from "../lib/geodesia.js";

// "Antenas" imaginárias que geram o padrão de cobertura
const ANTENAS = [
  { lat: -3.686, lng: -40.350, alcance: 12000, ops: ["Vivo", "Claro", "TIM"] },
  { lat: -3.620, lng: -40.270, alcance: 9000, ops: ["Vivo"] },
  { lat: -3.770, lng: -40.440, alcance: 8000, ops: ["Claro", "TIM"] },
];

let semente = 42;
function aleatorio() {
  semente = (semente * 1103515245 + 12345) % 2 ** 31;
  return semente / 2 ** 31;
}

function classeEm(lat, lng, operadora) {
  let melhor = 0;
  for (const a of ANTENAS) {
    if (!a.ops.includes(operadora)) continue;
    const d = haversine(lat, lng, a.lat, a.lng);
    melhor = Math.max(melhor, 1 - d / a.alcance);
  }
  // uma "serra" a noroeste (lembrando a Serra da Meruoca) derruba o sinal
  const serra = Math.abs(lat + 3.62 + 0.8 * (lng + 40.40));
  if (serra < 0.012 && lng < -40.36) melhor -= 0.4;
  const v = melhor + (aleatorio() - 0.5) * 0.3;
  if (v < 0.1) return 0;
  if (v < 0.35) return 1;
  if (v < 0.6) return 2;
  return 3;
}

// Trajetos simulados: estradas que saem do centro em várias direções
const features = [];
const operadoras = ["Vivo", "Vivo", "Claro", "TIM"];
for (let r = 0; r < 14; r++) {
  const rumo = (r / 14) * 2 * Math.PI + aleatorio() * 0.3;
  const operadora = operadoras[r % operadoras.length];
  let lat = -3.686, lng = -40.350;
  for (let k = 0; k < 45; k++) {
    lat += Math.cos(rumo) * 0.0028 + (aleatorio() - 0.5) * 0.0015;
    lng += Math.sin(rumo) * 0.0030 + (aleatorio() - 0.5) * 0.0015;
    const dias = Math.floor(aleatorio() * 80);
    features.push({
      type: "Feature",
      geometry: { type: "Point", coordinates: [Number(lng.toFixed(6)), Number(lat.toFixed(6))] },
      properties: {
        id: `exemplo-${r}-${k}`,
        data: new Date(Date.UTC(2026, 10, 28) - dias * 86400000).toISOString(),
        classe: classeEm(lat, lng, operadora),
        rttMs: null,
        downMbps: null,
        effectiveType: null,
        operadora,
        tecnologia: aleatorio() < 0.8 ? "4G" : "3G",
        precisao: 5 + Math.floor(aleatorio() * 20),
        origem: "exemplo",
        celula: celulaDoPonto(lat, lng).id,
      },
    });
  }
}

// Medições pontuais espalhadas (sítios, fazendas)
for (let k = 0; k < 160; k++) {
  const lat = -3.686 + (aleatorio() - 0.5) * 0.22;
  const lng = -40.350 + (aleatorio() - 0.5) * 0.24;
  const operadora = operadoras[k % operadoras.length];
  features.push({
    type: "Feature",
    geometry: { type: "Point", coordinates: [Number(lng.toFixed(6)), Number(lat.toFixed(6))] },
    properties: {
      id: `exemplo-p-${k}`,
      data: new Date(Date.UTC(2026, 10, 28) - Math.floor(aleatorio() * 80) * 86400000).toISOString(),
      classe: classeEm(lat, lng, operadora),
      rttMs: null, downMbps: null, effectiveType: null,
      operadora, tecnologia: "4G",
      precisao: 5 + Math.floor(aleatorio() * 20),
      origem: "exemplo",
      celula: celulaDoPonto(lat, lng).id,
    },
  });
}

writeFileSync(
  new URL("../public/medicoes-exemplo.geojson", import.meta.url),
  JSON.stringify({ type: "FeatureCollection", features })
);
console.log(`${features.length} medições de exemplo geradas.`);
