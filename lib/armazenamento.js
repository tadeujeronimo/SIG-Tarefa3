// Armazenamento local das medições em IndexedDB.
// É a "fila offline": a medição "sem sinal" só pode ser guardada no próprio
// aparelho, porque naquele momento não há internet para enviá-la.

const BANCO = "pegasinal";
const VERSAO = 1;
const LOJA = "medicoes";

function abrir() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(BANCO, VERSAO);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(LOJA)) {
        db.createObjectStore(LOJA, { keyPath: "properties.id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function transacao(modo, acao) {
  const db = await abrir();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(LOJA, modo);
    const loja = tx.objectStore(LOJA);
    const resultado = acao(loja);
    tx.oncomplete = () => resolve(resultado?.result ?? resultado);
    tx.onerror = () => reject(tx.error);
  });
}

/** Salva uma medição (Feature GeoJSON de ponto). */
export function salvarMedicao(feature) {
  return transacao("readwrite", (loja) => loja.put(feature));
}

/** Salva várias medições de uma vez (importação). */
export function salvarVarias(features) {
  return transacao("readwrite", (loja) => {
    for (const f of features) loja.put(f);
  });
}

/** Lista todas as medições guardadas no aparelho. */
export function listarMedicoes() {
  return transacao("readonly", (loja) => loja.getAll());
}

/** Apaga todas as medições do aparelho. */
export function apagarTudo() {
  return transacao("readwrite", (loja) => loja.clear());
}

// Perfil do usuário (operadora e tecnologia do chip) em localStorage
const CHAVE_PERFIL = "pegasinal-perfil";

export function lerPerfil() {
  try {
    return JSON.parse(localStorage.getItem(CHAVE_PERFIL)) ?? { operadora: "Vivo", tecnologia: "4G" };
  } catch {
    return { operadora: "Vivo", tecnologia: "4G" };
  }
}

export function salvarPerfil(perfil) {
  try {
    localStorage.setItem(CHAVE_PERFIL, JSON.stringify(perfil));
  } catch {
    /* modo privado: segue sem guardar */
  }
}

/** Monta a Feature GeoJSON de uma medição. */
export function novaMedicao({ lat, lng, precisao, resultado, perfil, origem, celula }) {
  return {
    type: "Feature",
    geometry: { type: "Point", coordinates: [Number(lng.toFixed(6)), Number(lat.toFixed(6))] },
    properties: {
      id: crypto.randomUUID(),
      data: new Date().toISOString(),
      classe: resultado.classe,
      rttMs: resultado.rttMs,
      downMbps: resultado.downMbps,
      effectiveType: resultado.conexao?.effectiveType ?? null,
      operadora: perfil.operadora,
      tecnologia: perfil.tecnologia,
      precisao: Math.round(precisao),
      origem,
      celula,
    },
  };
}
