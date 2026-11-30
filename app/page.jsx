"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import styles from "./page.module.css";
import {
  CLASSES, agregarGrade, filtrarMedicoes, celulaDoPonto, decodificarCelula, poligonoCelula,
} from "../lib/grade.js";
import { listarMedicoes, salvarMedicao, salvarVarias, apagarTudo, lerPerfil, salvarPerfil } from "../lib/armazenamento.js";
import PainelMedir, { OPERADORAS, TECNOLOGIAS } from "../components/PainelMedir.jsx";
import PainelTrajeto from "../components/PainelTrajeto.jsx";
import PainelCelula from "../components/PainelCelula.jsx";
import PainelArea from "../components/PainelArea.jsx";
import PainelDados from "../components/PainelDados.jsx";

// O Leaflet precisa do objeto window, que só existe no navegador
const MapaCobertura = dynamic(() => import("../components/MapaCobertura.jsx"), {
  ssr: false,
  loading: () => <p className={styles.carregando}>Carregando o mapa...</p>,
});

const ABAS = [
  { id: "mapa", nome: "Mapa" },
  { id: "medir", nome: "Medir" },
  { id: "trajeto", nome: "Trajeto" },
  { id: "area", nome: "Área" },
  { id: "dados", nome: "Dados" },
];

const PERIODOS = [
  { valor: "", nome: "Todo o período" },
  { valor: "30", nome: "Últimos 30 dias" },
  { valor: "90", nome: "Últimos 90 dias" },
];

function Busca({ online, onEscolher }) {
  const [texto, setTexto] = useState("");
  const [resultados, setResultados] = useState([]);
  const [estado, setEstado] = useState("");

  async function buscar(e) {
    e.preventDefault();
    if (!online) {
      setEstado("Sem internet: a busca por endereço precisa de conexão.");
      return;
    }
    setEstado("Buscando...");
    try {
      const r = await fetch(`/api/geocode?q=${encodeURIComponent(texto)}`);
      const d = await r.json();
      setResultados(d.resultados ?? []);
      setEstado(d.resultados?.length ? "" : d.erro ?? "Nada encontrado.");
    } catch {
      setEstado("Falha na busca.");
    }
  }

  return (
    <div className={styles.busca}>
      <form onSubmit={buscar}>
        <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Buscar endereço ou cidade" />
      </form>
      {(estado || resultados.length > 0) && (
        <div className={styles.resultados}>
          {estado && <p>{estado}</p>}
          {resultados.map((r) => (
            <button key={`${r.lat},${r.lng}`} type="button" onClick={() => { onEscolher(r); setResultados([]); setEstado(""); }}>
              {r.nome}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function Home() {
  const [aba, setAba] = useState("mapa");
  const [perfil, setPerfil] = useState({ operadora: "Vivo", tecnologia: "4G" });
  const [minhas, setMinhas] = useState([]);
  const [exemplo, setExemplo] = useState([]);
  const [usarExemplo, setUsarExemplo] = useState(true);
  const [filtros, setFiltros] = useState({ operadora: "Todas", tecnologia: "Todas", dias: "" });
  const [selecao, setSelecao] = useState(null);
  const [foco, setFoco] = useState(null);
  const [posicao, setPosicao] = useState(null);
  const [trajeto, setTrajeto] = useState([]);
  const [areaPontos, setAreaPontos] = useState([]);
  const [desenhando, setDesenhando] = useState(false);
  const [online, setOnline] = useState(true);

  // Carrega perfil, medições do aparelho e dados de exemplo
  useEffect(() => {
    setPerfil(lerPerfil());
    setOnline(navigator.onLine);
    listarMedicoes().then(setMinhas).catch((e) => console.error("IndexedDB:", e));
    fetch("/medicoes-exemplo.geojson")
      .then((r) => r.json())
      .then((d) => setExemplo(d.features ?? []))
      .catch((e) => console.error("Exemplo:", e));

    const ligar = () => setOnline(true);
    const desligar = () => setOnline(false);
    window.addEventListener("online", ligar);
    window.addEventListener("offline", desligar);
    return () => {
      window.removeEventListener("online", ligar);
      window.removeEventListener("offline", desligar);
    };
  }, []);

  const mudarPerfil = useCallback((p) => {
    setPerfil(p);
    salvarPerfil(p);
  }, []);

  // Estáveis (useCallback sem dependências): o GPS do modo trajeto guarda estas funções
  const aoNovaMedicao = useCallback(async (medicao) => {
    await salvarMedicao(medicao);
    setMinhas((lista) => [...lista, medicao]);
  }, []);

  const aoPosicao = useCallback(({ lat, lng, precisao, centralizar }) => {
    setPosicao({ lat, lng, precisao });
    if (centralizar) setFoco({ lat, lng, zoom: 16 });
  }, []);

  const medicoesVisiveis = useMemo(
    () => filtrarMedicoes([...minhas, ...(usarExemplo ? exemplo : [])], {
      operadora: filtros.operadora,
      tecnologia: filtros.tecnologia,
      dias: filtros.dias ? Number(filtros.dias) : null,
    }),
    [minhas, exemplo, usarExemplo, filtros]
  );
  const grade = useMemo(() => agregarGrade(medicoesVisiveis), [medicoesVisiveis]);
  const chaveGrade = `${medicoesVisiveis.length}-${filtros.operadora}-${filtros.tecnologia}-${filtros.dias}-${usarExemplo}`;

  const celulaSelecionada = useMemo(() => {
    if (!selecao) return null;
    return poligonoCelula(decodificarCelula(selecao.id)).map(([lng, lat]) => [lat, lng]);
  }, [selecao]);

  function aoClicarNoMapa(p) {
    if (aba === "area" && desenhando) {
      setAreaPontos((lista) => [...lista, p]);
      return;
    }
    setSelecao({ ...p, id: celulaDoPonto(p.lat, p.lng).id });
    setAba("celula");
  }

  function aoEscolherEndereco(r) {
    setFoco({ lat: r.lat, lng: r.lng, zoom: 15 });
    setSelecao({ lat: r.lat, lng: r.lng, id: celulaDoPonto(r.lat, r.lng).id });
    setAba("celula");
  }

  async function aoImportar(features) {
    await salvarVarias(features);
    setMinhas(await listarMedicoes());
  }

  async function aoApagar() {
    await apagarTudo();
    setMinhas([]);
  }

  const abaAtiva = aba === "celula" ? "mapa" : aba;

  return (
    <main className={styles.app}>
      <header className={styles.cabecalho}>
        <h1>PegaSinal</h1>
        {!online && <span className={styles.offline}>offline</span>}
        <Busca online={online} onEscolher={aoEscolherEndereco} />
      </header>

      <section className={styles.mapa}>
        <MapaCobertura
          grade={grade}
          chaveGrade={chaveGrade}
          celulaSelecionada={celulaSelecionada}
          trajeto={trajeto}
          posicao={posicao}
          areaPontos={areaPontos}
          foco={foco}
          onClique={aoClicarNoMapa}
        />
        <div className={styles.legenda}>
          {CLASSES.map((c) => (
            <div key={c.id}><span style={{ background: c.cor }} />{c.nome}</div>
          ))}
        </div>
      </section>

      <section className={styles.painel}>
        {aba === "mapa" && (
          <div>
            <h2 className={styles.tituloPainel}>Mapa de cobertura</h2>
            <p className={styles.subtitulo}>
              Grade de 500 × 500 m (UTM) colorida pela classe mediana das medições.
              Toque numa célula para ver os detalhes.
            </p>
            <div className={styles.linhaCampos}>
              <label className={styles.campo}>
                Operadora
                <select value={filtros.operadora} onChange={(e) => setFiltros({ ...filtros, operadora: e.target.value })}>
                  <option>Todas</option>
                  {OPERADORAS.map((o) => <option key={o}>{o}</option>)}
                </select>
              </label>
              <label className={styles.campo}>
                Tecnologia
                <select value={filtros.tecnologia} onChange={(e) => setFiltros({ ...filtros, tecnologia: e.target.value })}>
                  <option>Todas</option>
                  {TECNOLOGIAS.map((t) => <option key={t}>{t}</option>)}
                </select>
              </label>
              <label className={styles.campo}>
                Período
                <select value={filtros.dias} onChange={(e) => setFiltros({ ...filtros, dias: e.target.value })}>
                  {PERIODOS.map((p) => <option key={p.valor} value={p.valor}>{p.nome}</option>)}
                </select>
              </label>
            </div>
            <dl className={styles.atributos}>
              <dt>Células com medição</dt><dd>{grade.features.length}</dd>
              <dt>Medições no filtro</dt><dd>{medicoesVisiveis.length}</dd>
            </dl>
            <ul className={styles.listaLegenda}>
              {CLASSES.map((c) => (
                <li key={c.id}><span className={styles.bolinha} style={{ background: c.cor }} />{c.nome}: {c.dica}</li>
              ))}
            </ul>
          </div>
        )}

        {aba === "celula" && selecao && (
          <PainelCelula
            key={selecao.id}
            selecao={selecao}
            grade={grade}
            online={online}
            onFocar={(v) => setFoco({ lat: v.lat, lng: v.lng, zoom: 16 })}
            onMedirAqui={() => setAba("medir")}
          />
        )}

        {aba === "medir" && (
          <PainelMedir perfil={perfil} onMudarPerfil={mudarPerfil} onMedicao={aoNovaMedicao} onPosicao={aoPosicao} />
        )}

        {/* O trajeto fica sempre montado (só escondido) para o GPS não parar ao trocar de aba */}
        <div hidden={aba !== "trajeto"}>
          <PainelTrajeto
            perfil={perfil}
            onMudarPerfil={mudarPerfil}
            onMedicao={aoNovaMedicao}
            onPosicao={aoPosicao}
            trajeto={trajeto}
            setTrajeto={setTrajeto}
          />
        </div>

        {aba === "area" && (
          <PainelArea pontos={areaPontos} setPontos={setAreaPontos} desenhando={desenhando} setDesenhando={setDesenhando} grade={grade} />
        )}

        {aba === "dados" && (
          <PainelDados
            minhas={minhas}
            totalExemplo={exemplo.length}
            usarExemplo={usarExemplo}
            setUsarExemplo={setUsarExemplo}
            online={online}
            onImportar={aoImportar}
            onApagar={aoApagar}
          />
        )}
      </section>

      <nav className={styles.navegacao}>
        {ABAS.map((a) => (
          <button key={a.id} type="button" className={abaAtiva === a.id ? styles.ativa : ""} onClick={() => setAba(a.id)}>
            {a.nome}
          </button>
        ))}
      </nav>

      <footer className={styles.rodape}>
        SIG-Web, Projeto Final · Tadeu dos Santos Jerônimo - 2026202194 · Mapa: © OpenStreetMap
      </footer>
    </main>
  );
}
