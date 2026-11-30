// Exportação e importação de GeoJSON pelo navegador.

/** Baixa um objeto como arquivo .geojson. */
export function baixarGeoJSON(nomeArquivo, objeto) {
  const blob = new Blob([JSON.stringify(objeto, null, 1)], { type: "application/geo+json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = nomeArquivo;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Lê um arquivo escolhido pelo usuário e devolve o JSON. */
export function lerArquivoJSON(arquivo) {
  return new Promise((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = () => {
      try {
        resolve(JSON.parse(leitor.result));
      } catch {
        reject(new Error("O arquivo não é um JSON válido."));
      }
    };
    leitor.onerror = () => reject(leitor.error);
    leitor.readAsText(arquivo);
  });
}

/** Garante que temos uma lista de Features (aceita FeatureCollection ou Feature). */
export function comoListaDeFeatures(geojson) {
  if (geojson?.type === "FeatureCollection") return geojson.features ?? [];
  if (geojson?.type === "Feature") return [geojson];
  throw new Error("Esperava um GeoJSON do tipo FeatureCollection ou Feature.");
}
