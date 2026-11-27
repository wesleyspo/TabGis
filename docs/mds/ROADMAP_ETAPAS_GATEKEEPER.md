# TabGis — Plano Diretor em Etapas & Governança Gatekeeper (Anti-Pulo de Etapas)

> **DOCUMENTO DE GOVERNANÇA DE EXECUÇÃO OBRIGATÓRIA**  
> **Última Atualização:** 2026-11-27  
> **Regra de Ouro de Gestão:** Nenhuma etapa posterior pode ser iniciada enquanto houver pendências abertas na etapa atual. Os agentes **`tiago-tester`**, **`ana-funcional`** e **`pedro-postgis`** possuem poder de veto automático para bloquear avanços prematuros e justificar tecnicamente/funcionalmente as pendências.

---

## 1. Visão Geral da Jornada da POC ao Produto Multi-Utilities

```mermaid
flowchart LR
    E0["ETAPA 0<br/>Higiene de Base, Git &<br/>Contexto de IA<br/>(CONCLUÍDA ✅)"] --> E1["ETAPA 1<br/>Núcleo Conectivo GIS<br/>& Estado Operacional<br/>(CONCLUÍDA ✅)"]
    E1 --> E2["ETAPA 2<br/>ENTREGÁVEL PRINCIPAL:<br/>Framework Unifilar Didático<br/>(CONCLUÍDA ✅)"]
    E2 --> E3["ETAPA 3<br/>Motor de Manobras,<br/>Isolamento & Socorro NA<br/>(CONCLUÍDA ✅)"]
    E3 --> E4["ETAPA 4<br/>Fechamento do Ciclo OMS<br/>+ MWM + Auditoria<br/>(LIBERADA 🟢)"]
    E4 --> E5["ETAPA 5<br/>Adaptadores Contingência<br/>Smallworld / Oracle / SCADA<br/>(Bloqueada 🔒)"]
    E5 --> E6["ETAPA 6<br/>Expansão Multi-Utilities<br/>Água, Gás & Telecom<br/>(Bloqueada 🔒)"]
```

---

## 2. Diagnóstico Atual do Repositório (Fotografia Real em 2026-11-12)

Antes de avançar qualquer linha de código de novas funcionalidades, o diagnóstico técnico identificou o seguinte estado real em `/home/wesley/projects/TabGis`:

1. **O que já está sólido e construído (Marcos M1 a M5b + Parte de M7):**
   - **Infraestrutura e Mapas (`ines-infra`):** Stack Docker rodando (`infra-db-1` na `:5433`, `infra-api-1` na `:3000`, `infra-web-1` na `:8088`, `infra-geoserver-1` na `:8080`, `infra-tileserver-1` na `:8081`). MBTiles Satélite SP (zoom 10–17) e GeoSampa offline operacionais; landbase de 24 municípios-alvo da RMSP.
   - **Banco de Dados (`pedro-postgis`):** 28 scripts SQL (`01_` a `28_`) cobrindo `landbase`, `config`, `security` (RBAC), `audit` (arquivo pré-delete), `operations`, `ref`, `gis`, `oms`, `mwm`, `events` (diário append-only exportável formato Mongo), `schematic` e topologia nativa `tabgis_utilities_topo` (`gis.network_span`).
   - **Esquemático e Trilha (`carlos-web-diagramas`):** Aba **ESQ** com modo **Unifilar** (escada básica), API de **Hierarquia** (`/api/schematic/hierarchy`) e novo módulo **Trace / Trilha** (`backend/lib/trace/buildDependencyPath.js` + `GET /api/trace/path?from=&to=`) com LCA, chaves pai/filho, precedência e botão «Ir para o Mapa».
2. **Pendências Imediatas Detectadas no Diagnóstico (Bloqueadores da Etapa 0):**
   - **P0.1 — Árvore Git com modificações não consolidadas da sessão Trace:** Existem arquivos modificados/untracked (`backend/lib/trace/`, `docs/mds/MODULE_TRACE.md`, `infra/sql/28_trace_module_i18n.sql`, `backend/server.js`, `frontend/main.js`, `frontend/index.html`, `frontend/styles.css`) que precisam ter a migração `28_trace_module_i18n.sql` verificada no banco, testes unitários/E2E validados e commit limpo antes de mexer no módulo ESQ.
   - **P0.2 — Paridade de índices de documentação:** `docs/README.md` ainda não lista os novos documentos (`MODULE_TRACE.md`, `FRAMEWORK_DIAGRAMAS_UNIFILARES.md`, `ROADMAP_ETAPAS_GATEKEEPER.md`, `AI_CONTEXT_AND_AGENTS.md`).
   - **P0.3 — Vista `demo_feeder_central` sem vínculo completo GIS para a Trilha:** No modo Trilha, apenas vistas cujos nós têm `equipment_id` preenchido (como `demo_tree_se` após o SQL `27` ou `demo_feeder_central` se o SQL `17` tiver sido aplicado) conseguem traçar caminhos sem exibir aviso de falta de equipamento.

---

## 3. Detalhamento das Etapas, Entregáveis e Travas Gatekeeper

---

### ✅ ETAPA 0 — Consolidação da Base, Contexto de IA e Fechamento do Marco Trace (CONCLUÍDA)

- **Objetivo:** Organizar a casa, blindar o contexto para uso multi-IA sem risco ao servidor/banco compartilhado, validar e consolidar o módulo Trace (`27` + `28`) e estabelecer a documentação funcional/técnica mestre.
- **Agentes Líderes:** `tiago-tester`, `ines-infra`, `pedro-postgis`.
- **Entregáveis da Etapa 0:**
  - [x] **E0.1:** Criação do contexto otimizado para IA (`AGENTS.md`, `GEMINI.md`, `.cursorrules`) e definição dos 6 agentes especialistas nomeados (`ana-funcional`, `carlos-web-diagramas`, `pedro-postgis`, `ines-infra`, `tiago-tester`, `helena-scada-gis`).
  - [x] **E0.2:** Criação dos skills de divulgação progressiva em `.agents/skills/` (`unifilar-diagram-framework`, `shared-env-postgis-safety`, `stage-gatekeeper`).
  - [x] **E0.3:** Criação da Especificação Funcional e Técnica do Framework de Diagramas e Unifilares (`docs/mds/FRAMEWORK_DIAGRAMAS_UNIFILARES.md`) e deste Roadmap Gatekeeper (`docs/mds/ROADMAP_ETAPAS_GATEKEEPER.md`).
  - [x] **E0.4:** Scripts `17_schematic_link_poc_equipment.sql` (atualizado para vincular também o transformador `seq_no = 3`), `27_schematic_hierarchy_tree.sql` e `28_trace_module_i18n.sql` validados e aplicados de forma idempotente no PostGIS (`:5433`) sem qualquer restart.
  - [x] **E0.5:** Suíte completa de **50 testes unitários (`node:test`) aprovada (50 pass, 0 fail)** e endpoints `/api/trace/path` e `/api/schematic/views` validados em execução.
  - [x] **E0.6:** Commit Git consolidado do módulo Trace + Governança e Contexto de IA.
- **✅ Status Gatekeeper:** **ETAPA 0 APROVADA E ENCERRADA.** Etapa 1 desbloqueada.

---

### ✅ ETAPA 1 — Núcleo Conectivo Canônico GIS & Estados Operacionais de Rede (CONCLUÍDA)

- **Objetivo:** Enriquecer o cadastro e a API `gis.equipment` / `schematic` para fornecer todos os metadados que um diagrama unifilar humano precisa: códigos operacionais claros, tipos completos de equipamentos de manobra (Subestação, Alimentador, Disjuntor, Religador, Chave Seccionadora NF, Chave de Socorro NA, Fusível, Transformador), estados atuais vs estados normais (`status_0..3` vs `normal_status_0..3`), tags de bloqueio (`monitoring_status_id` / `props`) e contagem agregada de consumidores/ordens por equipamento.
- **Agentes Líderes:** `pedro-postgis`, `ana-funcional`, `tiago-tester`.
- **Entregáveis da Etapa 1:**
  - [x] **E1.1:** Migração SQL idempotente (`infra/sql/29_gis_unifilar_operational_metadata.sql`) aplicada no PostGIS (`:5433`), adicionando tipos em `ref.equipment_type` (`breaker`, `recloser`, `switch_nc`, `tie_switch_no`, `fuse`, `transformer`, `substation`, `feeder`), tabela `ref.monitoring_status` (`telemetered`, `no_comm`, `hold_tag`, `manual_local`) e massa de demonstração realista com Religador NF (`POC_DEMO_RL_Leste_201`), Chave NA de Socorro (`POC_DEMO_CH_NA_Socorro_01`) e Chave Seccionadora em abertura anormal com Tag de Bloqueio SCADA (`POC_DEMO_CH_Oeste_305`).
  - [x] **E1.2:** Módulo `backend/lib/schematic/enrichOperationalState.js` integrado a `GET /api/schematic/views/:id`, `GET /api/schematic/hierarchy`, `GET /api/trace/path` e `GET /api/equipment/:id`, retornando `operational_state` (`state_kind`, `badge_code`, `is_abnormal_state`, `is_tie_switch`, `has_hold_tag`, `phases`) e `downstream_rollup` (`total_consumers_downstream`, `total_open_orders_downstream`, `is_deenergized_downstream`).
  - [x] **E1.3:** Testes unitários puros em `backend/lib/schematic/enrichOperationalState.test.js` (**56 testes unitários totais aprovados, 0 falhas**).
- **✅ Status Gatekeeper:** **ETAPA 1 APROVADA E ENCERRADA.** Etapa 2 (Entregável Principal: Framework Didático de Diagramas e Unifilares) desbloqueada.

---

### ✅ ETAPA 2 — ENTREGÁVEL PRINCIPAL: Framework Didático de Diagramas de Rede e Unifilares (UI + Motor Visual) (CONCLUÍDA)

- **Objetivo:** Transformar a aba **ESQ** no **Framework Didático de Diagramas de Rede e Unifilares** completo, com renderização visual clara para humanos, layout ortogonal de tronco + ramais/galhos, simbologia técnica padronizada, destaque de anomalias e vínculo bidirecional Mapa ↔ Diagrama.
- **Agentes Líderes:** `carlos-web-diagramas`, `ana-funcional`, `tiago-tester`.
- **Entregáveis da Etapa 2:**
  - [x] **E2.1:** Motor de Layout Didático (`backend/lib/schematic/buildDidacticLayout.js` + renderizador no frontend `frontend/main.js` e `frontend/styles.css`):
    - **Vista em Galhos Ortogonais (`#esq-mode-branches`) e Unifilar (`#esq-mode-ladder`):** Espinha dorsal do alimentador com derivações laterais claras (Fonte/SE → Ramal Leste, Ramal Oeste e Fronteira de Socorro NA).
    - **Simbologia Visual Didática:** Ícones inequívocos para Subestação (`⚡`), Disjuntor/Chave NF (`⊠`), Religador (`⏻`), Chave NA de Socorro (`⧖` com fronteira tracejada), Transformador (`⎍`) e Consumidor/Carga (`⌂`).
  - [x] **E2.2:** Painel de Legenda Didática Interativa (`.esq-didactic-legend`) e Filtro Rápido (`#esq-filter-abnormal` — «Destacar anomalias / LOTO»).
  - [x] **E2.3:** Sincronismo Bidirecional Completo (Regra de Ouro 2.0):
    - Do Diagrama → Mapa: botão «Ir para o Mapa» em qualquer nó/chave/hop centraliza e destaca o ativo no Leaflet com vias e bairros.
    - Do Mapa / Ordem OMS → Diagrama: botão «Ver no Unifilar» (`.oper-detail-eq-esq`) na ficha de equipamento da Ordem OMS abre a aba ESQ em modo Galhos, seleciona a vista correspondente e destaca o ativo no inspector.
  - [x] **E2.4:** Ficha de Inspeção Rápida no Diagrama (`#esq-node-inspector`) exibindo estado SCADA, fases `[A B C]` (atual vs normal), consumidores/OS a jusante e plano de isolamento.
  - [x] **E2.5:** Suíte de testes unitários em `backend/lib/schematic/buildDidacticLayout.test.js` (**60 testes unitários totais aprovados, 0 falhas**).
- **✅ Status Gatekeeper:** **ETAPA 2 APROVADA E ENCERRADA.**

---

### ✅ ETAPA 3 — Simulação de Manobras, Isolamento de Falhas e Transferência de Carga (Chave NA) (CONCLUÍDA)

- **Objetivo:** Permitir que o operador humano interaja com o diagrama unifilar para alterar/simular o estado de uma chave (Abrir/Fechar, Restaurar Normal e aplicar/retirar Tag de Bloqueio SCADA LOTO), recalculando instantaneamente o trecho desenergizado, os clientes interrompidos e o plano de isolamento/socorro.
- **Agentes Líderes:** `ana-funcional`, `carlos-web-diagramas`, `pedro-postgis`.
- **Entregáveis da Etapa 3:**
  - [x] **E3.1:** Endpoint `PATCH /api/equipment/:id/state` + função pura `validateAndComputeSwitchTransition` que atualiza `status_0..3` / `monitoring_status_id`, emite `gis.equipment.state.switched` em `events.event` e recalcula o estado de energização dos ativos a jusante (`computeClientUpstreamMap` / `buildDidacticLayout`).
  - [x] **E3.2:** Assistente Visual de Isolamento e Socorro (`computeIsolationAndRestorationPlan` + recomendação no `#esq-node-inspector`): indica qual chave a montante isolar e qual chave NA de socorro manobrar.
  - [x] **E3.3:** Trava de segurança de Bloqueio SCADA (`Hold Tag / LOTO`): bloqueia manobras de abertura/fechamento com HTTP `409 HOLD_TAG_LOCKED` e desabilita botões de manobra na UI enquanto o bloqueio LOTO estiver ativo.
- **✅ Status Gatekeeper:** **ETAPA 3 APROVADA E ENCERRADA.** Etapa 4 desbloqueada.

---

### ✅ ETAPA 4 — Convergência Operacional OMS + MWM + Auditoria (4 Pilares Consolidados) (CONCLUÍDA)

- **Objetivo:** Fechar o ciclo completo entre o Diagrama Unifilar (ESQ), a Grelha de Ordens (OMS), as Equipes em Campo (MWM) e a Trilha de Auditoria (AUD).
- **Agentes Líderes:** `ana-funcional`, `pedro-postgis`, `tiago-tester`.
- **Entregáveis da Etapa 4:**
  - [x] **E4.1:** Ao abrir/disparar uma chave no Unifilar (ou receber chamadas em `oms.call`), refletir a contagem real de clientes interrompidos e CHI estimado (`loadIndLivePanel()` + `loadEquipmentRollupContext()`).
  - [x] **E4.2:** Exibir no próprio nó do Diagrama Unifilar o badge da equipe MWM atribuída (`🚐 EQ-...`) e OS abertas (`📋 OS`) no `renderDidacticNodeCard`.
  - [x] **E4.3:** Completar a pesquisa e correlação na aba **AUD** (`audit.operations_row_archive` + diário imutável `events.event` em `#audit-events-tbody`) para auditar quem manobrou cada chave e quem editou cada ordem.
  - [x] **E4.4:** Conexão real das abas de suporte (**DMS** `#dms-live-root`, **IND** `#ind-live-root`, **SMT** `#smt-live-root`) aos dados vivos do banco e da API (eliminando placeholders estáticos desconectados).
- **✅ Status Gatekeeper:** **ETAPA 4 APROVADA E ENCERRADA.** Etapa 5 desbloqueada.

---

### ✅ ETAPA 5 — Integração de Contingência: Smallworld GE / Oracle Spatial & SCADA / BOTs (CONCLUÍDA)

- **Objetivo:** Viabilizar o TabGis como sistema real de contingência ou complementar nas concessionárias, criando o pipeline padronizado de importação de rede (Smallworld/Oracle → TabGis) e o webhook/ingestão de eventos SCADA.
- **Agentes Líderes:** `helena-scada-gis`, `pedro-postgis`, `ines-infra`.
- **Entregáveis da Etapa 5:**
  - [x] **E5.1:** Contrato e motor de importação idempotente de topologia externa (`backend/lib/import/importExternalNetwork.js` + `backend/lib/import/importExternalNetwork.test.js` + rota `POST /api/contingency/import-network`) capaz de receber pacotes exportados do Smallworld GE (EO/Water/Gas/PNI) e Oracle Spatial (`SDO_GEOMETRY` 2001/2002) e popular `gis.equipment` e hierarquias automaticamente.
  - [x] **E5.2:** Endpoint de ingestão SCADA/BOT (`POST /api/scada/telemetry-event` + `validateScadaTelemetryEvent`) que recebe alarmes/estados (`equipment_code`, `status_1..3`, `active_power_kw`, `reactive_power_kvar`, `flow_ls`, `pressure_mca`, `flow_nm3h`, `pressure_bar`, `optical_power_dbm`, `hold_tag`), atualiza a rede e publica no diário `events.event`.
  - [x] **E5.3:** Documentação completa de mapeamento de classes Smallworld (`eo_circuit_source`, `eo_isolating_eqpt`, `eo_power_xfrmr`, `eo_cable_segment_inst`, `ws_*`, `gd_*`, `mit_*`), Oracle `SDO_GEOMETRY` e SCADA em [`docs/mds/CONTINGENCY_SMALLWORLD_ORACLE_SCADA.md`](./CONTINGENCY_SMALLWORLD_ORACLE_SCADA.md).
- **✅ Status Gatekeeper:** **ETAPA 5 APROVADA E ENCERRADA.** Etapa 6 desbloqueada.

---

### ✅ ETAPA 6 — Expansão Multi-Utilities: Água, Gás e Telefonia/FTTH (CONCLUÍDA — ROADMAP 100% ENTREGUE)

- **Objetivo:** Demonstrar na prática que o mesmo Framework de Diagramas de Rede e Unifilares opera perfeitamente para **Água**, **Gás** e **Telefonia (FTTH)** apenas selecionando o domínio (`utility_domain`) na UI/Vista.
- **Agentes Líderes:** `ana-funcional`, `carlos-web-diagramas`, `helena-scada-gis`.
- **Entregáveis da Etapa 6:**
  - [x] **E6.1:** Seed idempotente (`infra/sql/30_multi_utility_views_water_gas_telecom.sql`) criando 3 redes didáticas completas no banco PostGIS:
    1. **Água (`demo_water_adutora`, `water`):** `ETA Centro` → `Adutora Norte DN600` → `VM-101 Leste (NF)` → `VRP-102 DMC Jardins` | `VM-205 Oeste (Parcial+LOTO)` → `VRP-206 DMC Consolação` | `VF-Socorro-01 Fronteira DMC (NA)` (com vazão `L/s` e pressão `mca`).
    2. **Gás (`demo_gas_citygate`, `gas`):** `City Gate SP-01` → `Coletor Aço MP 12"` → `VB-10 Leste (NF)` → `ERP Mooca-11` | `VB-20 Oeste (Bloqueio+LOTO)` → `ERP Bela Vista-21` | `VB-Bypass-NA-01 Anel MP (NA)` (com vazão `Nm³/h` e pressão `bar`).
    3. **Telecom (`demo_telecom_ftth`, `telecom`):** `POP Sé OLT-01` → `DIO Feeder 144F` → `CEO-04 Leste` → `CTO Paulista-101` | `Splitter Oeste 1:16 (LOS Fibra B + LOTO)` → `CTO Barra Funda-206` | `Chave Óptica Anel Proteção (NA)` (com potência óptica `dBm` e atenuação `dB`).
  - [x] **E6.2:** Dicionário polimórfico de símbolos e unidades no Framework Unifilar (`resolveViewUtilityDomain`, `resolveDomainTelemetryUnits` em `frontend/main.js`, adaptando grandezas primárias/secundárias e cabeçalhos conforme `utility_domain`).
  - [x] **E6.3:** Filtro por setor (`#esq-domain-filter`: `Todos os Setores | ⚡ Energia Elétrica | 💧 Água & Saneamento | 🔥 Gás Canalizado | 🌐 Telecom / FTTH`) na aba ESQ e integração multi-setor nas abas DMS e SMT.
- **✅ Status Gatekeeper:** **ETAPA 6 APROVADA E ENCERRADA. ROADMAP COMPLETO (ETAPAS 0 A 6 CONCLUÍDAS).**

---

## 4. Registro de Auditoria de Etapas (Histórico do Gatekeeper)

| Data | Etapa | Ação / Iteração | Parecer do Gatekeeper |
| :--- | :--- | :--- | :--- |
| 2026-11-12 | **Etapa 0** | Mapeamento completo do projeto, criação de `AGENTS.md`, `GEMINI.md`, `.cursorrules`, 6 agentes especialistas nomeados, skills `.agents/skills/` e especificações `FRAMEWORK_DIAGRAMAS_UNIFILARES.md` + `ROADMAP_ETAPAS_GATEKEEPER.md`. | **Etapa 0 concluída (100%).** SQLs `17`/`27`/`28` validados no PostGIS, 50 testes unitários verdes (`0 fail`), API `/api/trace/path` validada e commit Git consolidado (`2409103`). **Etapa 1 liberada.** |
| 2026-11-12 | **Etapa 1** | Migração `29_gis_unifilar_operational_metadata.sql` (`ref.equipment_type` expandido, `ref.monitoring_status`, Religador NF, Chave NA Socorro, Chave Seccionadora em abertura anormal + Tag SCADA), módulo `enrichOperationalState.js` (`classifyEquipmentOperationalState` + `computeDownstreamRollup`) integrado às rotas `/api/schematic/*`, `/api/trace/path` e `/api/equipment/:id`, e suíte de testes `enrichOperationalState.test.js`. | **Etapa 1 concluída (100%).** **56 testes unitários verdes (`0 fail`)**, banco PostGIS atualizado sem restart. **Etapa 2 (Framework Visual Didático de Diagramas e Unifilares) liberada.** |
| 2026-11-12 | **Etapa 2 & Etapa 3** | Motor `buildDidacticLayout.js` (raias ortogonais Fonte/Leste/Oeste/Socorro NA, propagação de fase aberta a jusante, `validateAndComputeSwitchTransition` com trava LOTO e `computeIsolationAndRestorationPlan`), rota `PATCH /api/equipment/:id/state` com emissão em `events.event`, UI didática completa em `frontend/index.html`, `frontend/styles.css` e `frontend/main.js` (modos Trilha, Unifilar e Galhos, filtro de anomalias, legenda semântica, inspector com simulador de manobra e vínculo bidirecional «Ver no Unifilar» ↔ «Ir para o Mapa»). | **Etapas 2 e 3 concluídas (100%).** **60 testes unitários verdes (`0 fail`)**. **Etapa 4 liberada.** |
| 2026-11-12 | **Etapa 4, Etapa 5 & Etapa 6** | Convergência OMS/MWM/DMS/IND/SMT/AUD (fim dos placeholders estáticos, badges de equipe MWM nos nós do unifilar e diário `events.event` na aba AUD), Ponte de Contingência Legado (`importExternalNetwork.js`, `POST /api/contingency/import-network`, `POST /api/scada/telemetry-event`, doc `CONTINGENCY_SMALLWORLD_ORACLE_SCADA.md`) e Expansão Multi-Utility (`30_multi_utility_views_water_gas_telecom.sql` com vistas completas para Água `L/s · mca`, Gás `Nm³/h · bar` e Telecom `dBm · dB` + filtro `#esq-domain-filter`). | **Etapas 4, 5 e 6 concluídas (100%).** **65 testes unitários verdes (`0 fail`)** e 5 vistas esquemáticas multi-utility ativas no PostGIS. **Roadmap 100% concluído.** |
| 2026-11-25 | **Pós-roadmap (Fase 2 UX)** | Isolamento de guias Operação: overlays do mapa e detalhe CCC exclusivos por aba (`activateOperacaoTab` / `syncOperacaoMapOverlaysForTab`); botão de rotas MWM relocado para a guia Equipes; mapa de calor OMS e proxy Open-Meteo já em produção local. | **Não reabre etapas 0–6.** Entrega de higiene UX alinhada a D3/A2 (evitar sobreposição OMS×MWM×AUD no mapa e no CCC). |
| 2026-11-25 | **Pós-roadmap (GIS / Topologia)** | Domínio **Rede & Topologia**: seed `32_network_spans_on_vias_multi_domain.sql` (malha multi-domínio encaixada em vias), SLD por `utility_domain`, guia TOP + filtro Camadas, `GET /api/topology/spans?utility_domain=`, i18n `33_`. | **Não reabre etapas 0–6.** Consolida o domínio espacial da rede sobre o landbase viário. |
| 2026-11-25 | **Pós-roadmap (ESQ / UX)** | Unifilar de mercado: no detalhe OMS a **ficha da ordem precede** o diagrama; escada compacta Fonte→Foco (`buildOrderNetworkContextHtml`); grafo/árvore só em «avançado»; ESQ por defeito em modo **Unifilar** (ladder) com menos ruído visual. | **Não reabre etapas 0–6.** Resposta a feedback de complexidade do unifilar no CCC. |
| 2026-11-25 | **Pós-roadmap (Docs / Cadastro)** | Documento mestre [`API_SYSTEM_FUNCTIONAL_TECHNICAL.md`](./API_SYSTEM_FUNCTIONAL_TECHNICAL.md): catálogo de tabelas (ordens, rede, topologia, equipas, calendários, clima) + API implementada vs contrato de cadastro estável; rota `GET /api/schematic/views/by-equipment`; UI OMS deixa de forçar unifilar demo partilhado. | **Não reabre etapas 0–6.** Base para versão estável de cadastro. |
| 2026-11-25 | **Pós-roadmap (ESQ / Fluxo ABCD)** | Unifilar didático claro: seta de fluxo Fonte→Manobra→Carga, faixas **A B C D** (fases energia / tubulações água-gás / canais telecom), filtro `selectKeyNodesForClearFlow` (omite trechos e alimentadores limpos), i18n `34_esq_clear_flow_abcd_i18n.sql`, contexto OMS com os mesmos tracks. | **Não reabre etapas 0–6.** Resposta directa ao pedido de diagrama mais legível sem cada trecho. |
| 2026-11-25 | **Pós-roadmap (GIS / Massa realista)** | `35_realistic_mv_network_mass.sql`: corrige 402 `TR-*` (eram `substation`) → `transformer` + `parent_equipment_id`; backbone `MV_REAL_*` (SE + 3 AL + DJ/RL/CH/FU/TR + 2 NA); spans `NET_MV_*` encaixados em vias; vista `mv_real_se_centro`; extras água/gás/telecom. | **Não reabre etapas 0–6.** Massa operacional para mapa TOP/ESQ/OMS sem reinício de serviços. |
| 2026-11-25 | **Pós-roadmap (OMS / UX)** | `GET /api/schematic/views/by-equipment` resolve por antecessor (`match_mode=ancestor`); detalhe OMS mostra unifilar via montante (ex. TR-D* → RL-201); tabs Operação compactas (siglas, grid 9). | **Não reabre etapas 0–6.** Elimina falso «sem vista» para activos com pai no unifilar. |
| 2026-11-25 | **Pós-roadmap (ESQ / Grafo)** | Módulo dedicado `frontend/modules/primary-network-graph/` (layout → route → render) + doc `MODULE_PRIMARY_NETWORK_GRAPH.md`; substitui Bézier cruzadas por H–V–H ortogonal com canais e ABCD; SQL `36_` corrige arestas da vista realista. | **Não reabre etapas 0–6.** Qualidade visual do grafo primário. |
| 2026-11-25 | **Pós-roadmap (ESQ / Grafo v2)** | Layout **focus_path** vertical (refs PowSyBl SLD/NAD + ELK Layered); toolbar **Destacar caminho** / rede completa; grafo sobe para imediatamente abaixo do detalhe da OS; ABCD sem duplicar. | **Não reabre etapas 0–6.** Legibilidade COI. |
| 2026-11-25 | **Pós-roadmap (UX / responsivo)** | Tabs Operação: chips 36–40px (flex-wrap / scroll em ≤720px) em vez de grelha 9 fina; grafo SVG à esquerda sem esticar; toolbar do grafo em chips tocáveis. | **Não reabre etapas 0–6.** Base para telemóvel. |
| 2026-11-25 | **Pós-roadmap (ESQ / SLD)** | Unifilar estilo barramento/ramos (símbolos compactos); tooltip hover Nome/Estado/Clientes/Fases; i18n EN/PT/ES/IT (`37_primary_graph_sld_tooltip_i18n.sql`); módulo v3. | **Não reabre etapas 0–6.** Alinhado a diagramas unifilares de referência. |
| 2026-11-26 | **Pós-roadmap (ESQ / SLD IEC v3.1)** | Biblioteca `symbols.js` (disjuntor ×, seccionador, religador R+arco, fusível, trafo IEC, NA, LOTO); layout tronco + barramento + cadeias de ramo (filhos directos ≤3 hops); legenda de glyphs; i18n tipos `38_`; módulo **v3.1.0**. | **Não reabre etapas 0–6.** Dedicação ao unifilar profissional (clareza de chaves/equipamentos). |
| 2026-11-26 | **Pós-roadmap (GIS / Massa densa)** | `39_dense_mv_two_circuits_100.sql`: 2 circuitos × **100 eq** (`MV_D1_*`/`MV_D2_*`) + 4 NA; spans `NET_MD_*` em vias; vistas `mv_dense_circuito_norte/sul`; religa 400 WO ao longo dos trafos. | **Não reabre etapas 0–6.** Base para stress do unifilar (~100 nós/circuito). |
| 2026-11-26 | **Pós-roadmap (ESQ / SLD v3.2)** | Layout passa a colocar **todos** os nós da vista (árvore); default «rede completa» ON; preferência `mv_dense_*`; arestas pai→NA = `trunk` (socorro cruzado = `tie_open`). | **Não reabre etapas 0–6.** Corrige unifilar que só mostrava o caminho do foco. |
| 2026-11-26 | **Pós-roadmap (ESQ / SLD v3.3 camadas)** | Progressive disclosure: `classify.js` primário/secundário; tronco limpo (17 primários); chips `▸ ramais`; secundários ocultos por defeito; sem setas/diagonais NA; i18n `40_`. | **Não reabre etapas 0–6.** Resposta à poluição visual do grafo denso. |
| 2026-11-26 | **Pós-roadmap (IA / Skill Energia SLD)** | Skill `.agents/skills/energy-unifilar-sld-specialist/` (SKILL + reference + visual-qa + TRAINING + `visual_qa_sld.mjs`); registo em `AI_CONTEXT_AND_AGENTS.md`; ponte desde `unifilar-diagram-framework`. | **Não reabre etapas 0–6.** Institucionaliza QA visual e recomendações obrigatórias por entrega. |
| 2026-11-26 | **Pós-roadmap (ESQ / SLD v3.4 visual)** | Spine por profundidade; trilho do tronco; labels compactos (detalhe no hover); reflow ao expandir ramais; forks laterais. Módulo **v3.4.0**. | **Não reabre etapas 0–6.** Resposta às recomendações de visualização do skill Energia. |
| 2026-11-26 | **Pós-roadmap (IA / Skill recomendações longas)** | `recommendations-backlog.md` + SKILL §6 exige parágrafos especialistas (problema/fundamento/código/aceite); TRAINING T4 actualizado. | **Não reabre etapas 0–6.** Eleva a qualidade do fecho de entregas SLD. |
| 2026-11-26 | **Pós-roadmap (ESQ / SLD v3.5 visual P1)** | Degraus de ramal, halo LOTO/ABERTO, chips de risco, painel fronteira NA, semantic zoom spine. Módulo **v3.5.0**. | **Não reabre etapas 0–6.** Implementa R1–R4+R6 do backlog Energia. |
| 2026-11-26 | **Pós-roadmap (ESQ / SLD v3.6)** | SQL `41_` peer feeder NA; mini-spine forks; scroll foco/LOTO; E2E `sld_energy_dense.spec.ts`. Módulo **v3.6.0**. | **Não reabre etapas 0–6.** Fecha R4 canónico + R5 parcial + âncora COI + R7 leve. |
| 2026-11-26 | **Pós-roadmap (ESQ / SLD v3.7)** | Promover/restaurar tronco; chips VIP/OS; i18n `42_`; E2E reforçado (promote, bay, tie, halo). Módulo **v3.7.0**. | **Não reabre etapas 0–6.** Fecha R5 (promover) + R9 parcial + R7 contrato código. |
| 2026-11-26 | **Pós-roadmap (ESQ / SLD v3.8)** | Bay SE; SQL `43_` `is_critical`; rollup críticos; harness + E2E screenshots 3 estados. Módulo **v3.8.0**. | **Não reabre etapas 0–6.** Fecha R8 leve + R9 cadastral + R7 harness. Pendente reload API. |
| 2026-11-26 | **Pós-roadmap (ESQ / SLD v3.8.2)** | Reload API VIP live (36); bay promote em `mv_real_se_centro`; harness interactivo; E2E 3/3 PASS (Playwright Docker). Módulo **v3.8.2**. | **Não reabre etapas 0–6.** Fecha R8 promote desde bay + R9 live + R7 evidência. |
| 2026-11-26 | **Pós-roadmap (ESQ / SLD v3.9)** | Bay chain DJ/RL; overlay HTML promote; tooltip VIP + `critical_sample_names`; i18n `44_`. Módulo **v3.9.0**. | **Não reabre etapas 0–6.** Fecha R8 cadeia bay + R9 tip. Pendente reload API p/ nomes. |
| 2026-11-26 | **Pós-roadmap (QA / Domain testers + VIP live)** | Skill `domain-qa-testers` (4 personas); reload API VIP samples; bay hops só DJ/RL (**v3.9.1**). | **Não reabre etapas 0–6.** Institucionaliza QA multi-utility sob `tiago-tester`. |
| 2026-11-26 | **Pós-roadmap (ESQ / SLD v3.10 + domain smoke)** | Células bay; smoke water/gas/telecom; VIP canónico `45_`; E2E 7/7. Módulo **v3.10.0**. | **Não reabre etapas 0–6.** Fecha célula bay + QA multi-domínio leve. |
| 2026-11-26 | **Pós-roadmap (ESQ / SLD v3.11 + CI)** | Geo golden rule; kinds multi-utility; `voltage_kv`; volumes API no compose; CI `sld-e2e`; E2E 9/9. Módulo **v3.11.0**. | **Não reabre etapas 0–6.** Fecha R7 CI + regra de ouro harness + QA domínio. |
| 2026-11-26 | **Pós-roadmap (Infra / API volumes)** | Recreate autorizado `infra-api-1` com mounts `server.js`+`lib` (ro). Sem `docker cp`. | **Não reabre etapas 0–6.** Só API; DB/web intactos. |
| 2026-11-26 | **Pós-roadmap (ESQ / SLD v3.12)** | Glyphs OLT/ERP/CTO/ETA/CityGate; `TabGisActivateOperacaoTab` + tab-bar scroll; E2E OMS ESQ estável (stub Leaflet offline); i18n `49_`; compose `node --watch` + `reload-api-light.sh` (recreate `--watch` pendente). E2E **10/10**. Módulo **v3.12.0**. | **Não reabre etapas 0–6.** Fecha glyphs multi-utility + E2E OMS ESQ. |
| 2026-11-26 | **Pós-roadmap (ESQ / SLD v3.12.1)** | Bridge Leaflet offline em produção; legenda por `utility_domain`; `vendor-leaflet.sh`; asserts glyphs domain smoke. E2E **10/10**. Módulo **v3.12.1**. | **Não reabre etapas 0–6.** Contingência CDN + QA multi-utility. |
| 2026-11-27 | **Pós-roadmap (OMS / Grid v2)** | Grelha de ordens configurável (`omsGridColumns.js`): prioridade e visibilidade no menu de contexto do cabeçalho; colunas ocultas em ecrã estreito; Mapa+Código pinados; Folha só com espaço; ícones telefonista (callback) + telefone vermelho (reclamações); i18n `50_`. | **Não reabre etapas 0–6.** Foco operacional estrutura + dados de OS. |
| 2026-11-27 | **Pós-roadmap (OMS / Mapa selecção)** | Marcador ▲ com Nº; vermelho=interrupção / verde=energia; seta saltitante + linha `is-selected` ao clicar Mapa; i18n `51_`. | **Não reabre etapas 0–6.** Clareza de selecção com muitas OS no mapa. |
| 2026-11-27 | **Pós-roadmap (OMS / Filtros + tabs top)** | Tabs curtas na topbar; filtros Org/Início≥/Prioridade/Base/Estado/Tipo sobre a grelha; i18n `52_`. | **Não reabre etapas 0–6.** UX operacional da grelha de OS. |
| 2026-11-27 | **Pós-roadmap (OMS / Multi-select + Chamadas)** | Multi-selecção Org/Base/Estado/Tipo (OMS) + filtros MWM; subnav Ordens/Chamadas; `GET /api/oms/calls` sobre `work_order_complaint` (schema `oms.call` canónico vazio); i18n `53_`. | **Não reabre etapas 0–6.** Gestão de chamadas na POC; recreate API pendente p/ rota viva. |
| 2026-11-27 | **Pós-roadmap (OMS / Limpar UX)** | `.oms-filter__clear` com pointer + highlight; confirmação antes de limpar filtros; i18n `54_`. | **Não reabre etapas 0–6.** Corrige cursor bloqueado herdado de `.mock-btn`. |
| 2026-11-27 | **Pós-roadmap (Docs / Portfólio)** | README raiz + `PORTFOLIO_SHOWCASE` + `GETTING_STARTED` + 12 prints em `docs/assets/portfolio/` (`capture-portfolio.mjs`, URL LAN `192.168.0.100`). | **Não reabre etapas 0–6.** Propaganda / utilização do repositório. |
| 2026-11-27 | **Pós-roadmap (Docs / Manual)** | `MANUAL_UTILIZACAO.md`; prints OMS/Camadas melhorados (`13`/`14`/`15c`/`17`); galeria README actualizada. | **Não reabre etapas 0–6.** Manual do operador + evidência visual. |
| 2026-11-27 | **Pós-roadmap (Docs / Unifilar+Basemap)** | Manual ESQ detalhado; fotos satélite online Esri vs offline MBTiles/GeoSampa; SLD `28_`. | **Não reabre etapas 0–6.** Resposta a pedido de detalhe unifilar e mapas com fotos. |

