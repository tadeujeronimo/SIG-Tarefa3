"use client";

import { useState } from "react";
import styles from "../app/page.module.css";
import { medirRede, estaNoWifi } from "../lib/medidor.js";
import { celulaDoPonto, CLASSES } from "../lib/grade.js";
import { novaMedicao } from "../lib/armazenamento.js";
import { paraUTM, epsgSirgas } from "../lib/utm.js";

export const OPERADORAS = ["Vivo", "Claro", "TIM", "Outra"];
export const TECNOLOGIAS = ["2G", "3G", "4G", "5G"];
const PRECISAO_MAXIMA = 50; // metros

// getCurrentPosition em forma de Promise
export function obterPosicao() {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) {
      reject(new Error("Este navegador não tem GPS (Geolocation API)."));
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 20000,
      maximumAge: 0,
    });
  });
}

export function mensagemErroGPS(erro) {
  if (erro.code === 1) return "Permissão de localização negada. Libere o GPS para o site nas configurações do navegador.";
  if (erro.code === 2) return "Não foi possível obter a posição. Verifique se o GPS está ligado.";
  if (erro.code === 3) return "O GPS demorou demais. Tente em céu aberto.";
  return erro.message;
}

export function SeletorPerfil({ perfil, onMudar }) {
  return (
    <div className={styles.linhaCampos}>
      <label className={styles.campo}>
        Operadora do chip
        <select value={perfil.operadora} onChange={(e) => onMudar({ ...perfil, operadora: e.target.value })}>
          {OPERADORAS.map((o) => <option key={o}>{o}</option>)}
        </select>
      </label>
      <label className={styles.campo}>
        Tecnologia
        <select value={perfil.tecnologia} onChange={(e) => onMudar({ ...perfil, tecnologia: e.target.value })}>
          {TECNOLOGIAS.map((t) => <option key={t}>{t}</option>)}
        </select>
      </label>
    </div>
  );
}

export default function PainelMedir({ perfil, onMudarPerfil, onMedicao, onPosicao }) {
  const [etapa, setEtapa] = useState("pronto"); // pronto | gps | rede | feito | erro
  const [erro, setErro] = useState("");
  const [ultima, setUltima] = useState(null);

  async function medir() {
    setErro("");
    if (estaNoWifi()) {
      setEtapa("erro");
      setErro("Você está no Wi-Fi. Desligue o Wi-Fi para medir a rede do celular.");
      return;
    }

    setEtapa("gps");
    let pos;
    try {
      pos = await obterPosicao();
    } catch (e) {
      setEtapa("erro");
      setErro(mensagemErroGPS(e));
      return;
    }

    const { latitude: lat, longitude: lng, accuracy } = pos.coords;
    onPosicao({ lat, lng, precisao: accuracy, centralizar: true });
    if (accuracy > PRECISAO_MAXIMA) {
      setEtapa("erro");
      setErro(`Precisão do GPS ruim (± ${Math.round(accuracy)} m). Vá para um lugar aberto e tente de novo.`);
      return;
    }

    setEtapa("rede");
    const resultado = await medirRede({ comDownload: true });
    const celula = celulaDoPonto(lat, lng);
    const medicao = novaMedicao({ lat, lng, precisao: accuracy, resultado, perfil, origem: "pontual", celula: celula.id });
    await onMedicao(medicao);

    const utm = paraUTM(lat, lng);
    setUltima({ ...medicao.properties, lat, lng, utm, celulaId: celula.id });
    setEtapa("feito");
  }

  const ocupado = etapa === "gps" || etapa === "rede";
  const classe = ultima ? CLASSES[ultima.classe] : null;

  return (
    <div>
      <h2 className={styles.tituloPainel}>Medir aqui</h2>
      <SeletorPerfil perfil={perfil} onMudar={onMudarPerfil} />

      <button type="button" className={styles.botaoPrincipal} onClick={medir} disabled={ocupado}>
        {etapa === "gps" ? "Obtendo posição do GPS..." : etapa === "rede" ? "Testando a rede..." : "Medir sinal neste ponto"}
      </button>

      {erro && <p className={styles.alerta}>{erro}</p>}

      {ultima && (
        <div className={styles.cartao}>
          <p>Resultado: <b style={{ color: classe.cor }}>{classe.nome}</b></p>
          <p className={styles.dica}>{classe.dica}</p>
          <dl className={styles.atributos}>
            <dt>Latência (mediana de 5)</dt><dd>{ultima.rttMs != null ? `${ultima.rttMs} ms` : "-"}</dd>
            <dt>Download (256 KB)</dt><dd>{ultima.downMbps != null ? `${String(ultima.downMbps).replace(".", ",")} Mb/s` : "-"}</dd>
            <dt>Operadora / tecnologia</dt><dd>{ultima.operadora} · {ultima.tecnologia}</dd>
            <dt>Rede segundo o navegador</dt><dd>{ultima.effectiveType ?? "não informado"}</dd>
            <dt>Precisão do GPS</dt><dd>± {ultima.precisao} m</dd>
            <dt>Posição (EPSG:4326)</dt><dd>{ultima.lat.toFixed(5)}, {ultima.lng.toFixed(5)}</dd>
            <dt>UTM {ultima.utm.fuso}{ultima.utm.sul ? "S" : "N"} (EPSG:{epsgSirgas(ultima.utm.fuso, ultima.utm.sul)})</dt>
            <dd>E {Math.round(ultima.utm.e)} · N {Math.round(ultima.utm.n)}</dd>
            <dt>Célula da grade</dt><dd>{ultima.celulaId}</dd>
          </dl>
          <p className={styles.nota}>Medição salva no aparelho{ultima.classe === 0 ? " (sem sinal também é dado!)" : ""}.</p>
        </div>
      )}
    </div>
  );
}
