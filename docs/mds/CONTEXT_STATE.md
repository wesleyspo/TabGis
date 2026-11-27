# PROJECT CONTEXT STATE — TabGis (Para uso com IA)

> **Leitura obrigatória antes de qualquer sessão de desenvolvimento.**
> Este ficheiro é a fonte de verdade do estado operacional do TabGis.
> Actualize-o sempre que um componente mudar de estado.

**Última actualização de retoma:** 2026-11-27 — **Manual: unifilar detalhado + satélite online/offline com fotos.**

---

## Governança IA, Ambiente Compartilhado e Gatekeeper (Novo — 2026-11-12)

| Artefacto | Caminho | Papel |
|-----------|---------|-------|
| **Contexto IA Always-On** | [`AGENTS.md`](../../AGENTS.md) / [`GEMINI.md`](../../GEMINI.md) / [`.cursorrules`](../../.cursorrules) | Regras globais, protocolo de ambiente compartilhado (proibido reiniciar servidor/banco sem validar uso e pedir permissão), time de 6 agentes especialistas (`ana-funcional`, `carlos-web-diagramas`, `pedro-postgis`, `ines-infra`, `tiago-tester`, `helena-scada-gis`) e bloqueio anti-pulo de etapas. |
| **Framework de Diagramas e Unifilares** | [`docs/mds/FRAMEWORK_DIAGRAMAS_UNIFILARES.md`](./FRAMEWORK_DIAGRAMAS_UNIFILARES.md) | Especificação funcional e técnica do **principal entregável**: diagramas de rede e unifilares didáticos para humanos, estados `status_0..3` vs `normal_status_0..3`, chaves NA de socorro, integração Smallworld GE / Oracle / SCADA e matriz multi-utilities (Energia, Água, Gás, Telecom). |
| **Roadmap em Etapas (Gatekeeper)** | [`docs/mds/ROADMAP_ETAPAS_GATEKEEPER.md`](./ROADMAP_ETAPAS_GATEKEEPER.md) | Plano estruturado da **Etapa 0 à Etapa 6** com travas obrigatórias que impedem saltar etapas sem concluir e testar as dependências anteriores. |
| **Guia de Agentes e IA** | [`docs/mds/AI_CONTEXT_AND_AGENTS.md`](./AI_CONTEXT_AND_AGENTS.md) | Arquitetura de contexto em 3 camadas, skills em `.agents/skills/` e protocolo de coexistência multi-IA no `homeserver`. |

---

## Retoma — onde paramos

| Item | Estado |
|------|--------|
| **Último marco commitado** | **M5b** — rotas encaixadas em vias OSM + marcadores OMS (triângulo + «!») |
| **Versão Git** | `v0.1.0-24-g51f0376` — branch `main` (push origin/main) |
| **Stack Docker** | Assumida operacional em `homeserver:8088` (`infra/docker-compose.yml`) |
| **Trabalho local** | Massa densa `MV_D1_*`/`MV_D2_*` (100+100) + 4 NA; vistas `mv_dense_circuito_norte/sul`; WO religadas |
| **Contagens GIS (aprox.)** | ~680 equipamentos · ~265 spans · consumidores+MD · 8 vistas schematic |
| **Próximo foco sugerido** | `autorizo recreate da API` p/ `--watch`; `vendor-leaflet.sh` quando DNS voltar |

### Entregas recentes (sessão 2026-11-27 — Unifilar + mapas online/offline)

- Manual §7 unifilar expandido (modos, legenda, montante/foco/jusante, SLD).
- Prints satélite **online Esri** (`22`/`23`) vs **offline MBTiles** (`20`/`21`) + GeoSampa (`24`); ESQ detalhe (`25`–`28`); `e2e/capture-basemap-compare.mjs`.

### Entregas recentes (sessão 2026-11-27 — Manual + prints OMS/Camadas)

- [`MANUAL_UTILIZACAO.md`](./MANUAL_UTILIZACAO.md): guia do operador (sessão, Camadas, OMS, MWM, ESQ, fluxos).
- Recaptura portfolio: satélite+rede (`13`/`14`), ordem seleccionada+marcadores (`17`), grelha superior (`15c`); script `e2e/capture-portfolio.mjs` + `window.__tabgisMap`.

### Entregas recentes (sessão 2026-11-27 — Docs portfólio / propaganda)

- README raiz com galeria; `docs/mds/PORTFOLIO_SHOWCASE.md` + `GETTING_STARTED.md` (acesso via **IP do servidor**, não localhost do notebook).
- Capturas PNG em `docs/assets/portfolio/` geradas com `e2e/capture-portfolio.mjs` (`TABGIS_BASE_URL=http://192.168.0.100:8088`).
- Índice `docs/README.md` actualizado (secção Portfólio).

### Entregas recentes (sessão 2026-11-27 — Limpar filtros UX)

- Botão **Limpar** (OMS/MWM): override `.mock-btn.oms-filter__clear` (cursor pointer por cima de `.mock-btn`); hover/focus destacam; clique pede confirmação (`UI_OP_FILTER_CLEAR_CONFIRM`); i18n `54_`.

### Entregas recentes (sessão 2026-11-27 — OMS multi-select + Chamadas)

- Filtros **Org / Base / Estado / Tipo** (OMS) e **Org / Tipo / Estado / Zona / Skill** (MWM) em **multi-selecção** (checkboxes em dropdown).
- Subnav OMS **Ordens | Chamadas**: grelha de gestão sobre `operations.work_order_complaint` via `GET /api/oms/calls` (canónico `oms.call` existe no schema, **0** linhas; POC activa = **13** reclamações).
- i18n `53_oms_calls_multiselect_i18n.sql` (aplicado). **Pendente:** recreate API (`autorizo recreate da API`) para o processo Node carregar a rota `/api/oms/calls` (ficheiro já montado; contentor ainda sem `--watch`).

### Entregas recentes (sessão 2026-11-27 — OMS filtros + tabs topbar)

- Tabs **OMS · MWM · …** na topbar **só com Operação aberta** (`hidden` + sync); filtros **por ecrã**: OMS (Org/Início/Prio/Base/Estado/Tipo) e MWM (Org/Tipo/Estado/Zona/Skill); restantes guias sem filtros.
- i18n `52_`.

### Entregas recentes (sessão 2026-11-27 — OMS mapa selecção + marcadores)

- Clique **Mapa** / linha: selecção limpa (1 seta + anel amarelo); OS no mesmo ponto são **separadas** (offset circular) para não empilhar ▲.
- Triângulo OMS **▲** (~+20%); **vermelho** = interrupção; **verde** = com energia; **Nº** abaixo; demais OS atenuadas quando há selecção.
- i18n `51_oms_map_marker_i18n.sql`.

### Entregas recentes (sessão 2026-11-27 — OMS Grid v2)

- Motor `frontend/omsGridColumns.js`: prioridade/visibilidade em `localStorage`, cabimento por largura (`ResizeObserver`), menu de contexto no cabeçalho.
- Colunas pinadas **Mapa** + **Código**; **Folha** só se couber (duplo-clique continua a abrir a folha).
- Ícones: **telefone vermelho** = reclamações/chamadas; **telefonista (headset)** = callback humano; silhueta = clientes; bandeira = prioridade.
- i18n `infra/sql/50_oms_grid_columns_i18n.sql` (aplicado).

### Entregas recentes (sessão 2026-11-26 — SLD v3.12.1 contingência Leaflet + legend)

- Bridge `frontend/vendor/leaflet-offline-bridge.js` após CDN (Operação/ESQ sem unpkg); E2E usa o mesmo ficheiro.
- Legenda SLD por domínio (água/gás/telecom/energia); domain smoke asserts glyphs + legend.
- Script `infra/scripts/vendor-leaflet.sh` (pendente DNS); módulo **v3.12.1**; E2E **10/10 PASS**.

### Entregas recentes (sessão 2026-11-26 — SLD v3.12 glyphs + OMS ESQ E2E + watch)

- Glyphs dedicados OLT / ERP / CTO + fontes ETA / City Gate (`symbols.js`); kinds primários multi-utility; i18n `49_`.
- `TabGisActivateOperacaoTab` abre painel + guia; tab-bar scroll horizontal; TDZ `esqLastDetail` corrigido.
- E2E OMS ESQ + «Ir para o Mapa» (`sld_golden_rule`) com stub Leaflet offline (`e2e/helpers/leafletOfflineStub.js`) quando unpkg falha por DNS.
- Compose API: `command: [node --watch server.js]` + `infra/scripts/reload-api-light.sh` (recreate ainda pendente de autorização).
- Módulo **v3.12.0**; E2E SLD **10/10 PASS**.

### Entregas recentes (sessão 2026-11-26 — API recreate + volumes)

- Recreate autorizado `infra-api-1`: mounts ro `backend/server.js` + `backend/lib` activos; MD5 host=contentor; VIP 36 + `Hospital POC-VIP`; unit enrich 6/6.
- Nota: alteração em ficheiros montados ainda exige **reload do processo Node** (require cache); já não precisa de `docker cp`.

### Entregas recentes (sessão 2026-11-26 — SLD v3.11 geo + multi-utility QA + CI)

- Regra de ouro no harness/OMS: `bindGeoGoldenRule` + `png-geo-bar` / «Ir para o Mapa»; E2E `sld_golden_rule.spec.ts`.
- Kinds multi-utility (`valve`/`regulator`/`cto`/`splitter`/`splice`); asserts smoke por domínio; i18n `48_`.
- `voltage_kv` nos feeders bay (`47_`); compose API com bind mounts `server.js`+`lib`.
- CI GitHub: job `sld-e2e` (compose + Playwright 3 specs); módulo **v3.11.0**; E2E **9/9 PASS**.

### Entregas recentes (sessão 2026-11-26 — SLD v3.10 bay cells + domain smoke)

- Células de bay (`.png-bay-cell` / `--active`) por saída AL + kV; i18n `46_`.
- E2E `sld_domain_smoke.spec.ts` (water/gas/telecom demos + bay cells); electric 3 specs; **7/7 PASS**.
- SQL `45_vip_canonical_names.sql` → tip `VIP N · Hospital POC-VIP`; módulo **v3.10.0**.

### Entregas recentes (sessão 2026-11-26 — domain-qa-testers + VIP samples)

- Skill [`.agents/skills/domain-qa-testers/`](../../.agents/skills/domain-qa-testers/SKILL.md): personas `qa-electric` / `qa-water` / `qa-gas` / `qa-telecom` + `test-matrix.md`; registado em `AI_CONTEXT_AND_AGENTS.md`.
- Reload autorizado `infra-api-1`: `critical_sample_names` live (ex. SE Norte VIP 36 + amostras Hospital…).
- Bay hops só DJ/RL (v3.9.1); CH/LOTO fora da cadeia bay.

### Entregas recentes (sessão 2026-11-26 — SLD v3.9 bay chain / VIP tip)

- Bay SE: cadeia feeder→DJ/RL (`collectBayExitChain`, tier `bay-hop`); promote via overlay HTML `.png-bay-actions`.
- Tooltip VIP (`data-tip-vip` + `UI_PNG_TIP_VIP`); rollup `critical_sample_names`; SQL `44_sld_vip_tip_i18n.sql`.
- Módulo **v3.9.0** → **v3.9.1**.

### Entregas recentes (sessão 2026-11-26 — SLD v3.8.2 bay promote / VIP live)

- Reload autorizado `infra-api-1`: VIP rollup live (`mv_dense_circuito_norte` SE = **36** críticos).
- Bay multi-feeder em `mv_real_se_centro` (AL-Leste/Oeste/Centro): marcador seleccionado + «Usar como tronco» nas saídas; harness com re-render/`data-png-preferred`.
- E2E `sld_energy_dense` **3/3 PASS** (Docker Playwright 1.59.1); módulo **v3.8.2**.

### Entregas recentes (sessão 2026-11-26 — SLD v3.8 bay / VIP / harness)

- Faixa bay SE (`bayBus`/`bayExits`, toggle toolbar); SQL `43_consumer_critical_vip.sql` (`is_critical`, 36 POC-MD VIP); rollup `total_critical_consumers_downstream`; chips/badge VIP cadastral; harness `/sld-harness.html`; E2E 3 estados + screenshots; módulo **v3.8.0**.

### Entregas recentes (sessão 2026-11-26 — SLD v3.7 promover tronco / VIP-OS)

- `preferredSpineNodeId` + botão «Usar como tronco» / «Restaurar tronco automático»; `buildPrimarySpine(preferId)`.
- Chips com `OS`/★ (ordens abertas / carga ≥20); badge OS em secundário expandido; SQL `42_sld_promote_spine_i18n.sql`; E2E `sld_energy_dense` cobre promote/scroll/bay/tie; módulo **v3.7.0**.

### Entregas recentes (sessão 2026-11-26 — SLD v3.6 NA peer / forks / âncora)

- SQL idempotente `infra/sql/41_tie_peer_feeder_props.sql` (`tie_local_feeder`/`tie_peer_feeder` nos nós NA das vistas densas) + i18n `UI_PNG_TIE_PANEL` / `UI_PNG_FORK_SPINE`.
- Painel NA usa metadado canónico; mini-spine `fork-spine` (até 3 hops + trilho); `PNG.scrollToFocusOrAlert` no bind da toolbar; E2E `sld_energy_dense.spec.ts`; módulo **v3.6.0**.

### Entregas recentes (sessão 2026-11-26 — SLD v3.5 visual P1)

- Degraus entre ramais (`bayGapY` + `png-bay-marker`); halo/badge **LOTO**/**ABERTO**; chips agregam hold/open/abnormal; painel `png-tie-panel` (origem↔destino); semantic zoom da spine; módulo **v3.5.0**.

### Entregas recentes (sessão 2026-11-26 — Recomendações especialistas longas)

- Skill `energy-unifilar-sld-specialist`: fecho deixa de aceitar one-liners; formato 3–6 itens com parágrafo (problema / IEC-COI / código / aceite).
- Novo [`recommendations-backlog.md`](../../.agents/skills/energy-unifilar-sld-specialist/recommendations-backlog.md) (degraus de ramal, halo LOTO, chips com risco, painel NA, escala da spine, Playwright, bay SE).

### Entregas recentes (sessão 2026-11-26 — SLD v3.4 visualização)

- **Spine:** em bifurcação continua pelo filho primário com maior profundidade eléctrica (`pickSpineContinuation`).
- **Layout:** ramais expandidos abaixo do nó (reflow Y) — sem sobrepor o tronco; coluna lateral mais afastada; forks fora da spine anotados.
- **Render:** trilho vertical do alimentador; labels A–D/clientes só em foco, anomalia, LOTO, SE ou DJ (resto no tooltip); módulo **v3.4.0**.

### Entregas recentes (sessão 2026-11-26 — Skill especialista Unifilar Energia)

- **Novo skill** [`.agents/skills/energy-unifilar-sld-specialist/`](../../.agents/skills/energy-unifilar-sld-specialist/SKILL.md): leis L1–L10 (fluxo, primário/secundário, zero setas/diagonais NA, IEC OSS, regra de ouro geo), referência de pesquisa SLD, checklist visual, `TRAINING.md` exaustivo, scripts `visual_qa_sld.py` / `.mjs` (estático + PostGIS read-only).
- **QA treino:** `mv_dense_circuito_norte/sul` → **PASS** (105 nós; primary=21 secondary=84; spine=17; 4 NA/`tie_open`; sem markers no `route.js`).
- Fecho de entrega **obriga** bloco «Recomendações de melhoria» P0/P1/P2.
- Ligado a `unifilar-diagram-framework` e `AI_CONTEXT_AND_AGENTS.md` (Camada 2).

### Entregas recentes (sessão 2026-11-26 — SLD v3.3 camadas / progressive disclosure)

- Unifilar deixou de desenhar os ~105 nós de uma vez (poluição). Agora: **tronco primário** (SE→DJ→RL→CH) + chips `▸ N ramais · M eq`; secundários (CH→FU→TR) só ao expandir; NA opcional; routing vertical sem setas/diagonais. Refs: hierarchy-focused SLD + progressive disclosure. Módulo **v3.3.0** (`classify.js`, i18n `40_`).

### Entregas recentes (sessão 2026-11-26 — Massa densa 2×100 + Unifilar IEC v3.1)

- **`infra/sql/39_dense_mv_two_circuits_100.sql`:** SE partilhada + **AL-Norte-Dense** / **AL-Sul-Dense** (~100 eq cada: DJ, RL, CH, FU, TR + derivações); **4 chaves NA** (`MV_DNA_*`); spans `NET_MD_*` encaixados em vias; consumidores POC-MD; vistas `mv_dense_circuito_norte` / `_sul` (~105 nós); **400 ordens** com `equipment_code`/`feeder_code`/`focus_*` ao longo dos trafos densos.

### Entregas recentes (sessão 2026-11-26 — Unifilar SLD profissional IEC v3.1)

- **`frontend/modules/primary-network-graph/symbols.js`:** glyphs OSS inspirados em IEC 60617 (disjuntor ×, seccionador aberto/fechado, religador R+arco, fusível, trafo 2 círculos, fonte SE, alimentador, NA, LOTO).
- **Layout:** tronco montante → foco → barramento → **filhos directos** com cadeia vertical ≤3 hops (ex. CH→FU→TR); evita «sopa» de todos os descendentes.
- **UI:** legenda de símbolos, etiquetas Tipo/Nome/Clientes/A–D, tooltip com Tipo (`38_primary_graph_iec_symbols_i18n.sql`).
- **Docs:** `MODULE_PRIMARY_NETWORK_GRAPH.md` v3.1.0; Gatekeeper pós-roadmap actualizado.

### Entregas recentes (sessão 2026-11-12 — Refinamento Interativo: Grafo da Rede Primária, Caminho de Rede & Interligação Total)

- **Renomeação e Vínculo Direto (`31_caminho_de_rede_and_detail_i18n.sql`, `frontend/index.html`, `frontend/main.js`):**
  - Substituído `"Árvore"` por **`"Caminho de rede"`** (`UI_OP_ESQ_MODE_TRACE`, `UI_OP_ESQ_MODE_TREE`, `UI_OP_ESQ_TREE_TITLE`) e `"Vista esquemática"` por **`"Circuito"`** (`UI_OP_ESQ_SELECT_VIEW`), vinculando diretamente o painel **Caminho de rede** ao seletor **Circuito**.
  - Atualizados os textos do painel de detalhes (`#oper-detail-pane` / `UI_OP_DETAIL_TITLE` e `UI_OP_DETAIL_EMPTY`) substituindo o placeholder estático `"Ordem: identificador"` / `"Seleccione uma ordem..."`.
- **Grafo Interativo da Rede Primária (SVG) + Trecho Montante/Jusante + Árvore Completa do Circuito (`frontend/main.js`, `frontend/styles.css`):**
  - Criado `renderPrimaryNetworkSvgGraph` (grafo SVG direcionado interativo com nós clicáveis e arestas coloridas por papel: Montante em azul, Selecionado em verde, Jusante em âmbar e Chaves NA de Fronteira em roxo tracejado).
  - Criado `computeCircuitSegmentUpstreamDownstream` + `buildCircuitAndGraphDetailSectionHtml`, exibindo no `#oper-detail-pane`: (1) **Grafo da Rede Primária**, (2) **Trecho do Circuito** separando **A Montante (Pais até a Fonte)**, **Equipamento Selecionado** e **A Jusante (Filhos Alimentados)**, (3) **Chaves NA de Fronteira / Socorro**, e (4) **Árvore Completa do Circuito (Pais, Filhos e Fronteira NA)**.
  - Interligação total (`selectCircuitNodeEverywhere` + `renderSchematicCircuitOnMap`): clicar em um equipamento no **ESQ / Caminho de rede**, no **Grafo SVG**, na **Árvore**, em uma **Ordem OMS** ou no **Mapa Leaflet** sincroniza todas as telas simultaneamente.

### Entregas recentes (sessão 2026-11-12 — Etapas 0 a 6 concluídas — 100% do Roadmap)

- **Governança IA & Agentes (`AGENTS.md`, `GEMINI.md`, `.cursorrules`, `.agents/skills/`):** Contexto otimizado em 3 camadas, protocolo inviolável de ambiente compartilhado (proibido reiniciar servidor/banco sem validar uso e pedir permissão), 6 agentes especialistas nomeados (`ana-funcional`, `carlos-web-diagramas`, `pedro-postgis`, `ines-infra`, `tiago-tester`, `helena-scada-gis`) e trava Stage-Gatekeeper (`ROADMAP_ETAPAS_GATEKEEPER.md`).
- **Especificação do Framework Unifilar (`FRAMEWORK_DIAGRAMAS_UNIFILARES.md`):** Documentação funcional e técnica completa do entregável principal (7 leis visuais didáticas, integração de contingência Smallworld GE / Oracle / SCADA e matriz multi-utilities Energia/Água/Gás/Telecom).
- **Etapa 1 — Núcleo Conectivo GIS & Estados Operacionais (`29_gis_unifilar_operational_metadata.sql` + `enrichOperationalState.js`):** Catálogos `ref.equipment_type` (Religador, Disjuntor, Chave NF, Chave NA de Socorro, Fusível) e `ref.monitoring_status` (Tag de Bloqueio SCADA / LOTO); massa de rede enriquecida com Religador NF (`RL-Leste-201`), Chave NA de Socorro (`CH-NA-Socorro-01`) e Chave Anormalmente Aberta com Bloqueio SCADA (`CH-Oeste-305`); enriquecimento automático de `operational_state` e `downstream_rollup` em `/api/schematic/views/:id`, `/api/schematic/hierarchy`, `/api/trace/path` e `/api/equipment/:id`.
- **Etapa 2 (Entregável Principal) & Etapa 3 — Framework Didático de Diagramas de Rede e Unifilares + Simulador de Manobras/Isolamento (`buildDidacticLayout.js`, `frontend/main.js`, `frontend/styles.css`, `frontend/index.html`):**
  - Três modos integrados na aba **ESQ**: **Trilha** (`trace`), **Unifilar em Escada** (`ladder`) e **Ramos / Galhos Ortogonais** (`branches` separando Fonte/SE, Ramal Leste, Ramal Oeste e Fronteira de Socorro NA).
  - Selos operacionais didáticos (`NF · ENERGIZADO`, `NA · SOCORRO`, `⚠️ FORA DO NORMAL (B)`, `🔒 BLOQUEIO SCADA / LOTO`, `⚡ JUSANTE AFETADO`), pílulas de fase `A/B/C` (`F` fechada vs `A` aberta) e filtro rápido «Destacar anomalias / LOTO».
  - **Regra de Ouro Bidirecional 2.0:** «Ir para o Mapa» em qualquer nó/hop do diagrama e botão «Ver no Unifilar» na ficha de equipamento da Ordem OMS, abrindo a guia ESQ e destacando o ativo no inspector.
  - **Simulador de Manobras & Trava LOTO (`PATCH /api/equipment/:id/state` + `#esq-node-inspector`):** Permite abrir/fechar chaves, restaurar estado normal, aplicar/retirar Bloqueio SCADA (LOTO) com trava HTTP `409 HOLD_TAG_LOCKED` e Assistente de Isolamento & Socorro.
- **Etapa 4 — Convergência Operacional OMS + MWM + DMS + IND + SMT + AUD:**
  - Eliminação dos placeholders estáticos nas abas **DMS** (`loadDmsLivePanel`), **IND** (`loadIndLivePanel` com cálculo de CHI, clientes afetados, equipes ativas e anomalias/LOTO), **SMT** (`loadSmtLivePanel` com grandezas polimórficas por setor) e **AUD** (exibindo tanto `audit.operations_row_archive` quanto o diário imutável `events.event`).
  - Exibição de badges da equipe MWM atribuída (`🚐 EQ-...`) diretamente nos cartões de nós do diagrama unifilar quando há Ordem OMS ativa.
- **Etapa 5 — Integração de Contingência Smallworld GE / Oracle Spatial & SCADA (`importExternalNetwork.js`, `CONTINGENCY_SMALLWORLD_ORACLE_SCADA.md`):**
  - Mapeador canônico de classes Smallworld (`eo_*`, `ws_*`, `gd_*`, `mit_*`) e conversor `SDO_GEOMETRY` (`2001` Ponto / `2002` Linha) do Oracle Spatial.
  - Endpoints `POST /api/contingency/import-network` (com suporte a `dry_run=true`) e `POST /api/scada/telemetry-event`.
- **Etapa 6 — Expansão Multi-Utilities Água, Gás e Telecom (`30_multi_utility_views_water_gas_telecom.sql`):**
  - Vistas esquemáticas completas e equipamentos GIS semeados para **Água (`demo_water_adutora`, `L/s · mca`)**, **Gás (`demo_gas_citygate`, `Nm³/h · bar`)** e **Telecom FTTH (`demo_telecom_ftth`, `dBm · dB`)**, além do seletor de setor `#esq-domain-filter` na barra de ferramentas do ESQ.
  - **65 testes unitários verdes (`0 fail`)** em `backend/lib/**/*.test.js`.

### Entregas recentes (sessão 2026-09-05)

- **Trace (Trilha):** módulo independente `backend/lib/trace` + `GET /api/trace/path?from=&to=` (keys, hops com pai/filho, precedência, dependencies); UI ESQ modo Trilha; doc `MODULE_TRACE.md`; i18n `28_trace_module_i18n.sql`.
- **ESQ:** modo Unifilar mantido; modo Árvore substituído na UI pela Trilha (API `/hierarchy` permanece).

### Entregas recentes (sessão 2026-09-04)

- **Logística (MWM):** funções `landbase.route_line_snapped_to_vias` e seed `24` — rotas de equipa seguem `landbase.vias_alvo_sp` (sem linhas rectas).
- **Mapa:** vias WMS com `maxZoom` alinhado, pane `roads`, SLD com contornos escuros sobre satélite; marcadores OMS em triângulo com «!».
- **API logística:** `PATCH /api/mwm/displacements/:id`, `PATCH /api/teams/:id` (última posição + status).
- **Routing (L1):** decisão documentada — pgRouting preferido vs OSRM/Valhalla; runbook em `OPERATIONS_MWM.md` §6.
- **E3:** `GET /api/work-orders/:id/links` + seed `26` (equipment_code → gis.equipment → consumidores); detalhe OMS enriquecido.
- **D3:** refresh grelha OMS + overlay MWM após guardar folha.

---

## Direcção estratégica — Fase 2 (prioridade de produto)

A partir da retoma, a base do TabGis organiza-se em **quatro pilares**. O basemap (landbase, GeoServer, satélite) mantém-se como infraestrutura; o **valor operacional** concentra-se abaixo.

| Pilar | Significado no TabGis | Já existe (base) | Próximo foco |
|-------|----------------------|------------------|--------------|
| **Logística** | Deslocamentos, rotas temporais, equipas em campo, encadeamento ordem↔equipa↔via | `operations.team`, `team_route`, `team_order_displacement`; APIs `/api/mwm/*`; snap em vias (`25`+`24`); rotas demo | Routing real (pgRouting ou serviço dedicado); actualização de posição; janelas temporais configuráveis; UI MWM unificada com mapa |
| **Detalhes das entidades** | Ficha completa e canónica por objecto de domínio (ordem, equipa, equipamento, consumidor, nó esquemático) | Folha OMS (`work_order` + tarefas/reclamações); `ref.*`; `gis.equipment` / `gis.consumer`; PATCH esquemático; GetFeatureInfo | Painéis de detalhe consistentes (mesmo padrão OMS→MWM→GIS); APIs `GET` por entidade; ligações explícitas entidade↔geometria↔evento |
| **Dinamismo** | Parâmetros, tipos e comportamento alteráveis sem redeploy; eventos propagáveis | `config.parameter`, `config.translation`, `PUT /api/ref/types`; diário `events.event` + export; Open-Meteo TMP | Sink/webhook de eventos; refresh UI pós-mutação; integração BOTs / Ollama (decisão); reduzir mocks (DMS/IND/SMT) ou ligar a dados reais |
| **Auditoria** | Nada crítico se perde; tudo rastreável antes de DELETE e em mutações | `audit.operations_row_archive` (triggers); `audit.domain_event`; aba **AUD**; `GET /api/events` + export Mongo-shape | AUD operacional (filtros, ligação ordem↔arquivo); correlacionar `events.*` com `domain_event`; cobertura audit em `gis.*` / MWM writes |

> **Regra de ouro (mantida):** esquemático estático/sequencial com **«Ir para o Mapa»**; utilities genérico (não só electricidade); stack open source.

---

## Dívida técnica — normalização pendente

Trabalho de **limpeza e normalização** a executar antes ou em paralelo às features da Fase 2:

| Área | Problema | Acção recomendada |
|------|----------|-------------------|
| **Git** | Commits locais M5b + L2/L4; push `origin/main` | Commit M5b + push quando estável |
| **Documentação** | Duplicatas `docs/` vs `docs/mds/`; HTML/PDF gerados | Uma fonte: `docs/mds/`; gerar HTML/PDF só via CI/Pages |
| **Compose** | `docker-compose.yml` na raiz (pgRouting/kartoza) vs `infra/docker-compose.yml` | Marcar raiz como experimental no README; runbooks só `infra/` |
| **Schemas** | Sobreposição `operations.*` vs `oms`/`mwm`/`gis`/`ref` | Documentar mapa entidade↔tabela em `Database_Structure_Context.md`; convergir APIs para modelo canónico |
| **UI Operação** | DMS, IND, SMT = placeholders | Remover mock visual ou implementar MVP mínimo ligado a `events`/equipamentos |
| **MongoDB** | Container legado; trilha canónica em Postgres `events` | Manter Mongo opcional; documentar desactivação em deploy mínimo |
| **Routing** | Snap heurístico em vias; pgRouting **decidido** (runbook em OPERATIONS_MWM §6) | Implementar `operations.route_via_pgRouting` + re-seed |
| **Segurança** | `SECURITY_ENFORCE` + header; credenciais dev em compose | Marco M6 quando Fase 2 estabilizar |
| **Testes** | **56 unitários verdes** (`node:test`, incluindo `trace`, `schematic` e `enrichOperationalState`); E2E smoke; sem cobertura MWM POST/PATCH | E2E overlay rotas + sanidade SQL; regressão marcadores OMS; PATCH L2/L4 |

---

## Ambiente de execução

| Componente | Detalhe |
|------------|---------|
| **Servidor de execução** | `homeserver` — Linux (Ubuntu), acesso via SSH |
| **Desenvolvimento** | Cursor IDE com extensão **Remote SSH** (qualquer notebook → `ssh homeserver`) |
| **Repositório** | `/home/wesley/projects/TabGis` no homeserver |
| **Orquestração** | Docker Compose em `infra/docker-compose.yml` |

> **Atenção:** Existe também um `docker-compose.yml` na raiz do repositório (composição experimental com pgRouting/kartoza). **Não** é o alvo dos runbooks actuais — usar sempre `infra/docker-compose.yml`.

---

## Versionamento e código-fonte

| Artefacto | Local / URL |
|-----------|-------------|
| **Repositório Git (remoto)** | `https://github.com/wesleyspo/TabGis.git` |
| **Cópia de trabalho (homeserver)** | `/home/wesley/projects/TabGis` |
| **Release V0 (marco base)** | **v0.1.0** — *tag* anotada Git |
| **Ficheiro de versão** | `VERSION` na raiz (ex.: `0.1.0`) |

O código da aplicação (frontend, `infra/`, `backend/`, SQL, documentação) está versionado neste repositório Git. A linha temporal oficial é o histórico de *commits* em `main`; marcos estáveis assinalam-se com *tags* `vMAJOR.MINOR.PATCH` (SemVer). Dados pesados e artefactos gerados localmente **não** entram no Git — ver `.gitignore` (`data/raw/`, `*.mbtiles`, `*.mbtiles.tmp`, etc.).

Comandos úteis no homeserver:

```bash
git describe --tags --always     # tag actual ou commit abreviado
git tag -l 'v*'                  # listar releases
git show v0.1.0 --no-patch       # nota da tag V0
```

Para publicar alterações no remoto (após `git commit`):

```bash
git push origin main
git push origin v0.1.0           # ou: git push origin --tags
```

---

## Stack Docker — estado actual (todos healthy)

| Container | Imagem | Porta host | Função |
|-----------|--------|-----------|--------|
| `infra-db-1` | `postgis/postgis:15-3.3` | **5433**→5432 (host→container) | PostgreSQL + PostGIS — **evitar mapear 5432:5432** no host se já existir outro PostgreSQL local |
| `infra-geoserver-1` | `oscarfonts/geoserver:latest` | **8080** | WMS / WFS / SLD |
| `infra-tileserver-1` | `maptiler/tileserver-gl:latest` | **8081** | MBTiles raster (satélite local) |
| `infra-web-1` | `nginx:alpine` | **8088** | Frontend + proxy `/geoserver`, `/tiles`, `/api` |
| `infra-api-1` | build `backend/` (Node) | **3000** | API REST (via `:8088/api/`): `GET /api/translations/:lang`; `GET/POST/PATCH /api/users`, `PATCH /api/users/:id/group`; `GET /api/security/groups`, `GET /api/security/privileges`, `GET /api/security/users/:id/effective-access`, `PUT /api/security/groups/:id/privileges`; `GET/PATCH /api/work-orders`; `GET/POST/PATCH` folha e tarefas em `/api/work-orders/:id`…; `GET /api/geocode`, `GET /api/geocode-local`; **`GET`/`PUT /api/ref/types`**; `GET /api/teams`; `GET /api/mwm/demo-routes`, **`GET /api/mwm/team-routes`**, **`GET /api/mwm/displacements`**; `GET /api/oms/work-orders/aggregate`; `GET /api/oms/work-orders`; `GET /api/audit/operations-archive`; **`GET /api/schematic/views`**, **`GET /api/schematic/views/:id`**, **`GET /api/schematic/hierarchy`**, **`PATCH /api/schematic/views/:viewId/nodes/:nodeId`**; **`GET /api/trace/path?from=&to=`** (módulo Trilha — `docs/mds/MODULE_TRACE.md`); **`GET /api/events`**, **`GET /api/events/export`** (cursor `after_id`, opcional `shape=mongo` — ver `docs/mds/EVENTS_ARCHITECTURE.md`); **`GET /api/topology/meta`**, **`GET`/`POST /api/topology/spans`**, **`GET`/`PATCH`/`DELETE /api/topology/spans/:id`**, **`POST /api/topology/maintenance/prune`** (topologia PostGIS nativa com edição transacional e manutenção — ver `docs/mds/TOPOLOGY_NATIVE_POSTGIS.md`). Com **`SECURITY_ENFORCE=1`**: header obrigatório **`X-TabGis-User-Id`** e privilégios por rota (`module.oms`, `module.mwm`, `module.aud`, **`module.esq`**, etc.; catálogo em `security.privilege` via `18_security_groups_privileges.sql`). |
| `infra-mongodb-1` | `mongo:latest` | **27017** | Opcional / legado — trilha de eventos canónica em Postgres (`events`); ver `docs/mds/EVENTS_ARCHITECTURE.md` |

### Portas de acesso (de outro notebook na mesma rede ou via SSH tunnel)

| Serviço | URL directa | Observação |
|---------|-------------|------------|
| **Frontend (recomendado)** | `http://homeserver:8088/` | nginx — same-origin para WMS, WFS, tiles e `/api` |
| GeoServer UI | `http://homeserver:8080/geoserver/web` | Admin directo |
| TileServer | `http://homeserver:8081/` | Acesso directo (diagnóstico) |
| PostGIS | `homeserver:5433` (mapeamento em `infra/docker-compose.yml`) | Só admin / `psql` (porta 5432 é a interna à rede Docker) |
| MongoDB | `homeserver:27017` | Só admin |

### Credenciais de desenvolvimento (trocar em produção)

| Serviço | Utilizador | Password |
|---------|-----------|---------|
| PostGIS | `tabgis_admin` | ver `infra/docker-compose.yml` |
| GeoServer | `admin` | `geoserver` (imagem padrão) |

---

## Dados e schemas

O banco de dados foi estruturado em *schemas* fundamentais para sustentar o comportamento da aplicação em ambiente agnóstico de idioma e localidade:

1. **`landbase`**: Contém todos os dados geográficos e topológicos puros do basemap e da rede (antigo `basemap`). Todas as camadas do GeoServer apontam para cá.
2. **`config`**: Estruturas de parametrização dinâmica (`config.parameter`), traduções globais (`config.translation`) e idiomas suportados (`config.language`: EN, PT, ES, IT).
3. **`security`**: Utilizadores em **`security.users`** (roles `ADMIN`, `CONSULTA`, `OPERACAO`); migração a partir de `security.user` em `01_init_schemas.sql`.
4. **`audit`**: Histórico detalhado gerado por Triggers no PostGIS, gravando alterações em parâmetros (`audit.parameter_history`), sessões de usuário (`audit.login_history`), **arquivo obrigatório antes de `DELETE`** em tabelas operacionais (`audit.operations_row_archive`) e **`audit.domain_event`** (correlação de alterações — ver `infra/sql/04_gis_oms_mwm_domain.sql`).
5. **`operations`**: Equipas (`operations.team`), ordens (`operations.work_order` com `owner_id` e `locked_by_id` → `security.users`), deslocamentos equipa–ordem (`operations.team_order_displacement`), rotas por janela temporal (`operations.team_route`, ex. últimas 48h). Scripts: `03_operations_schema.sql`, `04_gis_oms_mwm_domain.sql`. Regra: *nada* é removido das tabelas principais de `operations` sem inserção prévia do registo em `audit.operations_row_archive` (triggers `BEFORE DELETE`).
6. **`ref`**, **`gis`**, **`oms`**, **`mwm`**: Modelo canónico utilities (consumidores, equipamentos, chamadas, ordens, equipas, rotas) conforme `docs/mds/Database_Structure_Context.md`; criado por `04_gis_oms_mwm_domain.sql`.
7. **`events`**: Diário append-only (`events.event`) + função `events.append_event` (chamada **só** pelo sink na API Node; **sem triggers** em `events`) — ver `docs/mds/EVENTS_ARCHITECTURE.md`.
8. **`schematic`**: Vistas estáticas/sequenciais (`schematic.network_view`, `schematic.view_node`, `schematic.view_edge`); foco «Ir para o mapa» via `focus_lat`/`focus_lng` e/ou `equipment_id` → `gis.equipment` (`infra/sql/16_schematic_schema.sql`, opcional `17_schematic_link_poc_equipment.sql`).
9. **Topologia nativa utilities**: extensão **`postgis_topology`** + schema da topologia **`tabgis_utilities_topo`** (primitivas `edge_data`, `node`, `face`, `relation`) e **segmentos lineares da rede** em **`gis.network_span`** / vista **`gis.v_network_span_readable`** — `infra/sql/21_postgis_topology_utilities.sql`; documentação `docs/mds/TOPOLOGY_NATIVE_POSTGIS.md`; API `GET /api/topology/meta`, `GET /api/topology/spans` (privilégio **`module.oms`** quando `SECURITY_ENFORCE=1`). Terminologia UI regionalizada: chaves `UI_GLOSSARY_*` / `UI_HELP_*` em `infra/sql/02_populate_translations.sql`.

| Artefacto | Origem | Tabelas PostGIS | Camadas GeoServer |
|-----------|--------|-----------------|-------------------|
| **SP estado** (activo) | IBGE UF + municípios; OSM PBF | `landbase.uf_sp`, `landbase.municipios_sp`, `landbase.vias_sp` | `base_sp:uf_sp`, `base_sp:municipios_sp`, `base_sp:vias_sp` |
| **SP Centro** (legado) | IBGE municípios; OSM Overpass | `landbase.municipio_sp`, `landbase.aoi_centro_sp`, `landbase.vias_centro_sp` | camadas homólogas |

- **SRID administrativo (IBGE):** EPSG:4674 (SIRGAS 2000)
- **OSM (`osm2pgsql`):** EPSG:3857 na coluna `way`; `landbase.vias_sp` usa `ST_Transform(way, 4674)`
- **Vias por zoom:** tabela `landbase.via_zoom_config` + SLD `base_sp_vias_zoom_scales` — script de aplicação: `infra/scripts/apply_via_zoom_config_and_style.sh`

---

## Recorte prioritário — municípios-alvo (RMSP ampliada)

24 municípios: São Paulo (capital), Barueri, Cajamar, Carapicuíba, Cotia, Diadema, Embu-Guaçu, Embu das Artes, Itapecerica da Serra, Itapevi, Jandira, Juquitiba, Mauá, Osasco, Pirapora do Bom Jesus, Ribeirão Pires, Rio Grande da Serra, Santana de Parnaíba, Santo André, São Bernardo do Campo, São Caetano do Sul, São Lourenço da Serra, Taboão da Serra, Vargem Grande Paulista.

| Entregável | Tabela PostGIS | Camada GeoServer |
|------------|---------------|-----------------|
| Municípios-alvo destacados | `landbase.municipios_alvo_sp` | `base_sp:municipios_alvo_sp` |
| Bairros dos municípios-alvo | `landbase.bairros_alvo_sp` | `base_sp:bairros_alvo_sp` |
| Vias públicas dos municípios-alvo | `landbase.vias_alvo_sp` | `base_sp:vias_alvo_sp` |

Script de geração: `infra/scripts/setup_municipios_alvo_sp.sh`

---

## Scripts versionados

| Script | Função | Runbook |
|--------|--------|---------|
| `infra/sql/01_init_schemas.sql` | Schemas `landbase`, `config`, `security`, `audit` (tabelas base, parâmetros, histórico) | `docs/mds/DEPLOY.md` §2 |
| `infra/sql/02_populate_translations.sql` | Chaves `config.translation` (EN/PT/ES/IT), `ON CONFLICT DO UPDATE` | `docs/mds/DEPLOY.md` §2 |
| `infra/sql/03_operations_schema.sql` | Schema `operations` + arquivo `audit.operations_row_archive` + triggers `BEFORE DELETE`; `work_order.owner_id` / `locked_by_id` → `security.users` | `docs/mds/DEPLOY.md` §2 |
| `infra/sql/04_gis_oms_mwm_domain.sql` | Schemas `ref`, `gis`, `oms`, `mwm`; `audit.domain_event`; utilizadores e ordens iniciais | `docs/mds/DEPLOY.md` §2 |
| `infra/sql/05_operational_demo_data.sql` | Dados fictícios operacionais (equipas com coordenadas, mais ordens e utilizadores) | `docs/mds/DEPLOY.md` §2 |
| `infra/sql/06_work_order_sheet_model.sql` | Colunas decisórias; tabelas `work_order_task` / `work_order_complaint`; dados de exemplo; normalização de prefixos em `order_code` legado | `docs/mds/DEPLOY.md` §2 |
| `infra/sql/06_work_order_sheet_model_functions_triggers.sql` | `generate_work_order_code()` (YYYYMMDD + sequência diária SP); triggers de código, contagem de reclamações e arquivo pré-delete | `docs/mds/DEPLOY.md` §2 |
| `infra/sql/07_work_order_oms_grid_columns.sql` | Grelha OMS: `started_at`, `callback_auto` | `docs/mds/DEPLOY.md` §2 |
| `infra/sql/08_oms_test_orders_extra.sql` … `infra/sql/13_oms_bulk_clustered_demo.sql` | Dados de teste / vistas OMS-MWM opcionais (ambiente de laboratório) | aplicar manualmente conforme necessidade |
| `infra/sql/14_gis_equipment_network_demo.sql` | Massa idempotente `gis.equipment` + `gis.consumer` (prefixos `POC_DEMO_` / `POC-DEMO-`) | — |
| `infra/sql/15_events_schema.sql` | Schema `events` + tabela `events.event` + `events.append_event` (diário multi-domínio) | `docs/mds/EVENTS_ARCHITECTURE.md` |
| `infra/sql/16_schematic_schema.sql` | Schema `schematic` (`network_view`, `view_node`, `view_edge`) + dados de demonstração de unifilar / P,Q | aba **ESQ** (Operação) |
| `infra/sql/17_schematic_link_poc_equipment.sql` | Liga nós da vista demo a `gis.equipment` POC (`POC_DEMO_*`) | opcional; enriquece **GET** `/api/schematic/views/:id` com tipo e `location_desc` |
| `infra/sql/18_security_groups_privileges.sql` | RBAC base: `security.privilege`, `security.user_group`, `security.group_privilege`, `security.user_group_member` + `security.users.is_active` | Configurações → Utilizadores (desativação, grupo e privilégios) |
| `infra/sql/19_fix_bairros_alvo_mapping.sql` | Remove linhas em `landbase.bairros_alvo_sp` onde `bairro_nome` coincide com nome de município-alvo (ruído OSM) | Opcional pós-`setup_municipios_alvo_sp.sh` |
| `infra/sql/20_sanity_bairros_alvo_sp.sql` | Verificação: zero violações da mesma regra (falha `psql` se existirem) | CI / sanidade manual |
| `infra/sql/21_postgis_topology_utilities.sql` | Extensão `postgis_topology`; topologia `tabgis_utilities_topo`; `gis.network_span` (segmentos lineares) + `TopoGeometry`; dados demo `TOPO_DEMO_SEG_*` | `docs/mds/TOPOLOGY_NATIVE_POSTGIS.md` |
| `infra/sql/22_topology_span_write_support.sql` | Edição REST de `gis.network_span`: coluna `updated_at`; trigger BEFORE DELETE → `audit.operations_row_archive`; vista de publicação `gis.v_network_span_wms` | `docs/mds/TOPOLOGY_NATIVE_POSTGIS.md` |
| `infra/sql/23_topology_prune_orphan_primitives.sql` | `gis.prune_orphan_topology_primitives(dry_run)`: remove arestas órfãs (`ST_RemEdgeModFace`) e nós isolados (`ST_RemIsoNode`) da topologia; exposta em `POST /api/topology/maintenance/prune` | `docs/mds/TOPOLOGY_NATIVE_POSTGIS.md` §5 |
| `infra/sql/24_mwm_team_routes_48h_demo.sql` | Seed idempotente `operations.team_route` (source `demo_seed_48h`, janela 48h, **encaixe em vias**) + deslocamentos equipa–ordem | `docs/mds/OPERATIONS_MWM.md` |
| `infra/sql/25_landbase_route_snap_vias.sql` | Funções `landbase.route_line_snapped_to_vias`, `snap_point_to_nearest_via`, `route_patrol_nearest_via` | `docs/mds/OPERATIONS_MWM.md` |
| `infra/sql/26_gis_link_orders_equipment.sql` | Liga `equipment_code` das ordens a `gis.equipment` + consumidores demo (E3) | — |
| `infra/sql/27_schematic_hierarchy_tree.sql` | Hierarquia GIS (trafos) + vista `demo_tree_se` com ramos | aba ESQ / Trace |
| `infra/sql/28_trace_module_i18n.sql` | Traduções UI do modo Trilha | ESQ Trace |
| `infra/sql/29_gis_unifilar_operational_metadata.sql` | Etapa 1: `ref.equipment_type` expandido (religador, chave NF, chave NA socorro, disjuntor, fusível), `ref.monitoring_status` (Tag SCADA/LOTO), massa com estados normais vs anormais | `docs/mds/FRAMEWORK_DIAGRAMAS_UNIFILARES.md` |
| `infra/sql/30_multi_utility_views_water_gas_telecom.sql` | Etapa 6: Tipos `ref.equipment_type`, ativos `gis.equipment` e vistas `schematic.network_view` completas para Água (`demo_water_adutora`), Gás (`demo_gas_citygate`) e Telecom FTTH (`demo_telecom_ftth`) | `docs/mds/FRAMEWORK_DIAGRAMAS_UNIFILARES.md` |
| `infra/sql/32_network_spans_on_vias_multi_domain.sql` | Malha `NET_VIA_DEMO_*` encaixada em `landbase.vias_alvo_sp` (electric/water/gas/telecom) + rematerialização TopoGeometry | `docs/mds/TOPOLOGY_NATIVE_POSTGIS.md` |
| `infra/sql/33_network_topology_domain_ui_i18n.sql` | Traduções da guia TOP e filtro de domínio nas Camadas | guia **Rede & Topologia** |
| `infra/scripts/apply_poc_test_mass.sh` | Executa o SQL 14 contra o contentor `db` (`psql`) | — |
| `infra/scripts/repair_geosampa_mbtiles.py` | Reparação incremental do MBTiles GeoSampa (só tiles em falta na tabela `tiles`) | `docs/mds/GeoSampa_offline_tecnico.md` |
| `infra/scripts/repair_geosampa_offline_mbtiles.sh` | Wrapper venv para a reparação; típico em background: `nohup … >> /tmp/geosampa_repair.log &` | `docs/mds/GeoSampa_offline_operacao.md` |
| `infra/scripts/setup_landbase_sp_estado.sh` | Importa IBGE + OSM → PostGIS + GeoServer (SP estado) | `docs/mds/RUNBOOK_BASEMAP_SP_ESTADO.md` |
| `infra/scripts/setup_landbase_sp.sh` | Basemap São Paulo Centro (legado) | `docs/mds/RUNBOOK_BASEMAP_SP.md` |
| `infra/scripts/setup_municipios_alvo_sp.sh` | Municípios-alvo + bairros + vias | — |
| `infra/scripts/apply_via_zoom_config_and_style.sh` | Aplica SLD de vias por zoom | — |
| `infra/scripts/build_sp_satellite_mbtiles.sh` | Gera MBTiles raster (satélite offline) | ver secção abaixo |

Estilos SLD versionados: `infra/geoserver/styles/*.sld`

---

## MBTiles — satélite raster local

### Estado actual do pacote

| Campo | Valor |
|-------|-------|
| Ficheiro | `data/tiles/sp_satellite.mbtiles` |
| Tiles | **175 306** |
| Zoom | **10–17** |
| Bounds | `-47.2, -24.1, -46.2, -23.2` (capital SP) |
| Tamanho | **~3 GB** |
| Resolução | **1,2 m/px** (zoom 17) |

### Escala por ZMAX (bbox capital SP)

| ZMAX | Tiles | Tempo est. | Disco est. | Resolução |
|------|-------|------------|------------|-----------|
| 14 | 2 959 | ~4 min | ~50 MB | 9 m/px |
| 15 | 11 331 | ~25 min | ~200 MB | 5 m/px |
| 16 | 44 271 | ~1h15 | ~763 MB | 2,4 m/px |
| **17** | **175 306** | **~3,5 h** | **~3 GB** | **1,2 m/px** ← instalado |
| 18 | 697 270 | ~14 h | ~12 GB | 0,6 m/px (impraticável neste recorte) |

### Procedimento de upgrade (aprovado: ZMAX=17)

```bash
# Gerar novo pacote (escreve em .tmp, substituição atómica no fim)
ZMAX=17 ./infra/scripts/build_sp_satellite_mbtiles.sh

# Após conclusão, reiniciar tileserver E web (nginx re-resolve DNS Docker)
docker compose -f infra/docker-compose.yml restart tileserver web
```

> **Nota Docker DNS:** o container `web` (nginx) resolve o hostname `tileserver` na rede interna Docker apenas no arranque. Se o `tileserver` for criado ou recriado depois do `web`, o nginx serve `index.html` para todos os pedidos `/tiles/*`. O restart conjunto resolve isso.

### Comportamento da camada no frontend

- O toggle **Satélite local** faz fetch a `/tiles/data/sp_sat.json` antes de activar a camada.
- Se o TileServer responder → activa, mostra mensagem de satélite local activo (capital SP, zoom nativo 10–17).
- Se falhar → desactiva toggle, mostra mensagem com instrução de remediação.
- 404s de tiles fora da bbox são silenciados (cobertura parcial é comportamento normal).
- `minNativeZoom: 10` / `maxNativeZoom: 17` em `main.js` — Leaflet faz upscale acima e abaixo do intervalo.

---

## Frontend

| Ficheiro | Função |
|---------|--------|
| `frontend/index.html` | Topbar, Busca/Camadas, **Configurações** (modais: visualização, **utilizadores** com grupos/privilégios e desativação, **tipos `ref.*`**, traduções, **ajuda** `help.html`), painel **Operação** 50/50, folha OMS, toggles de camadas |
| `frontend/help.html` | Ajuda ao operador (resumo funcional; liga a `styles.css`) | — |
| `frontend/styles.css` | Tokens, topbar, painel operação, modais, clima (TMP), tabelas `ref` em modal |
| `frontend/main.js` | Leaflet, i18n, Operação, modais de configuração (inclui gestão de colaborador activo/inactivo, grupo e privilégios), **Open-Meteo** na guia TMP, `GET`/`PUT` `/api/ref/types`, vista inicial e zoom |
| `backend/server.js` | API Express — traduções, geocodificação, utilizadores, segurança RBAC, ordens/tarefas, **`/api/ref/types`**, equipas, auditoria, rotas demo MWM, **`/api/schematic/*`**, **`/api/trace/path`**, **`/api/topology/*`**, barramento **`events`** (`emitWithRequest`, `GET /api/events`, `GET /api/events/export`) |
| `backend/lib/*.test.js` | Testes unitários (`node:test`) — lógica pura OMS/geocode | `cd backend && npm test` |
| `e2e/` | **Playwright** — testes de fumo (`specs/smoke.spec.ts`): mapa, traduções, menu Configurações | `cd e2e && npm install && npx playwright install chromium && PLAYWRIGHT_BASE_URL=http://127.0.0.1:8088 npm test` |
| `scripts/` | Autonomia (`autonomy/`), stress HTTP (`stress/`) — ver `scripts/README.md` | `docs/mds/AUTONOMY_RUNBOOK.md` |

- **Tipografia:** Inter (Google Fonts CDN); fallback `system-ui`
- **Modo recomendado (`:8088`):** GeoServer em `window.location.origin + '/geoserver'` (same-origin)
- **Modo dev (`:5173`):** GeoServer em `:8080`; WFS/GFI podem falhar por CORS

### Topbar (uma única linha, altura `var(--topbar-height)` = 60px)

| Zona | Conteúdo |
|------|-----------|
| **Esquerda** (`topbar-left`) | Marca TabGis, botão Início, botão **Operação** (abre/fecha split 50/50) |
| **Centro** (`topbar-titles-layer`, `pointer-events: none`, `z-index: 0`) | Camada absoluta sobre a barra: em tela **cheia** mostra só **Mapa** (tipografia próxima da marca, cor `var(--text-muted)`). Com **Operação aberta** (`.app.has-left-panel`): metade esquerda **Centro de Controle** (`UI_SPLIT_CONTROL_CENTER`), metade direita **Mapa** (`UI_SPLIT_MAP`) — alinhado às colunas 50/50 do conteúdo |
| **Direita** (`topbar-right`) | **Atalho clima** (ícone cápsula sol+nuvem → guia TMP), **Busca** (WFS + geocodificação), **Camadas**, estado (`#status`), engrenagem (**idioma**, visualização, utilizadores, tipos `ref`, traduções, ajuda). |

- **Busca vs filtro:** o rótulo do menu passou de «Filtros» para **«Busca»** (`UI_MENU_SEARCH`). A palavra *filtro* reserva-se a listagens tabulares futuras. Chaves de campo: `UI_SEARCH_MUNI_LABEL`, `UI_SEARCH_NEIGHBORHOOD_LABEL`, mensagens de *select* `UI_SEARCH_*`.

### Painel Operação (split 50/50)

- **Classe** `.app.has-left-panel` no contentor raiz; `aside#left-panel` + `#map` dentro de `.split-main-row`.
- **Ordem das guias (tab bar):** 1) **OMS**, 2) **MWM**, 3) **DMS**, 4) **IND**, 5) **SMT**, 6) **ESQ** (esquemático: modo **Trilha** via `GET /api/trace/path?from=&to=` — chaves, pai/filho, precedência — e modo **Unifilar** via `GET /api/schematic/views*`; hierarquia complementar `GET /api/schematic/hierarchy`; edição `PATCH .../nodes/:nodeId`; botão **Ir para o mapa** por hop/nó; doc `docs/mds/MODULE_TRACE.md`), 7) **TMP** (clima: cartões Open-Meteo + opcional **radar RainViewer** e **círculo de referência** no mapa Leaflet, controlos na própria guia), 8) **AUD**. A guia **Utilizadores** foi **retirada da barra**: a gestão de `security.users` passou para **Configurações → Gerenciar utilizadores** (modal). OMS consome `/api/work-orders` (e folha); utilizadores consomem `/api/users` a partir desse modal.
- **Cabeçalho do painel:** sem linha separada «Operação»; primeira linha = grelha de guias + botão fechar (`.operacao-top`).
- **Exclusividade por guia (2026-11-25):** `activateOperacaoTab(id)` + `hidden`/`aria-hidden` nos `.operacao-panel`; overlays Leaflet só da guia activa (`workOrderMarkersGroup`/`omsAggregateMarkersGroup`/`omsHeatLayer` → OMS; rotas MWM → MWM; `schematicCircuitMapGroup` → ESQ; clima → TMP). Botão «Exibir/Ocultar equipes em rota» vive na guia **MWM**. Detalhe CCC (`#oper-detail-body`) repõe placeholder por aba ao mudar de guia (evita ordem por cima de equipas/auditoria).
- **Conteúdo:** tabelas e detalhe de ordens (OMS), equipas/rotas demo (MWM), política de auditoria (AUD); textos com `data-i18n` (prefixo `UI_OP_*`). **Mapa OMS (zoom detalhe):** ocorrências em **triângulo com «!»** — cor **verde → vermelho** conforme prioridade (`workOrderSeverityLevel` / `priority_score`).
- **Tipos de domínio (`ref.*`):** não há guia no painel; edição de `label_en` / `label_pt` (códigos fixos) em **Configurações → Tipos de domínio (ref)** com **`GET`/`PUT /api/ref/types`** (ambiente dev sem autenticação por rota).
- **`SECURITY_ENFORCE=1`:** rotas OMS, MWM, AUD, ESQ e **topologia** (`/api/topology/*`, privilégio **`module.oms`**) e outras com `ensurePrivilege` devolvem **401/403** sem utilizador válido ou sem privilégio (ex.: **`module.esq`** para esquemático).

### Vista inicial do mapa (`main.js`)

| Constante | Valor | Significado |
|-----------|--------|-------------|
| `HOME_INSET_FULL` | `0.9 × 1.04` | Tela cheia: bbox efectivo = 90% da meia-extensão × 1,04 (~4% menos «zoom agressivo» que 0,9 puro) |
| `HOME_INSET_SPLIT` | `HOME_INSET_FULL / 1.08` | Com painel 50%: ~8% mais zoom que a referência de tela cheia (compensa metade da largúra do mapa) |
| Bbox cheio | `-47.6480, -24.0674, -45.9180, -23.2733` | RMSP / capital |
| Bbox split | `-47.2496, -24.1088, -46.2513, -23.1966` | Recorte quando o mapa ocupa metade da largura |

- **`setHomeView()`:** `map.invalidateSize()` + `requestAnimationFrame` → `fitBoundsHomeInset(...)` com o inset adequado. Botão **Inicial** e abertura do painel Operação usam a mesma função.
- **Arranque:** `map.whenReady` + `requestAnimationFrame` chama `runInitialMapLayout()` (define vista + `setStatus("Mapa carregado.")`). **Respaldo** `setTimeout(..., 400)` repete `setHomeView()` para contentores flex que só ganham altura após pintura; a mensagem de estado só é definida **uma vez** (`mapInitialStatusDone`).

### Camadas alvo — zoom e toggles

- **Rede técnica / domínio TOP:** toggle **«Segmentos lineares da rede»** (`#network_span_layer`) + filtro **Domínio** (`#network-domain-filter`, CQL `utility_domain`); SLD `gis_network_span` com cores por domínio (energia laranja, água azul, gás tracejado âmbar, telecom tracejado violeta). Guia Operação **Rede & Topologia** (`data-tab="top"`) lista segmentos, meta `tabgis_utilities_topo` e «Ver rede no mapa» (liga vias + malha). Seed `32_` ≈20 km encaixados nas vias OSM no centro SP. API: `GET /api/topology/spans?utility_domain=electric|water|gas|telecom`.
- **Threshold:** zoom Leaflet **≥ 13** para vias (`VIAS_LAYER_MIN_ZOOM`); **≥ 12** para bairros («vista de detalhe»).
- **Vias em zoom máximo (indicador ~100%):** camada WMS com `maxZoom` alinhado ao mapa (20), `tileSize` 512, pane `roads` (z-index acima de bairros); SLD `base_sp_vias_zoom_scales` com contornos escuros para legibilidade sobre satélite; ao aproximar zoom a camada **não** desmarca o toggle — repõe-se automaticamente quando `zoom ≥ 13`.
- **Comportamento:** se a checkbox **Bairros** (`#bairros_alvo_sp`) está **marcada** em zoom ≥ 12, mostra-se `bairrosAlvoLayer` e remove-se `municipiosAlvoLayer` da vista (checkbox municípios-alvo desmarcada). Se **desmarcada**, mantêm-se municípios-alvo visíveis e bairros fora — útil para ver **rótulos de município** sem poluição dos bairros.
- **Zoom &lt; 12:** bairros removidos, municípios-alvo repostos por defeito.

### Estilos GeoServer (recorte alvo) — ficheiros em repo

| SLD | Camada | Notas |
|-----|--------|--------|
| `infra/geoserver/styles/base_sp_bairros_alvo.sld` | `base_sp:bairros_alvo_sp` | Preenchimento/contorno **suaves** (tons slate, opacidades baixas); rótulos `municipio_nome` + `bairro_nome` mais discretos |
| `infra/geoserver/styles/base_sp_municipios_alvo_highlight.sld` | `base_sp:municipios_alvo_sp` | Rótulos `nm_mun` **em todas as escalas** (removido `MinScaleDenominator` que escondia nomes em zoom próximo) |

> Após alterar SLD no Git, republicar no GeoServer (Styles → substituir XML ou reexecutar script que aplica estilos, se existir no teu fluxo).

### Chaves i18n relevantes (amostra)

| Prefixo / chave | Uso |
|-----------------|-----|
| `UI_MENU_SEARCH`, `UI_SEARCH_*` | Menu Busca e textos dos selects |
| `UI_SPLIT_MAP`, `UI_SPLIT_CONTROL_CENTER` | Títulos na faixa central do topbar |
| `UI_BTN_OPERATION` | Botão Operação |
| `UI_OP_TAB_*`, `UI_OP_*` | Painel Operação (guias, colunas, mock, auditoria) |

Lista completa mantida em `infra/sql/02_populate_translations.sql`; API devolve mapa chave → texto por idioma. **Glossário técnico (EN/PT/ES/IT):** `UI_GLOSSARY_LINEAR_NETWORK_SEGMENT`, `UI_GLOSSARY_POSTGIS_TOPOLOGY`, `UI_HELP_STACK_POSTGIS_TOPOLOGY`, `UI_HELP_API_TOPOLOGY` — termos sem duplo sentido coloquial (p.ex. «segmento linear da rede» em vez de «troço»).

### Convenção de mensagens de erro

Todas as falhas em `main.js` seguem:

```
"Falha em [recurso]. [Instrução de remediação] (ver docs/[RUNBOOK].md)."
```

| Ponto de falha | Mensagem |
|----------------|---------|
| Tiles WMS | `Falha ao carregar tiles WMS. Verifique GeoServer em <URL> (ver docs/mds/DEPLOY.md).` |
| Tiles MBTiles | `Falha tiles MBTiles. Gere sp_satellite.mbtiles e suba tileserver (ver docs/mds/DEPLOY.md).` |
| WFS municípios | `Falha ao carregar municípios (WFS). Prefira http://HOST:8088 e verifique GeoServer (ver docs/mds/DEPLOY.md).` |
| Busca de bairros | `Falha na busca de bairros. Verifique GeoServer em <URL> (ver docs/mds/DEPLOY.md).` |
| GetFeatureInfo | `Falha ao consultar feição. Verifique GeoServer em <URL> (ver docs/mds/DEPLOY.md).` |

---

## Acesso remoto — outro notebook via Cursor SSH

Para continuar o desenvolvimento neste repositório a partir de outro notebook:

1. **Configurar SSH no notebook cliente** (`~/.ssh/config`):
   ```
   Host homeserver
       HostName <IP-do-homeserver>
       User wesley
       IdentityFile ~/.ssh/id_rsa   # ou a chave que já usa
   ```

2. **Abrir no Cursor:** `File → Connect to Remote → homeserver` (extensão Remote SSH)

3. **Abrir pasta:** `/home/wesley/projects/TabGis`

4. **Aceder ao frontend:** `http://homeserver:8088/` (ou `http://<IP>:8088/` se não tiver DNS local)

5. **Verificar stack antes de trabalhar:**
   ```bash
   docker ps --format "table {{.Names}}\t{{.Status}}"
   # Todos devem aparecer como "Up ... (healthy)" ou "Up ..."
   # Se algum estiver ausente:
   docker compose -f infra/docker-compose.yml up -d
   ```

> **Cursor Rules:** o ficheiro `.cursorrules` na raiz do repositório é lido automaticamente pelo Cursor em cada sessão — contém as regras de contexto e comportamento da IA para este projecto.

---

## Definições técnicas (TabGis)

- O esquemático será **estático/sequencial** com metadado **"Ir para o Mapa"** por objecto.
- O versionamento utilizará lógica de instâncias **reais vs. históricas** (bi-temporal).
- Foco actual: landbase offline operacional; topologia de **segmentos lineares da rede** com **`postgis_topology`** (`gis.network_span`) — leitura, escrita REST, desenho no mapa e prune; evolução — edição de vértices existentes e CRS projetado onde necessário.

---

## Próximos passos (Fase 2 — por pilar)

### Fase imediata (consolidar retoma)

| # | Tarefa | Pilar | Estado |
|---|--------|-------|--------|
| 0 | Commit + push **M5b** e fixes mapa/OMS | — | ✅ commit `51f0376` + push |
| 1 | Validar stack (`docker ps`, unitários, E2E smoke) após retoma | — | 🔶 Unitários 43 verdes; E2E a confirmar |
| 2 | Actualizar `Database_Structure_Context.md` — mapa entidade↔API↔UI | Entidades | ✅ (secção 8) |
| 3 | Isolar overlays mapa + painéis OMS/MWM/ESQ/AUD/TMP (sem sobreposição) | UX Operação | ✅ 2026-11-25 (`activateOperacaoTab`, `syncOperacaoMapOverlaysForTab`) |
| 4 | Mapa de calor OMS (métricas agregadas) + proxy Open-Meteo `/api/weather/open-meteo` | OMS / TMP | ✅ |
| 5 | Domínio Rede & Topologia sobre vias (seed `32_`, guia TOP, filtro `utility_domain`) | GIS / Topologia | ✅ 2026-11-25 |
| 6 | Documentação funcional/técnica API + tabelas + cadastro estável; resolve OS→unifilar | Docs / API | ✅ `API_SYSTEM_FUNCTIONAL_TECHNICAL.md` + `views/by-equipment` |

### Logística

| # | Tarefa | Estado |
|---|--------|--------|
| L1 | Decisão arquitectura routing (pgRouting vs OSRM) + runbook | ✅ `OPERATIONS_MWM.md` §6 |
| L2 | API deslocamento planeado/real (`team_order_displacement` PATCH) | ✅ `PATCH /api/mwm/displacements/:id` |
| L3 | UI MWM: detalhe equipa + ordens + rotas 48h + deslocamentos | ✅ `GET /api/mwm/teams/:id` + painel detalhe |
| L4 | Posição «última conhecida» actualizável (PATCH equipa) | ✅ `PATCH /api/teams/:id` |

### Detalhes das entidades

| # | Tarefa | Estado |
|---|--------|--------|
| E1 | Padrão único de painel detalhe (OMS folha como modelo) | ✅ detalhe ordem+equipa+GIS |
| E2 | `GET /api/equipment/:id`, `GET /api/consumers/:id` (ou agregador GIS) | ✅ |
| E3 | Ligação ordem ↔ equipamento ↔ consumidor na UI e no mapa | ✅ `/links` + seed 26 |
| E4 | Enriquecer ESQ com ficha de nó + hierarquia árvore (caminho à fonte) | ✅ `/hierarchy` |
| E5 | Módulo Trace (Trilha): API origem→destino + UI dependência/precedência | ✅ `/api/trace/path` + modo Trilha |

### Dinamismo

| # | Tarefa | Estado |
|---|--------|--------|
| D1 | Documentar contrato `events.append_event` para módulos externos | ✅ `EVENTS_ARCHITECTURE.md` |
| D2 | Webhook/sink opcional pós-mutação (ordem, topologia, MWM) | ⏳ |
| D3 | Refresh automático grelha OMS / overlay MWM após PATCH | ✅ após guardar folha |
| D4 | `config.parameter` exposto na UI (subset operacional) | ⏳ |

### Auditoria

| # | Tarefa | Estado |
|---|--------|--------|
| A1 | Triggers pré-delete em todas as tabelas `operations` críticas | ✅ Base |
| A2 | Aba AUD: pesquisa em `operations_row_archive` + ligação à ordem | 🔶 Parcial |
| A3 | Export `GET /api/events/export` testado em pipeline externo | 🔶 Parcial |
| A4 | Eventos de domínio alinhados a mutações REST (topologia, ordens) | 🔶 Parcial |

### Marcos históricos (Fase 1 — concluídos)

| Marco | Resumo | Estado |
|-------|--------|--------|
| M1–M3 | Topologia PostGIS nativa + REST + prune | ✅ |
| M4 | Desenho de segmentos no mapa | ✅ |
| M5 | APIs rotas 48h + deslocamentos MWM | ✅ |
| M5b | Rotas encaixadas em vias OSM | ✅ código + commit (2026-09-04) |
| M6 | Segurança produção (TLS, sessão) | ⏸ Adiado |

Detalhe dos marcos: `docs/mds/MILESTONES.md`.

---

## Índice de documentação Markdown

| Ficheiro | Conteúdo |
|----------|-----------|
| `docs/README.md` | **Home** do índice de documentação; liga a `docs/mds/*.md`, `docs/html/`, `docs/pdfs/` |
| `docs/mds/ARCHITECTURE_BPMN.md` | Diagrama de colaboração (Mermaid): GitHub, PostGIS, GeoServer, GeoSampa, regionalização, Mongo pendente, deploy, linguagens |
| `docs/mds/REGIONALIZATION.md` | Tabela de idiomas e cadastro `config.translation` |
| `docs/mds/MAPS_AND_SOURCES.md` | Mapas offline, origens, baseline datado |
| `docs/mds/CONTEXT_STATE.md` | Este ficheiro — estado da stack, frontend, SQL, estilos |
| `docs/mds/Escopo_Projeto_TabGis.md` | Escopo de produto TabGis, arquitectura e roadmap |
| `docs/mds/Escopo_Projeto_GeoUtil.md` | Referência histórica de escopo académico |
| `docs/mds/DEPLOY.md` | Guia principal de deploy |
| `docs/mds/DEPLOY_POC.md` | Deploy Docker legado, ordem SQL alargada, diagnóstico |
| `docs/mds/EVENTS_ARCHITECTURE.md` | Schema `events`, barramento Node, exportação Mongo-compatível |
| `docs/mds/TOPOLOGY_NATIVE_POSTGIS.md` | Topologia nativa `postgis_topology`, segmentos lineares `gis.network_span`, API `/api/topology/*`; glossário i18n em `02_populate_translations.sql` |
| `docs/mds/MILESTONES.md` | Marcos de desenvolvimento (M1–M6) com entregas, testes e docs associados |
| `docs/mds/OPERATIONS_MWM.md` | Contrato MWM: equipas, rotas 48h (`team_route`), deslocamentos, API e seed SQL 24 |
| `docs/mds/MODULE_TRACE.md` | Módulo Trace (Trilha): contrato de caminho origem→destino com chaves, pai/filho e precedência |
| `docs/mds/FRAMEWORK_DIAGRAMAS_UNIFILARES.md` | Especificação Funcional e Técnica do Framework Didático de Diagramas de Rede e Unifilares (Multi-Utilities + Contingência Smallworld/Oracle/SCADA) |
| `docs/mds/ROADMAP_ETAPAS_GATEKEEPER.md` | Plano Diretor em Etapas (Etapa 0 a 6) com travas de Gatekeeper (anti-pulo de etapas) |
| `docs/mds/AI_CONTEXT_AND_AGENTS.md` | Arquitetura de Contexto para IA, catálogo dos 6 agentes especialistas e protocolo de ambiente compartilhado |
| `.github/workflows/ci.yml` | CI: testes unitários do backend (`npm test`) |
| `.github/workflows/pages.yml` | GitHub Pages: `docs/mds/*.md` → `docs/html/*.html` + PDFs + artefacto `_site/` (hub + páginas + `help/`) |
| `docs/mds/RUNBOOK_BASEMAP_SP_ESTADO.md` | Pipeline landbase SP estado |
| `docs/mds/RUNBOOK_BASEMAP_SP.md` | Pipeline SP Centro (legado) |
| `frontend/README.md` | Cliente web, modos :8088 / :5173, camadas |
