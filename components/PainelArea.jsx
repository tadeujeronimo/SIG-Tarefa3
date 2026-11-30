"use client";

import { useMemo, useRef, useState } from "react";
import styles from "../app/page.module.css";
import { CLASSES, decodificarCelula, centroCelula } from "../lib/grade.js";
import { areaGauss, perimetro, pontoNoPoligono, formatarDistancia } from "../lib/geodesia.js";
import { paraUTM, fusoUTM, epsgSirgas } from "../lib/utm.js";
import { baixarGeoJSON, lerArquivoJSON, comoListaDeFeatures } from "../lib/arquivos.js";

export default function PainelArea({ pontos, setPontos, desenhando, setDesenhando, grade }) {
  const [erro, setErro] = useState("");
  const entradaArquivo = useRef(null);

  const calculo = useMemo(() => {
    if (pontos.length < 3) return null;
    // Toda a área no fuso do primeiro vértice, para não "quebrar" o polígono
    const fuso = fusoUTM(pontos[0].lng);
    const sul = pontos[0].lat < 0;
    const xy = pontos.map((p) => {
      const u = paraUTM(p.lat, p.lng, fuso);
      return [u.e, u.n];
    });
    const areaM2 = areaGauss(xy);
    const anel = pontos.map((p) => [p.lng, p.lat]);

    // Sobreposição: células cuja posição central cai dentro do polígono
    const contagem = [0, 0, 0, 0];
    for (const f of grade.features) {
      const c = centroCelula(decodificarCelula(f.properties.id));
      if (pontoNoPoligono([c.lng, c.lat], anel)) contagem[f.properties.classe] += 1;
    }
    const medidas = contagem.reduce((a, b) => a + b, 0);
    const totalCelulas = Math.max(1, Math.round(areaM2 / 250000));
    return { fuso, sul, areaM2, perimetroM: perimetro(pontos), contagem, medidas, totalCelulas };
  }, [pontos, grade]);

  function exportar() {
    if (!calculo) return;
    const anel = [...pontos, pontos[0]].map((p) => [Number(p.lng.toFixed(6)), Number(p.lat.toFixed(6))]);
    baixarGeoJSON("minha-area.geojson", {
      type: "FeatureCollection",
      features: [{
        type: "Feature",
        geometry: { type: "Polygon", coordinates: [anel] },
        properties: {
          area_ha: Number((calculo.areaM2 / 10000).toFixed(2)),
          perimetro_m: Math.round(calculo.perimetroM),
          fuso_utm: `${calculo.fuso}${calculo.sul ? "S" : "N"}`,
          celulas_por_classe: Object.fromEntries(CLASSES.map((c) => [c.nome, calculo.contagem[c.id]])),
        },
      }],
    });
  }

  async function importar(evento) {
    setErro("");
    const arquivo = evento.target.files?.[0];
    evento.target.value = "";
    if (!arquivo) return;
    try {
      const features = comoListaDeFeatures(await lerArquivoJSON(arquivo));
      const poligono = features.find((f) => f.geometry?.type === "Polygon");
      if (!poligono) throw new Error("O arquivo não tem nenhum polígono (Polygon).");
      const anel = poligono.geometry.coordinates[0];
      const vertices = anel.slice(0, anel.length - 1).map(([lng, lat]) => ({ lat, lng }));
      setPontos(vertices);
      setDesenhando(false);
    } catch (e) {
      setErro(e.message);
    }
  }

  return (
    <div>
      <h2 className={styles.tituloPainel}>Minha área</h2>
      <p className={styles.subtitulo}>
        {desenhando ? "Toque no mapa para marcar os vértices da propriedade." : "Desenhe ou importe o polígono da sua propriedade (GeoJSON)."}
      </p>

      <div className={styles.linhaBotoes}>
        <button type="button" className={desenhando ? styles.botaoPrincipal : styles.botaoSecundario} onClick={() => setDesenhando(!desenhando)}>
          {desenhando ? "Concluir desenho" : "Desenhar"}
        </button>
        <button type="button" className={styles.botaoSecundario} onClick={() => setPontos(pontos.slice(0, -1))} disabled={!pontos.length}>Desfazer</button>
        <button type="button" className={styles.botaoSecundario} onClick={() => setPontos([])} disabled={!pontos.length}>Limpar</button>
      </div>

      {calculo && (
        <div className={styles.cartao}>
          <dl className={styles.atributos}>
            <dt>Área (Gauss em UTM {calculo.fuso}{calculo.sul ? "S" : "N"}, EPSG:{epsgSirgas(calculo.fuso, calculo.sul)})</dt>
            <dd>{(calculo.areaM2 / 10000).toFixed(1).replace(".", ",")} ha</dd>
            <dt>Perímetro (Haversine)</dt><dd>{formatarDistancia(calculo.perimetroM)}</dd>
          </dl>

          {calculo.medidas > 0 ? (
            <>
              <div className={styles.faixa}>
                {CLASSES.map((c) => calculo.contagem[c.id] > 0 && (
                  <span key={c.id} style={{ background: c.cor, flex: calculo.contagem[c.id] }} />
                ))}
              </div>
              <dl className={styles.atributos}>
                {CLASSES.map((c) => (
                  <div key={c.id} style={{ display: "contents" }}>
                    <dt><span className={styles.bolinha} style={{ background: c.cor }} />{c.nome}</dt>
                    <dd>{Math.round((100 * calculo.contagem[c.id]) / calculo.medidas)}% · {calculo.contagem[c.id]} células</dd>
                  </div>
                ))}
              </dl>
              <p className={styles.nota}>{calculo.medidas} de cerca de {calculo.totalCelulas} células da área já têm medições.</p>
            </>
          ) : (
            <p className={styles.nota}>Nenhuma célula medida dentro da área ainda.</p>
          )}
        </div>
      )}

      <div className={styles.linhaBotoes}>
        <button type="button" className={styles.botaoSecundario} onClick={exportar} disabled={!calculo}>Exportar GeoJSON</button>
        <button type="button" className={styles.botaoSecundario} onClick={() => entradaArquivo.current?.click()}>Importar GeoJSON</button>
        <input ref={entradaArquivo} type="file" accept=".geojson,.json,application/geo+json" hidden onChange={importar} />
      </div>
      {erro && <p className={styles.alerta}>{erro}</p>}
    </div>
  );
}
