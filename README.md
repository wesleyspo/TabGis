# TabGis

**Plataforma web open-source de OMS · MWM · GIS operacional e Framework Didático de Diagramas Unifilares**  
Sistema de **contingência / complementar** a Smallworld GE, ArcGis, Oracle Spatial e SCADA — multi-utilities (Energia, Água, Gás, Telecom).

[![CI](https://github.com/wesleyspo/TabGis/actions/workflows/ci.yml/badge.svg)](https://github.com/wesleyspo/TabGis/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-ver%20reposit%C3%B3rio-blue)](./LICENSE)
[![Stack](https://img.shields.io/badge/stack-PostGIS%20%7C%20Node%20%7C%20Leaflet%20%7C%20GeoServer-0ea5e9)](./docs/mds/DEPLOY.md)

<p align="center">
  <img src="docs/assets/portfolio/02-operacao-oms.png" alt="TabGis — Centro de Controlo OMS com mapa RMSP" width="920"/>
</p>

<p align="center"><em>Centro de Controlo: grelha OMS, filtros operacionais e mapa Leaflet da Região Metropolitana de São Paulo.</em></p>

---

## Porquê o TabGis?

| Problema no COI / COD | Resposta TabGis |
| :--- | :--- |
| Topologia complexa ilegível sob stress | **Unifilar didático** (escada, galhos, trilha) com simbologia IEC-inspirada |
| OMS e mapa desligados | **Regra de ouro:** «Ir para o Mapa» ↔ «Ver no Unifilar» em cada activo |
| Dependência exclusiva do legado | **Shadow OMS/GIS** com import Smallworld / Oracle / telemetria SCADA |
| Só energia eléctrica | Motor agnóstico a `utility_domain` — **Água, Gás, Telecom/FTTH** |
| Auditoria frágil | Arquivo pré-delete + diário imutável `events.event` |

---

## Galeria (POC ao vivo)

<p align="center">
  <img src="docs/assets/portfolio/17-oms-ordem-seleccionada-mapa.png" alt="OMS — ordem seleccionada, grelha e mapa com marcadores" width="920"/>
</p>
<p align="center"><em>OMS: grelha de ordens, detalhe CCC e mapa satélite com marcadores ▲.</em></p>

<p align="center">
  <img src="docs/assets/portfolio/23-mapa-satelite-online-cheio.png" alt="Satélite online Esri" width="450"/>
  &nbsp;
  <img src="docs/assets/portfolio/21-mapa-satelite-offline-cheio.png" alt="Satélite offline MBTiles" width="450"/>
</p>
<p align="center"><em>Esquerda: satélite <strong>online</strong> (Esri). Direita: satélite <strong>offline</strong> (MBTiles local).</em></p>

<p align="center">
  <img src="docs/assets/portfolio/28-sld-unifilar-profissional.png" alt="Unifilar SLD profissional" width="920"/>
</p>
<p align="center"><em>Unifilar didático (SLD v3.12) — tronco, bay SE, ramais colapsáveis.</em></p>

| Módulo | Captura |
| :---: | :---: |
| **OMS — grelha** | **Mapa zoom rede** |
| <img src="docs/assets/portfolio/15c-oms-ordens-metade-superior.png" width="420" alt="Grelha OMS"/> | <img src="docs/assets/portfolio/14-mapa-zoom-rede-vias.png" width="420" alt="Zoom rede"/> |
| **OMS — Chamadas** | **MWM — Equipas** |
| <img src="docs/assets/portfolio/04-oms-chamadas.png" width="420" alt="Chamadas OMS"/> | <img src="docs/assets/portfolio/05-mwm-equipas.png" width="420" alt="MWM"/> |
| **ESQ — Unifilar** | **SLD Harness v3.12** |
| <img src="docs/assets/portfolio/06-esq-unifilar.png" width="420" alt="ESQ"/> | <img src="docs/assets/portfolio/11-sld-harness.png" width="420" alt="SLD"/> |

**Manual de utilização:** [`docs/mds/MANUAL_UTILIZACAO.md`](./docs/mds/MANUAL_UTILIZACAO.md)  
**Showcase:** [`docs/mds/PORTFOLIO_SHOWCASE.md`](./docs/mds/PORTFOLIO_SHOWCASE.md)

---

## Stack 100% open source

```text
┌────────────┐   ┌────────────┐   ┌──────────────────────┐
│  Nginx     │──▶│  API Node  │──▶│ PostgreSQL 15+PostGIS│
│  :8088     │   │  Express   │   │  (host :5433)        │
│  UI+/api   │   │  :3000     │   └──────────────────────┘
└─────┬──────┘   └────────────┘
      │          ┌────────────┐   ┌──────────────────────┐
      ├─────────▶│ GeoServer  │   │ TileServer GL        │
      │          │ WMS/WFS    │   │ MBTiles satélite/SP  │
      └─────────▶│ :8080      │   │ :8081                │
                 └────────────┘   └──────────────────────┘
```

- **Frontend:** HTML/CSS/JS + Leaflet (mapa) + SVG unifilar (`frontend/modules/primary-network-graph/`)
- **Backend:** Node.js / Express (`backend/server.js` + `backend/lib/`)
- **Dados:** schemas `gis`, `oms`, `mwm`, `operations`, `schematic`, `events`, `audit`, `landbase`, topologia `tabgis_utilities_topo`
- **Infra:** `infra/docker-compose.yml` — um comando sobe a POC

---

## Arranque rápido (utilização do repositório)

> **Acesso a partir do notebook:** use o **IP ou hostname do servidor** (ex.: `http://192.168.0.100:8088/`), **não** `localhost` do portátil.

```bash
git clone https://github.com/wesleyspo/TabGis.git
cd TabGis

# Subir stack
docker compose -f infra/docker-compose.yml up -d

# Abrir UI (substitua pelo IP/hostname do host Docker)
xdg-open http://192.168.0.100:8088/   # Linux
# ou no browser do notebook: http://<IP-do-homeserver>:8088/
```

| Serviço | URL típica |
| :--- | :--- |
| **UI + API proxy** | `http://<host>:8088/` |
| GeoServer | `http://<host>:8080/geoserver/` |
| TileServer | `http://<host>:8081/` |
| PostGIS (host) | `<host>:5433` |

Guia completo: **[docs/mds/GETTING_STARTED.md](./docs/mds/GETTING_STARTED.md)** · Deploy: **[docs/mds/DEPLOY.md](./docs/mds/DEPLOY.md)**

### Recapturar prints do portfólio

```bash
# No servidor onde a UI responde (Playwright Docker)
TABGIS_BASE_URL=http://192.168.0.100:8088 \
  docker run --rm --network host \
  -v "$PWD":/work -w /work/e2e \
  -e TABGIS_BASE_URL \
  mcr.microsoft.com/playwright:v1.59.1-jammy \
  bash -lc 'npm install playwright@1.59.1 --no-save && node capture-portfolio.mjs'
```

---

## Módulos de Operação

| Sigla | Nome | Destaque |
| :---: | :--- | :--- |
| **OMS** | Outage Management | Grelha configurável, multi-filtros, marcadores ▲, **Ordens / Chamadas** |
| **MWM** | Mobile Workforce | Equipas, rotas 48 h, deslocamentos no mapa |
| **ESQ** | Esquemático | Unifilar · Galhos · Trilha; SLD v3.12 (bay, VIP, progressive disclosure) |
| **TOP** | Rede & Topologia | `gis.network_span` + PostGIS Topology, multi-domínio |
| **TMP** | Clima | Open-Meteo + radar RainViewer (apoio a deslocamentos) |
| **AUD** | Auditoria | Arquivo pré-delete + `events.event` |
| DMS / IND / SMT | Telecomando / Indicadores / Telemetria | Painéis vivos ligados à API |

---

## Entregável principal — Framework Unifilar

<p align="center">
  <img src="docs/assets/portfolio/11-sld-harness.png" alt="SLD TabGis v3.12 — circuito denso MV" width="920"/>
</p>

- Layout ortogonal tronco + ramais, símbolos disjuntor / religador / seccionador / fusível / trafo / NA  
- Progressive disclosure (primários vs secundários), chips VIP / OS, bay SE, LOTO  
- Vínculo geográfico obrigatório com o mapa  
- Spec: [`docs/mds/FRAMEWORK_DIAGRAMAS_UNIFILARES.md`](./docs/mds/FRAMEWORK_DIAGRAMAS_UNIFILARES.md)

---

## Documentação

| Documento | Uso |
| :--- | :--- |
| [**MANUAL_UTILIZACAO**](./docs/mds/MANUAL_UTILIZACAO.md) | Manual do operador: OMS, Camadas, ESQ, fluxos |
| [**PORTFOLIO_SHOWCASE**](./docs/mds/PORTFOLIO_SHOWCASE.md) | Propaganda / portfólio com prints e narrativa |
| [**GETTING_STARTED**](./docs/mds/GETTING_STARTED.md) | Como clonar, subir e navegar a POC |
| [**CONTEXT_STATE**](./docs/mds/CONTEXT_STATE.md) | Estado operacional actual (fonte de verdade) |
| [**ROADMAP Gatekeeper**](./docs/mds/ROADMAP_ETAPAS_GATEKEEPER.md) | Etapas 0–6 concluídas + pós-roadmap |
| [**Índice docs/**](./docs/README.md) | Catálogo completo MD / HTML / PDF |
| [**AGENTS.md**](./AGENTS.md) | Contexto para IA e protocolo de ambiente partilhado |

---

## Testes

```bash
# Unitários (API)
docker exec infra-api-1 npm test

# E2E Playwright (stack em :8088)
cd e2e && npx playwright test
```

---

## Licença e contacto

Repositório: [github.com/wesleyspo/TabGis](https://github.com/wesleyspo/TabGis)  
POC de demonstração orientada a utilities brasileiras (landbase RMSP / GeoSampa).

> **Ambiente partilhado:** nunca reiniciar Docker/DB sem validar uso activo e autorização explícita — ver `AGENTS.md`.
