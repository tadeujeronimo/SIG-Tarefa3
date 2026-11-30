// Arquivo de 256 KB para estimar a velocidade de download.
// Os bytes são aleatórios para que nenhum proxy consiga comprimi-los
// (dados compressíveis dariam uma velocidade falsa, maior que a real).
export const dynamic = "force-dynamic";

const TAMANHO = 256 * 1024;

export function GET() {
  const dados = new Uint8Array(TAMANHO);
  // getRandomValues aceita no máximo 65.536 bytes por chamada
  for (let i = 0; i < TAMANHO; i += 65536) {
    crypto.getRandomValues(dados.subarray(i, i + 65536));
  }
  return new Response(dados, {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Length": String(TAMANHO),
      "Cache-Control": "no-store, max-age=0",
    },
  });
}
