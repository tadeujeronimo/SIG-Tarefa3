// Proxy de geocodificação para o Nominatim (OpenStreetMap).
// Passar pelo servidor permite identificar o app (User-Agent), guardar as
// respostas em cache e respeitar a política de uso (no máximo 1 pedido por segundo).
const NOMINATIM = "https://nominatim.openstreetmap.org";
let ultimoPedido = 0;

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim();
  const lat = searchParams.get("lat");
  const lon = searchParams.get("lon");

  let url;
  if (q) {
    if (q.length < 3) return Response.json({ resultados: [] });
    url = `${NOMINATIM}/search?format=jsonv2&limit=5&countrycodes=br&accept-language=pt-BR&q=${encodeURIComponent(q)}`;
  } else if (lat && lon) {
    url = `${NOMINATIM}/reverse?format=jsonv2&zoom=14&accept-language=pt-BR&lat=${Number(lat)}&lon=${Number(lon)}`;
  } else {
    return Response.json({ erro: "Informe q (busca) ou lat e lon (reversa)." }, { status: 400 });
  }

  // Espera o necessário para não passar de 1 pedido por segundo
  const espera = ultimoPedido + 1000 - Date.now();
  if (espera > 0) await new Promise((r) => setTimeout(r, espera));
  ultimoPedido = Date.now();

  try {
    const resposta = await fetch(url, {
      headers: { "User-Agent": "PegaSinal/0.1 (projeto academico SIG-Web)" },
      next: { revalidate: 86400 }, // cache de 1 dia no servidor
    });
    if (!resposta.ok) throw new Error(`Nominatim HTTP ${resposta.status}`);
    const dados = await resposta.json();

    if (q) {
      return Response.json({
        resultados: dados.map((d) => ({
          nome: d.display_name,
          lat: Number(d.lat),
          lng: Number(d.lon),
        })),
      });
    }
    return Response.json({ nome: dados.display_name ?? null });
  } catch (erro) {
    return Response.json({ erro: String(erro.message ?? erro) }, { status: 502 });
  }
}
