# SIG-Tarefa3 (Projeto Final) – PegaSinal: mapa colaborativo de cobertura celular

PWA em **Next.js** e **Leaflet** que mede se a internet do celular funciona de verdade em cada lugar, guarda a medição com a posição do **GPS** (mesmo **sem internet**) e monta um **mapa de cobertura** em uma grade de 500 × 500 m em **UTM**.

Este é o protótipo funcional da proposta entregue em PDF. Ele segue a mesma estrutura dos projetos das aulas (`app/`, `components/`, `lib/geodesia.js`, `public/sw.js`).

---

## Demonstração

- **Aplicativo publicado:** https://sig-tarefa3-tadeujeronimo.vercel.app
- **Área de estudo:** Sobral (CE), UTM fuso 24S (EPSG:31984)
- **Dados de exemplo:** 790 medições fictícias ao redor de Sobral, só para o mapa não abrir vazio (podem ser desligadas na aba **Dados**)

Para testar o GPS e o modo offline, abra o link no celular e use **"Adicionar à tela inicial"**.

---

## Funcionalidades implementadas

| Tela | O que faz | Conceitos da disciplina |
|---|---|---|
| **Mapa** | Grade de cobertura colorida pela classe mediana, filtros por operadora, tecnologia e período, mapa de fundo Ruas/Satélite, busca por endereço | Leaflet, GeoJSON, tabela de atributos, geocodificação |
| **Pega sinal aqui?** | Toque numa célula: classe por operadora, nº de medições, confiança, nome do lugar e a célula vizinha com sinal melhor ("480 m para N") | Geocodificação reversa, Haversine, azimute, ponto cardeal |
| **Medir** | GPS + teste de rede (ping e download de 256 KB). Mostra a posição em graus e em UTM e a célula da grade | Geolocation API, EPSG:4326 → UTM (EPSG:31984) |
| **Trajeto** | `watchPosition` grava o percurso e mede a cada 200 m ou a cada 60 s parado; odômetro e velocidade; mantém a tela acesa | watchPosition, Haversine, odômetro |
| **Área** | Desenho do polígono por toques no mapa (ou importação de GeoJSON); área por Gauss em UTM, perímetro por Haversine e % de células por classe | Polígonos, projeção UTM, ponto em polígono |
| **Dados** | Medições guardadas no aparelho (IndexedDB), exportação e importação em GeoJSON | GeoJSON, PWA offline |

### Como a medição funciona

O navegador **não** informa a potência do sinal (dBm) nem a operadora. Por isso o app mede a experiência real de internet:

1. `GET /api/ping` com tempo limite de 5 s: sem resposta = **Sem sinal** (a medição fica salva no aparelho);
2. latência = mediana de 5 pings;
3. download de 256 KB de bytes aleatórios (`/api/teste`) para estimar a velocidade;
4. `navigator.connection` (Network Information API) como complemento, quando o navegador tiver.

Classes: **Sem sinal**, **Só mensagem** (< 0,5 Mb/s ou latência > 800 ms), **Navega** (< 5 Mb/s) e **Vídeo/chamada** (≥ 5 Mb/s). O usuário informa a operadora e a tecnologia do chip uma vez. O app recusa medições no Wi-Fi e com precisão de GPS pior que 50 m.

---

## Decisões geoespaciais

- **Entrada:** graus decimais do GPS em WGS 84 (EPSG:4326), equivalente ao SIRGAS 2000 (EPSG:4674) nesta escala.
- **Desenho:** Web Mercator (EPSG:3857), feito pelo Leaflet. **Nunca** é usado para medir.
- **Medição:** `haversine()` para distâncias; **UTM SIRGAS 2000** para áreas e para a grade. O fuso sai da longitude, `floor((λ + 180) / 6) + 1` (em Sobral, λ ≈ −40,35°, dá o fuso 24S = EPSG:31984). A conversão está em `lib/utm.js` (fórmulas de Krüger/Snyder), sem biblioteca externa.
- **Grade (raster de 500 m):** a célula de um ponto sai de uma divisão inteira, `floor(E / 500)` e `floor(N / 500)`. Cada célula vira um polígono GeoJSON com atributos (classe mediana, nº de medições, operadoras).

---

## Estrutura

```
app/
  layout.jsx            registro do Service Worker (como nas aulas)
  page.jsx              tela principal, abas e estado
  page.module.css
  api/ping/route.js     resposta mínima para medir latência
  api/teste/route.js    256 KB aleatórios para medir download
  api/geocode/route.js  proxy do Nominatim (cache, 1 pedido/s)
components/
  MapaCobertura.jsx     MapContainer, TileLayer, GeoJSON, trajeto, área
  PainelMedir.jsx  PainelTrajeto.jsx  PainelCelula.jsx  PainelArea.jsx  PainelDados.jsx
lib/
  geodesia.js           haversine, azimute, ponto cardeal (das aulas) + Gauss e ponto em polígono
  utm.js                graus <-> UTM
  grade.js              grade de 500 m, agregação e melhor vizinho
  medidor.js            teste de rede e classificação
  armazenamento.js      IndexedDB (fila offline) e perfil
  arquivos.js           exportar/importar GeoJSON
public/
  manifest.json  sw.js  offline.html  icons/icon.svg
  medicoes-exemplo.geojson   790 medições FICTÍCIAS (Sobral/CE)
scripts/gerar-exemplo.mjs    gera o arquivo de exemplo
```

---

## Como executar

No terminal, dentro da pasta deste projeto:

```bash
npm install
npm run dev
```

Abra `http://localhost:3000`. Em `localhost` o Service Worker é desativado de propósito (como nos projetos das aulas). Para testar o **modo offline** e o **GPS no celular**, publique na Vercel, que já entrega HTTPS (a Geolocation API exige HTTPS):

```bash
npx vercel
```

No celular, abra o endereço da Vercel, use **"Adicionar à tela inicial"**, abra o app uma vez com internet e depois teste no modo avião: a medição fica como **Sem sinal** e aparece em **Dados**.

---

## Limitações deste protótipo

- As medições ficam no aparelho e são trocadas por arquivo GeoJSON. O envio para um servidor com PostgreSQL + PostGIS, as camadas de ERBs da Anatel, o modelo de visada sobre o MDE, o perfil de sinal na rota e o painel municipal estão descritos na proposta como próximas etapas.
- Os dados de exemplo são **fictícios** e servem só para o mapa não começar vazio (desligue em **Dados**).
- O teste de rede consome cerca de 260 KB por medição com download (no trajeto, só a cada 1 km).

## Autor

- **Nome**: Tadeu dos Santos Jerônimo
- **Matrícula**: 2026202194
- **E-mail**: tadeus.jeronimo@gmail.com
- **Disciplina**: Sistemas de Informações Geográficas na Web - IF Sudeste/MG

## Licença

Consulte o arquivo [LICENSE](./LICENSE).
