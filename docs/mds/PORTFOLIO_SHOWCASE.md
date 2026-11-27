# TabGis — Portfólio, Propaganda e Showcase Visual

> Documento pensado para **apresentação a stakeholders**, **portfólio técnico** e **onboarding visual** do repositório [wesleyspo/TabGis](https://github.com/wesleyspo/TabGis).  
> Capturas geradas na POC (`http://192.168.0.100:8088/`) via Playwright — ver `e2e/capture-portfolio.mjs`.

---

## 1. Elevator pitch

**TabGis** é uma plataforma web **100% open source** que une:

1. **OMS** — gestão de interrupções e ordens de serviço  
2. **MWM** — força de trabalho móvel e rotas  
3. **GIS operacional** — mapa Leaflet + PostGIS + GeoServer + tiles offline  
4. **Framework Didático de Diagramas Unifilares** — o entregável principal para operadores humanos no COI/COD  

Posicionamento: **sistema de contingência (Shadow OMS/GIS) ou complementar** a Smallworld GE, Oracle Spatial e SCADA/DMS, com expansão nativa multi-utilities (**Energia · Água · Gás · Telecom/FTTH**).

---

## 2. Proposta de valor (1 slide)

| Para quem | O que ganha |
| :--- | :--- |
| **Operador COI/COD** | Unifilar legível sob stress; mapa ↔ diagrama sem perda de contexto |
| **Despacho / campo (MWM)** | Equipas, rotas 48 h e foco geográfico num clique |
| **Engenharia / GIS** | Topologia PostGIS nativa, spans em vias, cadastro multi-domínio |
| **TI / Contingência** | Stack Docker reproduzível; import legado; diário de eventos auditável |
| **Produto / Academia** | Roadmap Etapas 0–6 fechado; skills de IA; E2E Playwright; landbase RMSP real |

---

## 3. Tour visual da POC

### 3.1 Início — Mapa operacional

![Mapa inicial TabGis](../assets/portfolio/01-inicio-mapa.png)

- Landbase da **RMSP** (municípios-alvo, vias, bairros)  
- Topbar: Início · Operação · Clima · Busca · Camadas · i18n (PT/EN/ES/IT) · Configurações  
- Entrada única via Nginx `:8088` (UI + `/api` + `/geoserver` + `/tiles`)

### 3.2 Centro de Controlo — OMS

![OMS Operação](../assets/portfolio/02-operacao-oms.png)

- Layout **split**: grelha + detalhe CCC + mapa  
- Tabs curtas: OMS · MWM · DMS · IND · SMT · TOP · ESQ · TMP · AUD  
- Toggle «Foco no centro de controlo (~75%)»

### 3.3 Grelha de ordens e filtros

![OMS grelha detalhada](../assets/portfolio/15c-oms-ordens-metade-superior.png)

![OMS ordem + mapa](../assets/portfolio/17-oms-ordem-seleccionada-mapa.png)

![OMS filtros](../assets/portfolio/03-oms-ordens-filtros.png)

- Colunas configuráveis (menu de contexto no cabeçalho; prioridade em `localStorage`)  
- Filtros **multi-selecção**: Org · Base · Estado · Tipo (+ data início · faixa de prioridade)  
- «Limpar» com confirmação e hover activo  
- Ícones: telefone vermelho (reclamações), headset (callback humano), bandeira (prioridade)  
- Marcadores no mapa: ▲ vermelho (interrupção) / verde (com energia) + Nº da OS

### 3.4 Gestão de Chamadas (dentro de OMS)

![OMS Chamadas](../assets/portfolio/04-oms-chamadas.png)

- Subnav **Ordens | Chamadas**  
- Fonte POC: `operations.work_order_complaint` via `GET /api/oms/calls`  
- Modelo canónico preparado: `oms.call` / `oms.call_feedback`  
- Acções: Ir para o mapa · Folha da ordem

### 3.5 MWM — Equipas em campo

![MWM](../assets/portfolio/05-mwm-equipas.png)

- Lista de equipas, skill, zona, estado  
- Rotas operacionais 48 h e rotas demo no mapa (quando a guia MWM está activa)  
- Filtros multi-selecção alinhados à grelha OMS

### 3.6 ESQ — Esquemático + grafo primário

![ESQ Unifilar detalhe](../assets/portfolio/25-esq-unifilar-detalhe.png)

- Modos: **Unifilar** · **Ramos/Galhos** · **Trilha**  
- Filtro por setor multi-utility  
- Painel montante / foco / jusante com botão **Mapa** (regra de ouro)  
- Legenda: NF energizado · NA socorro · fora do normal · LOTO · jusante afectado  
- Manual detalhado: [`MANUAL_UTILIZACAO.md`](./MANUAL_UTILIZACAO.md) §7

![ESQ Galhos](../assets/portfolio/26-esq-galhos-detalhe.png)

### 3.7 SLD Harness — qualidade de diagrama (v3.12)

![SLD Harness](../assets/portfolio/11-sld-harness.png)

- Circuito denso (~100 equipamentos) com progressive disclosure  
- Bay SE, VIP, ramais colapsáveis, simbologia IEC-inspirada  
- Página de laboratório: `/sld-harness.html`  
- Spec: [`FRAMEWORK_DIAGRAMAS_UNIFILARES.md`](./FRAMEWORK_DIAGRAMAS_UNIFILARES.md) · skill `energy-unifilar-sld-specialist`

### 3.8 TOP — Rede & Topologia

![Topologia](../assets/portfolio/08-topologia.png)

- `gis.network_span` + topologia nativa PostGIS  
- Filtro `utility_domain` e desenho de segmentos  
- Doc: [`TOPOLOGY_NATIVE_POSTGIS.md`](./TOPOLOGY_NATIVE_POSTGIS.md)

### 3.9 TMP — Clima operacional

![Clima](../assets/portfolio/09-clima-tmp.png)

- Previsão Open-Meteo + radar RainViewer  
- Apoio a planeamento de deslocamentos (não substitui alertas oficiais)

### 3.10 AUD — Auditoria

![Auditoria](../assets/portfolio/10-auditoria.png)

- Arquivo pré-delete `audit.operations_row_archive`  
- Diário imutável `events.event` (SCADA / manobras / domínio)

### 3.11 Camadas do mapa — online e offline com fotos

| Online (Esri) | Offline (MBTiles) |
| :---: | :---: |
| ![Online](../assets/portfolio/23-mapa-satelite-online-cheio.png) | ![Offline](../assets/portfolio/21-mapa-satelite-offline-cheio.png) |

![Camadas + satélite local](../assets/portfolio/20-mapa-satelite-offline-mbtiles.png)

![GeoSampa offline](../assets/portfolio/24-mapa-geosampa-offline.png)

- **Online:** Esri World Imagery (Internet)  
- **Offline:** satélite MBTiles local + GeoSampa MBTiles (TileServer)  
- Rede / calor / limites: ver também `13`/`14`  
- Manual: [`MANUAL_UTILIZACAO.md`](./MANUAL_UTILIZACAO.md) §3.2

---

## 4. Arquitectura em uma figura mental

```mermaid
flowchart TB
  subgraph UI["UI :8088 Nginx"]
    MAP[Leaflet Mapa]
    OMS[OMS Grid]
    ESQ[Unifilar / SLD]
    MWM[MWM Equipas]
  end
  subgraph API["API Node :3000"]
    REST["/api/work-orders /oms/calls /schematic /trace /topology …"]
  end
  subgraph DATA["PostGIS :5433"]
    GIS[gis.*]
    OPS[operations.* / oms.* / mwm.*]
    SCH[schematic.*]
    EVT[events.event]
  end
  GS[GeoServer WMS/WFS]
  TS[TileServer MBTiles]
  UI --> API
  UI --> GS
  UI --> TS
  API --> DATA
  GS --> DATA
```

---

## 5. Como usar este material em propaganda

1. **README do GitHub** — hero + galeria (já aponta para estes PNGs).  
2. **Pitch deck** — secções 1–2 + 3–4 prints (OMS, SLD, ESQ).  
3. **Demo ao vivo** — URL `http://<IP-servidor>:8088/` + [`GETTING_STARTED.md`](./GETTING_STARTED.md).  
4. **Due diligence técnica** — Gatekeeper + CONTEXT_STATE + E2E CI.  
5. **Recaptura** após mudanças de UI:

```bash
TABGIS_BASE_URL=http://192.168.0.100:8088 \
docker run --rm --network host -v "$PWD":/work -w /work/e2e -e TABGIS_BASE_URL \
  mcr.microsoft.com/playwright:v1.59.1-jammy \
  bash -lc 'npm install playwright@1.59.1 --no-save && node capture-portfolio.mjs'
```

---

## 6. Mensagens-chave (copy pronto)

- *“Unifilar pensado para humanos sob stress — não só para engenheiros de diagramas.”*  
- *“Cada nó do esquemático sabe onde está no mapa — e o mapa sabe voltar ao unifilar.”*  
- *“Contingência open source: a rede e a operação continuam quando o legado falha.”*  
- *“O mesmo motor serve Energia, Água, Gás e Telecom — muda o domínio, não a arquitectura.”*  
- *“Do GitHub ao COI: Docker Compose, PostGIS, GeoServer e UI numa porta.”*

---

## 7. Referências cruzadas

| Tema | Documento |
| :--- | :--- |
| Arranque | [`GETTING_STARTED.md`](./GETTING_STARTED.md) |
| Estado actual | [`CONTEXT_STATE.md`](./CONTEXT_STATE.md) |
| Framework unifilar | [`FRAMEWORK_DIAGRAMAS_UNIFILARES.md`](./FRAMEWORK_DIAGRAMAS_UNIFILARES.md) |
| Contingência legado | [`CONTINGENCY_SMALLWORLD_ORACLE_SCADA.md`](./CONTINGENCY_SMALLWORLD_ORACLE_SCADA.md) |
| API + tabelas | [`API_SYSTEM_FUNCTIONAL_TECHNICAL.md`](./API_SYSTEM_FUNCTIONAL_TECHNICAL.md) |
| Índice | [`../README.md`](../README.md) · [`../../README.md`](../../README.md) |
