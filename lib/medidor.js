// Medidor de rede do PegaSinal.
//
// O navegador NÃO dá acesso à potência do sinal (dBm) nem ao nome da
// operadora. Por isso medimos a experiência real de internet:
//   1. ping com tempo limite: sem resposta em 5 s = "sem sinal"
//   2. latência = mediana de 5 pings
//   3. (opcional) download de 256 KB para estimar a velocidade
//   4. navigator.connection (Network Information API), quando existir
//      (Chrome/Edge sim; Safari e Firefox não), só como complemento.

const TEMPO_LIMITE_MS = 5000;

async function buscarComTempoLimite(url, opcoes = {}, tempo = TEMPO_LIMITE_MS) {
  const controle = new AbortController();
  const timer = setTimeout(() => controle.abort(), tempo);
  try {
    return await fetch(url, { ...opcoes, cache: "no-store", signal: controle.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function ping() {
  const inicio = performance.now();
  const resposta = await buscarComTempoLimite(`/api/ping?t=${Date.now()}`);
  if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
  await resposta.text();
  return performance.now() - inicio;
}

function mediana(valores) {
  const ord = [...valores].sort((a, b) => a - b);
  const meio = Math.floor(ord.length / 2);
  return ord.length % 2 ? ord[meio] : (ord[meio - 1] + ord[meio]) / 2;
}

/** Informações da Network Information API, se o navegador tiver. */
export function infoConexao() {
  const c = typeof navigator !== "undefined" ? navigator.connection : undefined;
  if (!c) return null;
  return {
    tipo: c.type ?? null, // "wifi", "cellular"... (nem todo Chrome informa)
    effectiveType: c.effectiveType ?? null,
    downlink: c.downlink ?? null,
    rtt: c.rtt ?? null,
  };
}

/**
 * Classe ordinal de 0 a 3 (ver CLASSES em lib/grade.js).
 */
export function classificar({ online, rttMs, downMbps, conexao }) {
  if (!online) return 0;
  if (downMbps != null) {
    if (downMbps < 0.5 || rttMs > 800) return 1;
    if (downMbps < 5) return 2;
    return 3;
  }
  // Sem teste de download, decidimos pela latência (e pela dica do navegador)
  if (rttMs > 800) return 1;
  if (rttMs < 150 && conexao?.downlink >= 5) return 3;
  return 2;
}

/**
 * Faz a medição completa. Nunca lança erro: falha de rede vira "sem sinal".
 */
export async function medirRede({ comDownload = true } = {}) {
  const conexao = infoConexao();
  const resultado = { online: false, rttMs: null, downMbps: null, conexao };

  try {
    await ping(); // aquece a conexão (DNS, TLS, servidor "acordando")
  } catch {
    resultado.classe = 0;
    return resultado;
  }

  resultado.online = true;
  const tempos = [];
  for (let k = 0; k < 5; k++) {
    try {
      tempos.push(await ping());
    } catch {
      /* um ping perdido não invalida a medição */
    }
  }
  if (tempos.length === 0) {
    resultado.online = false;
    resultado.classe = 0;
    return resultado;
  }
  resultado.rttMs = Math.round(mediana(tempos));

  if (comDownload) {
    try {
      const inicio = performance.now();
      const resposta = await buscarComTempoLimite(`/api/teste?t=${Date.now()}`, {}, 20000);
      const bytes = (await resposta.arrayBuffer()).byteLength;
      const segundos = (performance.now() - inicio) / 1000;
      resultado.downMbps = Number(((bytes * 8) / segundos / 1e6).toFixed(2));
    } catch {
      resultado.downMbps = 0;
    }
  }

  resultado.classe = classificar(resultado);
  return resultado;
}

/** Wi-Fi ligado estraga a medição de cobertura celular. */
export function estaNoWifi() {
  return infoConexao()?.tipo === "wifi";
}
