"use client";

import { useEffect, useRef, useState } from "react";
import styles from "../app/page.module.css";
import { haversine, formatarDistancia } from "../lib/geodesia.js";
import { medirRede, estaNoWifi, classificar } from "../lib/medidor.js";
import { celulaDoPonto, CLASSES } from "../lib/grade.js";
import { novaMedicao } from "../lib/armazenamento.js";
import { SeletorPerfil, mensagemErroGPS } from "./PainelMedir.jsx";

const PASSO_MEDICAO_M = 200;   // mede a cada 200 m percorridos
const PASSO_DOWNLOAD_M = 1000; // teste de download só a cada 1 km (poupa o pacote de dados)
const INTERVALO_PARADO_MS = 60000; // ou a cada 60 s parado
const PRECISAO_MAXIMA = 50;
const RUIDO_GPS_M = 5;         // deslocamentos menores que isso são "tremedeira" do GPS

function formatarTempo(ms) {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${String(m).padStart(2, "0")}:${ss}`;
}

export default function PainelTrajeto({ perfil, onMudarPerfil, onMedicao, onPosicao, trajeto, setTrajeto }) {
  const [gravando, setGravando] = useState(false);
  const [erro, setErro] = useState("");
  const [agora, setAgora] = useState(0);
  const [resumo, setResumo] = useState({ distancia: 0, velocidade: null, desdeMedicao: 0, descartados: 0 });
  const [classesViagem, setClassesViagem] = useState([]);
  const [medindo, setMedindo] = useState(false);
  const [inicio, setInicio] = useState(0);

  // Estado "vivo" do rastreamento fica em refs: o callback do GPS precisa
  // sempre do valor atual, sem esperar a próxima renderização do React.
  const r = useRef({
    watchId: null, inicio: 0, ultimo: null, distancia: 0, desdeMedicao: 0, desdeDownload: 0,
    ultimaMedicao: 0, classeAtual: null, medindo: false, primeira: true, descartados: 0, wakeLock: null, ultimoDown: null,
  });
  const perfilRef = useRef(perfil);
  useEffect(() => { perfilRef.current = perfil; }, [perfil]);

  async function medirAgora() {
    const s = r.current;
    if (s.medindo || !s.ultimo) return;
    s.medindo = true;
    setMedindo(true);
    const comDownload = s.primeira || s.desdeDownload >= PASSO_DOWNLOAD_M;
    const { lat, lng, precisao } = s.ultimo;
    const resultado = await medirRede({ comDownload });
    if (comDownload && resultado.online) s.ultimoDown = resultado.downMbps;
    // Entre um teste de download e outro, classifica usando a última velocidade medida
    if (!comDownload && resultado.online && s.ultimoDown != null) {
      resultado.classe = classificar({ ...resultado, downMbps: s.ultimoDown });
    }
    const medicao = novaMedicao({
      lat, lng, precisao, resultado, perfil: perfilRef.current, origem: "trajeto",
      celula: celulaDoPonto(lat, lng).id,
    });
    await onMedicao(medicao);
    s.desdeMedicao = 0;
    if (comDownload) s.desdeDownload = 0;
    s.ultimaMedicao = Date.now();
    s.classeAtual = resultado.classe;
    s.primeira = false;
    s.medindo = false;
    setMedindo(false);
    setClassesViagem((c) => [...c, resultado.classe]);
  }

  function aoReceberPosicao(pos) {
    const s = r.current;
    const { latitude: lat, longitude: lng, accuracy, speed } = pos.coords;
    setErro("");
    if (accuracy > PRECISAO_MAXIMA) {
      s.descartados += 1;
      setResumo((x) => ({ ...x, descartados: s.descartados }));
      return;
    }
    if (s.ultimo) {
      const d = haversine(s.ultimo.lat, s.ultimo.lng, lat, lng);
      if (d < RUIDO_GPS_M) return;
      s.distancia += d;
      s.desdeMedicao += d;
      s.desdeDownload += d;
    }
    s.ultimo = { lat, lng, precisao: accuracy };
    onPosicao({ lat, lng, precisao: accuracy, centralizar: true });
    setTrajeto((t) => [...t, { lat, lng, classe: s.classeAtual }]);
    setResumo({
      distancia: s.distancia,
      velocidade: speed != null ? speed * 3.6 : null,
      desdeMedicao: s.desdeMedicao,
      descartados: s.descartados,
    });
    if (s.primeira || s.desdeMedicao >= PASSO_MEDICAO_M) medirAgora();
  }

  async function iniciar() {
    setErro("");
    if (!("geolocation" in navigator)) {
      setErro("Este navegador não tem GPS (Geolocation API).");
      return;
    }
    if (estaNoWifi()) {
      setErro("Você está no Wi-Fi. Desligue o Wi-Fi para medir a rede do celular.");
      return;
    }
    const s = r.current;
    Object.assign(s, {
      inicio: Date.now(), ultimo: null, distancia: 0, desdeMedicao: 0, desdeDownload: 0,
      ultimaMedicao: Date.now(), classeAtual: null, primeira: true, descartados: 0, ultimoDown: null,
    });
    setInicio(s.inicio);
    setAgora(s.inicio);
    setTrajeto([]);
    setClassesViagem([]);
    setResumo({ distancia: 0, velocidade: null, desdeMedicao: 0, descartados: 0 });

    s.watchId = navigator.geolocation.watchPosition(
      aoReceberPosicao,
      // Falhas passageiras do GPS (sinal perdido por instantes) não param o trajeto
      (e) => { if (e.code === 1) setErro(mensagemErroGPS(e)); },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 }
    );

    // Mantém a tela acesa durante o trajeto (Screen Wake Lock API), se houver
    try {
      s.wakeLock = await navigator.wakeLock?.request("screen");
    } catch {
      s.wakeLock = null;
    }
    setGravando(true);
  }

  function parar() {
    const s = r.current;
    if (s.watchId != null) navigator.geolocation.clearWatch(s.watchId);
    s.watchId = null;
    s.wakeLock?.release?.();
    s.wakeLock = null;
    setGravando(false);
  }

  // Relógio do trajeto e medição por tempo quando o usuário está parado
  useEffect(() => {
    if (!gravando) return;
    const id = setInterval(() => {
      setAgora(Date.now());
      const s = r.current;
      if (!s.medindo && s.ultimo && Date.now() - s.ultimaMedicao >= INTERVALO_PARADO_MS) medirAgora();
    }, 1000);
    return () => clearInterval(id);
    // medirAgora usa apenas refs, então não precisa entrar nas dependências
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gravando]);

  // Se o componente sair da tela, para o GPS
  useEffect(() => () => parar(), []);

  const semSinal = classesViagem.length ? Math.round((100 * classesViagem.filter((c) => c === 0).length) / classesViagem.length) : 0;

  return (
    <div>
      <h2 className={styles.tituloPainel}>Modo trajeto {gravando && <span className={styles.gravando}>(gravando)</span>}</h2>
      {!gravando && <SeletorPerfil perfil={perfil} onMudar={onMudarPerfil} />}

      <div className={styles.hud}>
        <div><b>{(resumo.distancia / 1000).toFixed(2).replace(".", ",")}</b><span>km (Haversine)</span></div>
        <div><b>{gravando ? formatarTempo(agora - inicio) : "00:00"}</b><span>tempo</span></div>
        <div><b>{resumo.velocidade != null ? Math.round(resumo.velocidade) : "—"}</b><span>km/h</span></div>
      </div>

      {classesViagem.length > 0 && (
        <>
          <div className={styles.faixa}>
            {classesViagem.map((c, i) => <span key={i} style={{ background: CLASSES[c].cor }} />)}
          </div>
          <p className={styles.nota}>Faixa de sinal ao longo do trajeto ({classesViagem.length} medições)</p>
        </>
      )}

      <dl className={styles.atributos}>
        <dt>Trechos medidos sem sinal</dt><dd>{semSinal}%</dd>
        <dt>Próxima medição em</dt><dd>{medindo ? "medindo agora..." : formatarDistancia(Math.max(0, PASSO_MEDICAO_M - resumo.desdeMedicao))}</dd>
        <dt>Pontos de GPS descartados (± &gt; {PRECISAO_MAXIMA} m)</dt><dd>{resumo.descartados}</dd>
      </dl>

      {gravando ? (
        <button type="button" className={styles.botaoPerigo} onClick={parar}>Finalizar trajeto</button>
      ) : (
        <button type="button" className={styles.botaoPrincipal} onClick={iniciar}>Iniciar trajeto</button>
      )}
      {erro && <p className={styles.alerta}>{erro}</p>}
      <p className={styles.nota}>
        Mede a cada {PASSO_MEDICAO_M} m ou a cada minuto parado. Sem internet, as medições ficam salvas no aparelho.
        Deixe o app aberto na tela durante o percurso.
      </p>
    </div>
  );
}
