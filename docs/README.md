# TabGis — Documentação (home)

Índice central da documentação em Markdown. A **fonte canónica** de texto está em [`mds/`](./mds/). O espelho **HTML** com a mesma árvore de ficheiros (nome base idêntico, extensão `.html`) está em [`html/`](./html/). Os **PDF** homólogos (sempre gerados a partir dos MD) estão em [`pdfs/`](./pdfs/).

| Árvore | Conteúdo |
|--------|----------|
| [`mds/`](./mds/) | Todos os `.md` autoriais (única origem de verdade textual). |
| [`html/`](./html/) | Hub [`html/index.html`](./html/index.html) + `*.html` gerados por [Pandoc](https://pandoc.org/) a partir de `mds/*.md`. Diagrama HTML legado: [`html/Database_Structure_Context.diagram-legacy.html`](./html/Database_Structure_Context.diagram-legacy.html). |
| [`pdfs/`](./pdfs/) | `*.pdf` homólogos (Docker `pandoc/extra` ou LaTeX local). |

**Build (HTML + PDF + artefacto GitHub Pages):** [`../scripts/docs/build-pages-site.sh`](../scripts/docs/build-pages-site.sh) · [`.github/workflows/pages.yml`](../.github/workflows/pages.yml)

> **Nota de URL (GitHub Pages):** o artefacto `_site/` publica as páginas HTML na **raiz** do site (ex.: `/CONTEXT_STATE.html`). Ligações antigas do tipo `/docs/NOME.html` deixam de ser válidas após esta reorganização.

---

## Portfólio e propaganda

| Documento | Conteúdo |
|-----------|----------|
| [**README na raiz**](../README.md) | Vitrine GitHub: hero, galeria de prints, stack, arranque |
| [MANUAL_UTILIZACAO.md](./mds/MANUAL_UTILIZACAO.md) | **Manual do operador** (OMS, Camadas, mapa, ESQ, fluxos tipicos) |
| [PORTFOLIO_SHOWCASE.md](./mds/PORTFOLIO_SHOWCASE.md) | Narrativa completa módulo a módulo + capturas em `docs/assets/portfolio/` |
| [GETTING_STARTED.md](./mds/GETTING_STARTED.md) | Clone → Docker → UI no **IP do servidor** (notebook ≠ localhost) |
| Prints PNG | [`assets/portfolio/`](./assets/portfolio/) — regenerar com `e2e/capture-portfolio.mjs` |

## Arranque rápido

| Documento | Conteúdo |
|-----------|----------|
| [GETTING_STARTED.md](./mds/GETTING_STARTED.md) | **Primeiro contacto** com o repositório e a POC |
| [CONTEXT_STATE.md](./mds/CONTEXT_STATE.md) | Estado da stack, portas, SQL, frontend, API — **fonte operacional** |
| [ROADMAP_ETAPAS_GATEKEEPER.md](./mds/ROADMAP_ETAPAS_GATEKEEPER.md) | **Plano Diretor em Etapas (Etapa 0 a 6)** com travas Gatekeeper (impede pulo de etapas) |
| [FRAMEWORK_DIAGRAMAS_UNIFILARES.md](./mds/FRAMEWORK_DIAGRAMAS_UNIFILARES.md) | **Entregável Principal:** Especificação funcional e técnica do Framework Didático de Diagramas de Rede e Unifilares (Multi-Utilities + Contingência Smallworld/Oracle/SCADA) |
| [CONTINGENCY_SMALLWORLD_ORACLE_SCADA.md](./mds/CONTINGENCY_SMALLWORLD_ORACLE_SCADA.md) | **Ponte Legado & SCADA (Etapa 5):** Mapeamento Smallworld GE (EO/Water/Gas/PNI), Oracle Spatial (`SDO_GEOMETRY`) e adaptador SCADA DNP3/ICCP/IEC 61850 |
| [AI_CONTEXT_AND_AGENTS.md](./mds/AI_CONTEXT_AND_AGENTS.md) | Arquitetura de contexto otimizado para IA, os 6 agentes especialistas nomeados e protocolo de ambiente compartilhado |
| [DEPLOY.md](./mds/DEPLOY.md) | Deploy Docker Compose, ordem de migrações |
| [Escopo_Projeto_TabGis.md](./mds/Escopo_Projeto_TabGis.md) | Visão de produto e roadmap |

---

## Arquitectura e dados

| Documento | Conteúdo |
|-----------|----------|
| [API_SYSTEM_FUNCTIONAL_TECHNICAL.md](./mds/API_SYSTEM_FUNCTIONAL_TECHNICAL.md) | **Doc mestra:** API HTTP + tabelas de persistência (ordens, rede, topologia, equipas, calendários, clima) + contrato de cadastro estável |
| [ARCHITECTURE_BPMN.md](./mds/ARCHITECTURE_BPMN.md) | Diagrama de colaboração (estilo BPMN) — módulos, GitHub, PostGIS, GeoServer, GeoSampa, Mongo (pendente), deploy |
| [MODULE_TRACE.md](./mds/MODULE_TRACE.md) | Motor Trace (Trilha): caminho origem→destino com LCA, chaves pai/filho e precedência |
| [EVENTS_ARCHITECTURE.md](./mds/EVENTS_ARCHITECTURE.md) | Schema `events`, API, exportação |
| [TOPOLOGY_NATIVE_POSTGIS.md](./mds/TOPOLOGY_NATIVE_POSTGIS.md) | Topologia PostGIS nativa, `gis.network_span`, API |
| [MILESTONES.md](./mds/MILESTONES.md) | Marcos M1–M6 (entregas, testes, docs) |
| [OPERATIONS_MWM.md](./mds/OPERATIONS_MWM.md) | MWM: equipas, rotas 48h, deslocamentos, API |
| [Database_Structure_Context.md](./mds/Database_Structure_Context.md) | Modelo de dados utilities (tabelas e FK) |

---

## Regionalização e mapas

| Documento | Conteúdo |
|-----------|----------|
| [REGIONALIZATION.md](./mds/REGIONALIZATION.md) | Tabela de idiomas, `config.translation`, chaves UI e glossário |
| [MAPS_AND_SOURCES.md](./mds/MAPS_AND_SOURCES.md) | Mapas offline (referência de dados), origens (IBGE, OSM, GeoSampa, satélite), actualização |

---

## Runbooks e pipelines

| Documento | Conteúdo |
|-----------|----------|
| [RUNBOOK_BASEMAP_SP_ESTADO.md](./mds/RUNBOOK_BASEMAP_SP_ESTADO.md) | Landbase SP estado (IBGE + OSM) |
| [RUNBOOK_BASEMAP_SP.md](./mds/RUNBOOK_BASEMAP_SP.md) | Landbase SP Centro (legado) |
| [GeoSampa_offline_operacao.md](./mds/GeoSampa_offline_operacao.md) | GeoSampa MBTiles — operação |
| [GeoSampa_offline_tecnico.md](./mds/GeoSampa_offline_tecnico.md) | GeoSampa MBTiles — técnico |

---

## Operação, CI e legado

| Documento | Conteúdo |
|-----------|----------|
| [AUTONOMY_RUNBOOK.md](./mds/AUTONOMY_RUNBOOK.md) | Scripts de autonomia |
| [AUTONOMOUS_EXECUTION_PLAN_10H.md](./mds/AUTONOMOUS_EXECUTION_PLAN_10H.md) | Plano de execução longa |
| [DEPLOY_POC.md](./mds/DEPLOY_POC.md) | Deploy POC / troubleshooting estendido |
| [Escopo_Projeto_GeoUtil.md](./mds/Escopo_Projeto_GeoUtil.md) | Escopo histórico académico |

---

## Artefactos gráficos

| Ficheiro | Conteúdo |
|----------|----------|
| [TabGis.drawio](./mds/TabGis.drawio) | Diagrama editável (draw.io) |

---

## Paridade MD / HTML / PDF

- **Markdown:** apenas em `docs/mds/`.
- **HTML:** `docs/html/` — mesmo conjunto de ficheiros-base que `mds/` (mais `index.html`, `assets/site.css`, legado do diagrama).
- **PDF:** `docs/pdfs/` — um PDF por cada `mds/*.md` (excepto se a geração falhar por falta de Docker/LaTeX).
- **Sem Pandoc no host:** o script usa Docker `pandoc/core:3.1` para HTML; PDF usa `pandoc/extra:3.1`.

## Atalhos na raiz de `docs/` (compatibilidade)

Algumas ferramentas e regras de IDE continuam a apontar para caminhos antigos. Mantêm-se **symlinks** na raiz de `docs/`:

| Atalho | Destino |
|--------|---------|
| [`CONTEXT_STATE.md`](./CONTEXT_STATE.md) | `mds/CONTEXT_STATE.md` |
| [`Escopo_Projeto_TabGis.md`](./Escopo_Projeto_TabGis.md) | `mds/Escopo_Projeto_TabGis.md` |
| [`Escopo_Projeto_GeoUtil.md`](./Escopo_Projeto_GeoUtil.md) | `mds/Escopo_Projeto_GeoUtil.md` |
