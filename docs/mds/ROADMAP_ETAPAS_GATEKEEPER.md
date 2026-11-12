# TabGis — Plano Diretor em Etapas & Governança Gatekeeper (Anti-Pulo de Etapas)

> **DOCUMENTO DE GOVERNANÇA DE EXECUÇÃO OBRIGATÓRIA**  
> **Última Atualização:** 2026-11-12  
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

