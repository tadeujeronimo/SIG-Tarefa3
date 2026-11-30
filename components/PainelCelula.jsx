"use client";

import { useEffect, useMemo, useState } from "react";
import styles from "../app/page.module.css";
import { CLASSES, melhorVizinho, confianca, TAMANHO_CELULA } from "../lib/grade.js";
import { formatarDistancia } from "../lib/geodesia.js";

function dataBR(iso) {
  return iso ? new Date(iso).toLocaleDateString("pt-BR") : "—";
}

export default function PainelCelula({ selecao, grade, online, onFocar, onMedirAqui }) {
  const [nomeLocal, setNomeLocal] = useState(null);

  const props = useMemo(
    () => grade.features.find((f) => f.properties.id === selecao.id)?.properties ?? null,
    [grade, selecao.id]
  );
  const vizinho = useMemo(
    () => melhorVizinho(grade, selecao.id, selecao.lat, selecao.lng),
    [grade, selecao]
  );

  // Geocodificação reversa: nome do lugar tocado (só com internet)
  useEffect(() => {
    if (!online) return;
    let cancelado = false;
    fetch(`/api/geocode?lat=${selecao.lat}&lon=${selecao.lng}`)
      .then((r) => r.json())
      .then((d) => { if (!cancelado) setNomeLocal(d.nome ?? null); })
      .catch(() => { if (!cancelado) setNomeLocal(null); });
    return () => { cancelado = true; };
  }, [selecao.lat, selecao.lng, online]);

  return (
    <div>
      <h2 className={styles.tituloPainel}>Pega sinal aqui?</h2>
      <p className={styles.subtitulo}>
        Célula {selecao.id} · {TAMANHO_CELULA} × {TAMANHO_CELULA} m
        {nomeLocal && <><br />Local: {nomeLocal}</>}
      </p>

      {props ? (
        <>
          <p>Classe da célula: <b style={{ color: CLASSES[props.classe].cor }}>{CLASSES[props.classe].nome}</b></p>
          <p className={styles.dica}>{CLASSES[props.classe].dica}</p>

          <table className={styles.tabela}>
            <thead>
              <tr><th>Operadora</th><th>Classe (mediana)</th><th>Medições</th><th>Última</th></tr>
            </thead>
            <tbody>
              {props.operadoras.map((o) => (
                <tr key={o.nome}>
                  <td>{o.nome}</td>
                  <td><span className={styles.etiqueta} style={{ background: CLASSES[o.classe].cor }}>{CLASSES[o.classe].nome}</span></td>
                  <td>{o.n}</td>
                  <td>{dataBR(o.ultima)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <dl className={styles.atributos}>
            <dt>Confiança</dt><dd>{confianca(props.n)} · {props.n} medições</dd>
            <dt>Medição mais recente</dt><dd>{dataBR(props.ultima)}</dd>
          </dl>
        </>
      ) : (
        <p className={styles.alerta}>Ainda não há medições nesta célula. Seja o primeiro a medir aqui!</p>
      )}

      {vizinho ? (
        <div className={styles.cartao}>
          <b>Sinal melhor por perto</b>
          <p className={styles.dica}>
            <span className={styles.etiqueta} style={{ background: CLASSES[vizinho.classe].cor }}>{CLASSES[vizinho.classe].nome}</span>{" "}
            a {formatarDistancia(vizinho.distancia)} para {vizinho.cardeal} (azimute {String(vizinho.azimute).replace(".", ",")}°)
          </p>
          <button type="button" className={styles.botaoSecundario} onClick={() => onFocar(vizinho)}>Mostrar no mapa</button>
        </div>
      ) : (
        props && (
          <p className={styles.nota}>
            {props.classe === 3 ? "Esta célula já tem o melhor sinal possível." : "Nenhuma célula com sinal melhor num raio de 1,5 km."}
          </p>
        )
      )}

      <button type="button" className={styles.botaoPrincipal} onClick={onMedirAqui}>Medir onde estou</button>
    </div>
  );
}
