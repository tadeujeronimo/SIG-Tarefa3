"use client";

import { useEffect, useState } from "react";
import {
  MapContainer, TileLayer, GeoJSON, Polygon, Polyline, CircleMarker, Circle,
  useMap, useMapEvents,
} from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { CLASSES } from "../lib/grade.js";

// Sobral (CE), onde estão os dados de exemplo: [latitude, longitude]
const CENTRO_INICIAL = [-3.686, -40.35];
const COR_SEM_CLASSE = "#94a3b8";

function corDaClasse(classe) {
  return CLASSES[classe]?.cor ?? COR_SEM_CLASSE;
}

// Estilo de cada célula da grade, pela classe mediana (tabela de atributos)
function estiloCelula(feature) {
  return {
    color: "#ffffff",
    weight: 0.5,
    opacity: 0.6,
    fillColor: corDaClasse(feature.properties.classe),
    fillOpacity: 0.55,
  };
}

function estiloBotaoCamada(ativo) {
  return {
    padding: "6px 10px",
    borderRadius: 6,
    border: "none",
    fontSize: 12,
    fontWeight: "bold",
    background: ativo ? "#0284c7" : "transparent",
    color: ativo ? "#ffffff" : "#94a3b8",
  };
}

// Leva o mapa até um ponto quando "foco" muda (busca, "ir até lá", GPS)
function VoarPara({ foco }) {
  const map = useMap();
  useEffect(() => {
    if (foco) map.flyTo([foco.lat, foco.lng], foco.zoom ?? map.getZoom(), { duration: 0.8 });
  }, [foco, map]);
  return null;
}

// Cliques no mapa: selecionar célula ou adicionar vértice da área
function CapturarCliques({ onClique }) {
  useMapEvents({
    click: (e) => onClique({ lat: e.latlng.lat, lng: e.latlng.lng }),
  });
  return null;
}

export default function MapaCobertura({
  grade, chaveGrade, celulaSelecionada, trajeto, posicao, areaPontos, foco, onClique,
}) {
  const [tipoCamada, setTipoCamada] = useState("ruas");

  return (
    <div style={{ position: "relative", width: "100%", height: "100%" }}>
      {/* Alternador do mapa de fundo (como na Aula 07) */}
      <div style={{ position: "absolute", top: 10, right: 10, zIndex: 1000, background: "rgba(15, 23, 42, 0.9)", border: "1px solid #334155", borderRadius: 8, padding: 3, display: "flex", gap: 3 }}>
        <button type="button" onClick={() => setTipoCamada("ruas")} style={estiloBotaoCamada(tipoCamada === "ruas")}>Ruas</button>
        <button type="button" onClick={() => setTipoCamada("satelite")} style={estiloBotaoCamada(tipoCamada === "satelite")}>Satélite</button>
      </div>

      <MapContainer center={CENTRO_INICIAL} zoom={12} style={{ height: "100%", width: "100%" }} zoomControl={false}>
        {tipoCamada === "satelite" ? (
          <TileLayer
            url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
            attribution="&copy; ESRI World Imagery"
            maxZoom={19}
          />
        ) : (
          <TileLayer
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution="&copy; OpenStreetMap contributors"
            maxZoom={19}
          />
        )}

        {/* Grade de cobertura (polígonos GeoJSON). O "key" força o redesenho,
            porque o componente GeoJSON não percebe sozinho que os dados mudaram. */}
        {grade.features.length > 0 && (
          <GeoJSON key={chaveGrade} data={grade} style={estiloCelula} />
        )}

        {/* Célula selecionada */}
        {celulaSelecionada && (
          <Polygon
            positions={celulaSelecionada}
            pathOptions={{ color: "#f8fafc", weight: 3, fill: false }}
            interactive={false}
          />
        )}

        {/* Área do usuário */}
        {areaPontos.length > 0 && (
          <>
            {areaPontos.length >= 3 ? (
              <Polygon
                positions={areaPontos.map((p) => [p.lat, p.lng])}
                pathOptions={{ color: "#f4a261", weight: 2.5, dashArray: "6 4", fillOpacity: 0.08 }}
                interactive={false}
              />
            ) : (
              <Polyline positions={areaPontos.map((p) => [p.lat, p.lng])} pathOptions={{ color: "#f4a261", weight: 2.5, dashArray: "6 4" }} interactive={false} />
            )}
            {areaPontos.map((p, i) => (
              <CircleMarker key={i} center={[p.lat, p.lng]} radius={5} pathOptions={{ color: "#f4a261", fillColor: "#0f172a", fillOpacity: 1, weight: 2 }} interactive={false} />
            ))}
          </>
        )}

        {/* Trajeto: cada trecho com a cor da última medição */}
        {trajeto.slice(1).map((p, i) => (
          <Polyline
            key={i}
            positions={[[trajeto[i].lat, trajeto[i].lng], [p.lat, p.lng]]}
            pathOptions={{ color: corDaClasse(p.classe), weight: 6, lineCap: "round" }}
            interactive={false}
          />
        ))}

        {/* Posição atual e círculo de precisão do GPS */}
        {posicao && (
          <>
            <Circle center={[posicao.lat, posicao.lng]} radius={posicao.precisao ?? 0} pathOptions={{ color: "#1a73e8", weight: 1, fillOpacity: 0.12 }} interactive={false} />
            <CircleMarker center={[posicao.lat, posicao.lng]} radius={7} pathOptions={{ color: "#ffffff", weight: 2.5, fillColor: "#1a73e8", fillOpacity: 1 }} interactive={false} />
          </>
        )}

        <VoarPara foco={foco} />
        <CapturarCliques onClique={onClique} />
      </MapContainer>
    </div>
  );
}
