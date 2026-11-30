"use client";

import { useRef, useState } from "react";
import styles from "../app/page.module.css";
import { CLASSES, celulaDoPonto } from "../lib/grade.js";
import { baixarGeoJSON, lerArquivoJSON, comoListaDeFeatures } from "../lib/arquivos.js";

export default function PainelDados({ minhas, totalExemplo, usarExemplo, setUsarExemplo, online, onImportar, onApagar }) {
  const [mensagem, setMensagem] = useState("");
  const entradaArquivo = useRef(null);
  const recentes = [...minhas].sort((a, b) => (a.properties.data < b.properties.data ? 1 : -1)).slice(0, 8);
  const semSinal = minhas.filter((m) => m.properties.classe === 0).length;

  function exportar() {
    baixarGeoJSON("minhas-medicoes.geojson", { type: "FeatureCollection", features: minhas });
  }

  async function importar(evento) {
    setMensagem("");
    const arquivo = evento.target.files?.[0];
    evento.target.value = "";
    if (!arquivo) return;
    try {
      const features = comoListaDeFeatures(await lerArquivoJSON(arquivo))
        .filter((f) => f.geometry?.type === "Point" && Number.isInteger(f.properties?.classe) && f.properties.classe >= 0 && f.properties.classe <= 3)
        .map((f) => {
          const [lng, lat] = f.geometry.coordinates;
          return {
            type: "Feature",
            geometry: { type: "Point", coordinates: [lng, lat] },
            properties: {
              ...f.properties,
              id: f.properties.id ?? crypto.randomUUID(),
              data: f.properties.data ?? new Date().toISOString(),
              celula: celulaDoPonto(lat, lng).id,
            },
          };
        });
      if (!features.length) throw new Error("Nenhuma medição válida (ponto com 'classe' de 0 a 3) no arquivo.");
      await onImportar(features);
      setMensagem(`${features.length} medições importadas.`);
    } catch (e) {
      setMensagem(e.message);
    }
  }

  function apagar() {
    if (window.confirm(`Apagar as ${minhas.length} medições guardadas neste aparelho? Isso não pode ser desfeito. Exporte antes, se quiser guardar.`)) {
      onApagar();
    }
  }

  return (
    <div>
      <h2 className={styles.tituloPainel}>Meus dados</h2>
      <p className={styles.subtitulo}>{online ? "Status: com internet" : "Status: sem internet (as medições continuam salvas no aparelho)"}</p>

      <dl className={styles.atributos}>
        <dt>Minhas medições (IndexedDB)</dt><dd>{minhas.length}</dd>
        <dt>Pontos sem sinal</dt><dd>{semSinal}</dd>
      </dl>

      <label className={styles.interruptor}>
        <input type="checkbox" checked={usarExemplo} onChange={(e) => setUsarExemplo(e.target.checked)} />
        Mostrar {totalExemplo} medições de exemplo (fictícias, Sobral/CE)
      </label>

      {recentes.length > 0 && (
        <ul className={styles.lista}>
          {recentes.map((m) => (
            <li key={m.properties.id}>
              <span className={styles.bolinha} style={{ background: CLASSES[m.properties.classe].cor }} />
              <div>
                <b>{CLASSES[m.properties.classe].nome}</b> · {new Date(m.properties.data).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
                <br />
                <small>{m.geometry.coordinates[1].toFixed(4)}, {m.geometry.coordinates[0].toFixed(4)} · {m.properties.operadora} {m.properties.tecnologia} · {m.properties.origem}</small>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className={styles.linhaBotoes}>
        <button type="button" className={styles.botaoSecundario} onClick={exportar} disabled={!minhas.length}>Exportar GeoJSON</button>
        <button type="button" className={styles.botaoSecundario} onClick={() => entradaArquivo.current?.click()}>Importar GeoJSON</button>
        <button type="button" className={styles.botaoPerigoPequeno} onClick={apagar} disabled={!minhas.length}>Apagar</button>
        <input ref={entradaArquivo} type="file" accept=".geojson,.json,application/geo+json" hidden onChange={importar} />
      </div>
      {mensagem && <p className={styles.nota}>{mensagem}</p>}

      <p className={styles.nota}>
        Neste protótipo, as medições ficam no aparelho e podem ser trocadas por arquivo GeoJSON.
        O envio automático para o servidor (PostGIS) é a próxima etapa prevista na proposta.
      </p>
    </div>
  );
}
