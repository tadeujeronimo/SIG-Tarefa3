// Resposta mínima para medir a latência (ida e volta) da rede móvel.
export const dynamic = "force-dynamic";

export function GET() {
  return new Response("ok", {
    headers: {
      "Content-Type": "text/plain",
      "Cache-Control": "no-store, max-age=0",
    },
  });
}
