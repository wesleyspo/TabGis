# TabGis — Plano Diretor em Etapas & Governança Gatekeeper (Anti-Pulo de Etapas)

> **DOCUMENTO DE GOVERNANÇA DE EXECUÇÃO OBRIGATÓRIA**  
> **Última Atualização:** 2026-11-12  
> **Regra de Ouro de Gestão:** Nenhuma etapa posterior pode ser iniciada enquanto houver pendências abertas na etapa atual. Os agentes **`tiago-tester`**, **`ana-funcional`** e **`pedro-postgis`** possuem poder de veto automático para bloquear avanços prematuros e justificar tecnicamente/funcionalmente as pendências.

---

## 1. Visão Geral da Jornada da POC ao Produto Multi-Utilities

```mermaid
flowchart LR
    E0["ETAPA 0<br/>Higiene de Base, Git &<br/>Contexto de IA<br/>(CONCLUÍDA ✅)"] --> E1["ETAPA 1<br/>Núcleo Conectivo GIS<br/>& Estado Operacional<br/>(LIBERADA 🟢)"]
    E1 --> E2["ETAPA 2<br/>ENTREGÁVEL PRINCIPAL:<br/>Framework Unifilar Didático<br/>(Bloqueada 🔒)"]
    E2 --> E3["ETAPA 3<br/>Motor de Manobras,<br/>Isolamento & Socorro NA<br/>(Bloqueada 🔒)"]
    E3 --> E4["ETAPA 4<br/>Fechamento do Ciclo OMS<br/>+ MWM + Auditoria<br/>(Bloqueada 🔒)"]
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

### 🟢 ETAPA 1 — Núcleo Conectivo Canônico GIS & Estados Operacionais de Rede (ETAPA ATUAL ATIVA)

- **Objetivo:** Enriquecer o cadastro e a API `gis.equipment` / `schematic` para fornecer todos os metadados que um diagrama unifilar humano precisa: códigos operacionais claros, tipos completos de equipamentos de manobra (Subestação, Alimentador, Disjuntor, Religador, Chave Seccionadora NF, Chave de Socorro NA, Fusível, Transformador), estados atuais vs estados normais (`status_0..3` vs `normal_status_0..3`), tags de bloqueio (`monitoring_status_id` / `props`) e contagem agregada de consumidores/ordens por equipamento.
- **Agentes Líderes:** `pedro-postgis`, `ana-funcional`.
- **Entregáveis da Etapa 1:**
  - [ ] **E1.1:** Migração SQL idempotente (`29_gis_unifilar_operational_metadata.sql`) adicionando tipos de equipamento em `ref.equipment_type` (`breaker`, `recloser`, `switch_nc`, `tie_switch_no`, `fuse`, `transformer`, `substation`, `feeder`) e massa de demonstração realista com chaves NF, chave de socorro NA entre Alimentador Leste-01 e Alimentador Oeste-02, e um equipamento fora do estado normal.
  - [ ] **E1.2:** Endpoint ou enriquecimento de `GET /api/schematic/views/:id` e `GET /api/schematic/hierarchy` retornando para cada nó/equipamento:
    - Estado atual por fase (`status_0..3`) e estado normal (`normal_status_0..3`);
    - Flag calculada `is_abnormal_state` (`status_0 <> normal_status_0` ou fases desequilibradas);
    - Contagem direta e acumulada a jusante (*downstream rollup*) de consumidores (`consumers_count`, `critical_consumers_count`) e ordens OMS abertas (`open_orders_count`).
  - [ ] **E1.3:** Testes unitários puros para o cálculo de *downstream rollup* (clientes e ordens afetadas a jusante na árvore) e detecção de estado anormal.
- **🚫 Trava Gatekeeper (Por que você NÃO pode pular a Etapa 1 para ir direto ao visual da Etapa 2):**
  > **Justificativa (`pedro-postgis` & `ana-funcional`):** Um diagrama unifilar sem dados reais de estado normal vs. estado atual (`status_0..3` vs `normal_status_0..3`), sem tipos de chaves (Religador, Seccionadora, Chave NA de Socorro) e sem o cálculo de clientes/ordens a jusante seria apenas uma "ilustração estática". O valor para o operador humano no COI vem exatamente de bater o olho e saber que uma chave está fora do normal e quantos clientes/ordens dependem dela.

---

### 🔒 ETAPA 2 — ENTREGÁVEL PRINCIPAL: Framework Didático de Diagramas de Rede e Unifilares (UI + Motor Visual)

- **Objetivo:** Transformar a aba **ESQ** no **Framework Didático de Diagramas de Rede e Unifilares** completo, com renderização visual clara para humanos, layout ortogonal de tronco + ramais/galhos, simbologia técnica padronizada, destaque de anomalias e vínculo bidirecional Mapa ↔ Diagrama.
- **Agentes Líderes:** `carlos-web-diagramas`, `ana-funcional`, `tiago-tester`.
- **Entregáveis da Etapa 2:**
  - [ ] **E2.1:** Motor de Layout Didático (`backend/lib/schematic/buildDidacticLayout.js` + renderizador SVG/HTML no frontend):
    - **Vista Unifilar Ortogonal / Árvore:** Espinha dorsal do alimentador com derivações laterais claras (galhos Leste/Oeste, transformadores, cargas e chave de socorro NA na fronteira).
    - **Simbologia Visual Didática (SVG inline):** Ícones inequívocos para Subestação, Disjuntor/Religador (quadrado com contato fechado/aberto), Chave Seccionadora, Chave NA de Socorro (fronteira tracejada), Transformador (duplo círculo/bobina) e Consumidor/Carga.
  - [ ] **E2.2:** Painel de Legenda Didática Interativa e Filtros Rápidos no ESQ:
    - Legenda clara para humanos (Energizado NF, Aberto Anormal/Falha, Chave NA Socorro, Bloqueio/Tag SCADA, Com Ordem OMS).
    - Filtro rápido «Destacar Anomalias / Fora do Normal».
  - [ ] **E2.3:** Sincronismo Bidirecional Completo (Regra de Ouro 2.0):
    - Do Diagrama → Mapa: botão «Ir para o Mapa» em qualquer nó/chave/hop centraliza e destaca o ativo no Leaflet.
    - Do Mapa → Diagrama: botão «Ver no Unifilar / Trilha» na ficha do equipamento/ordem no mapa abre a aba ESQ e foca/pisca o cartão do equipamento no diagrama.
  - [ ] **E2.4:** Ficha de Inspeção Rápida no Diagrama (Drawer/Popover didático com fases `A/B/C`, grandezas `P/Q`, clientes servidos e ordens vinculadas).
  - [ ] **E2.5:** Suíte de testes unitários e E2E Playwright cobrindo os modos Unifilar, Árvore/Galhos e Trilha.
- **🚫 Trava Gatekeeper (Por que você NÃO pode pular a Etapa 2):**
  > **Justificativa (`carlos-web-diagramas` & `ana-funcional`):** Este é o **coração e principal entregável** solicitado para a POC. Sem a visualização unifilar didática, simbologia clara de estados e sincronismo bidirecional com o mapa, não há validação visual humana para sustentar manobras (Etapa 3) nem expansão para água/gás/telecom (Etapa 6).

---

### 🔒 ETAPA 3 — Simulação de Manobras, Isolamento de Falhas e Transferência de Carga (Chave NA)

- **Objetivo:** Permitir que o operador humano interaja com o diagrama unifilar para alterar/simular o estado de uma chave (Abrir/Fechar e colocar/remover Tag de Bloqueio SCADA), recalculando instantaneamente o trecho desenergizado, os clientes interrompidos e o plano de isolamento/socorro via Trilha.
- **Agentes Líderes:** `ana-funcional`, `carlos-web-diagramas`, `pedro-postgis`.
- **Entregáveis da Etapa 3:**
  - [ ] **E3.1:** Endpoint `PATCH /api/equipment/:id/state` (ou simulação de manobra) que atualiza `status_0..3` / `monitoring_status_id`, grava `oms.network_event` + `events.append_event` (`gis.equipment.switched`) e recalcula o estado de energização dos ativos a jusante.
  - [ ] **E3.2:** Assistente Visual de Isolamento no Diagrama Unifilar: dado um equipamento ou trecho com defeito, indica no diagrama qual chave a montante abrir para isolar o defeito e qual chave NA de socorro pode ser fechada para recompor o trecho são.
  - [ ] **E3.3:** Bloqueio de segurança (`Hold Tag` / Equipe em Campo): impedir fechamento de chave no sistema se houver flag de bloqueio de segurança ativa, exibindo alerta didático ao operador.
- **🚫 Trava Gatekeeper (Por que você NÃO pode pular a Etapa 3):**
  > **Justificativa (`ana-funcional`):** Um OMS real não apenas "mostra" a rede; ele apoia a decisão de manobra (abertura/fechamento de chaves e cálculo dinâmico de quem ficou sem fornecimento). Pular esta etapa impediria demonstrar o valor operacional do unifilar durante uma ocorrência.

---

### 🔒 ETAPA 4 — Convergência Operacional OMS + MWM + Auditoria (4 Pilares Consolidados)

- **Objetivo:** Fechar o ciclo completo entre o Diagrama Unifilar (ESQ), a Grelha de Ordens (OMS), as Equipes em Campo (MWM) e a Trilha de Auditoria (AUD).
- **Agentes Líderes:** `ana-funcional`, `pedro-postgis`, `tiago-tester`.
- **Entregáveis da Etapa 4:**
  - [ ] **E4.1:** Ao abrir/disparar uma chave no Unifilar (ou receber chamadas em `oms.call`), refletir a contagem real de clientes interrompidos (`customers_interrupted_current`, `chi`) na Ordem OMS vinculada.
  - [ ] **E4.2:** Exibir no próprio nó do Diagrama Unifilar o badge da equipe MWM atribuída (`EQ-ALPHA — Em deslocamento / No local`) com link direto para a rota na aba MWM.
  - [ ] **E4.3:** Completar a pesquisa e correlação na aba **AUD** (`audit.operations_row_archive` + `events.event`) para auditar quem manobrou cada chave e quem editou cada ordem.
  - [ ] **E4.4:** Limpeza ou conexão real das abas de suporte (**DMS**, **IND**, **SMT**) aos dados do banco (eliminando placeholders estáticos desconectados).
- **🚫 Trava Gatekeeper (Por que você NÃO pode pular a Etapa 4):**
  > **Justificativa (`tiago-tester`):** Não se pode integrar sistemas externos (Etapa 5) ou multiplicar domínios (Etapa 6) enquanto existirem abas com mocks estáticos ou desconexão entre a manobra no esquemático e a ordem de serviço no OMS.

---

### 🔒 ETAPA 5 — Integração de Contingência: Smallworld GE / Oracle Spatial & SCADA / BOTs

- **Objetivo:** Viabilizar o TabGis como sistema real de contingência ou complementar nas concessionárias, criando o pipeline padronizado de importação de rede (Smallworld/Oracle → TabGis) e o webhook/ingestão de eventos SCADA.
- **Agentes Líderes:** `helena-scada-gis`, `pedro-postgis`, `ines-infra`.
- **Entregáveis da Etapa 5:**
  - [ ] **E5.1:** Contrato e script de importação idempotente de topologia externa (`backend/lib/import/importExternalNetwork.js` + rota/CLI) capaz de receber um pacote JSON/GeoJSON/CSV exportado do Smallworld GE / Oracle (subestação, alimentadores, chaves, trafos, trechos e consumidores) e popular `gis.equipment`, `gis.network_span`, `tabgis_utilities_topo` e `schematic.network_view` automaticamente.
  - [ ] **E5.2:** Endpoint de ingestão SCADA/BOT (`POST /api/scada/telemetry-event`) que recebe alarmes/estados (`equipment_code`, `status_0..3`, `active_power_kw`, `reactive_power_kvar`, `tag`), atualiza a rede e publica no diário `events.event`.
  - [ ] **E5.3:** Documentação de mapeamento de classes Smallworld Electric Office (`eo_circuit_source`, `eo_isolating_eqpt`, `eo_power_xfrmr`, `eo_cable_segment_inst`) e Oracle `SDO_GEOMETRY` para o modelo TabGis.
- **🚫 Trava Gatekeeper (Por que você NÃO pode pular a Etapa 5):**
  > **Justificativa (`helena-scada-gis`):** Para posicionar a POC como sistema de contingência/complementar junto a empresas que usam Smallworld/Oracle/SCADA, é indispensável provar que uma extração de alimentador legado entra no TabGis e vira um diagrama unifilar didático automaticamente em segundos.

---

### 🔒 ETAPA 6 — Expansão Multi-Utilities: Água, Gás e Telefonia/FTTH

- **Objetivo:** Demonstrar na prática que o mesmo Framework de Diagramas de Rede e Unifilares opera perfeitamente para **Água**, **Gás** e **Telefonia (FTTH)** apenas selecionando o domínio (`utility_domain`) na UI/Vista.
- **Agentes Líderes:** `ana-funcional`, `carlos-web-diagramas`, `helena-scada-gis`.
- **Entregáveis da Etapa 6:**
  - [ ] **E6.1:** Seed idempotente (`30_multi_utility_views_water_gas_telecom.sql`) criando 3 redes didáticas completas:
    1. **Água (`water`):** ETA Centro → Adutora Norte → Válvula de Manobra VM-01 → VRP-02 (Redutora de Pressão) → DMC Jardins (com vazão `L/s` e pressão `mca`).
    2. **Gás (`gas`):** City Gate SP → Ramal Aço MP → Válvula de Bloqueio VB-10 → ERP-Centro → Rede PEAD Comercial (com vazão `Nm³/h` e pressão `bar`).
    3. **Telecom (`telecom`):** POP Sé (OLT-01) → Cabo Feeder 144F → CEO-04 → Splitter 1:16 → CTO-Barra-Funda → Clientes Fibra (com potência óptica `dBm` e atenuação `dB`).
  - [ ] **E6.2:** Dicionário polimórfico de símbolos e unidades no Framework Unifilar (adaptando ícones SVG, grandezas de aresta e rótulos de estados conforme `utility_domain` da vista selecionada).
  - [ ] **E6.3:** Filtro por setor (`Energia | Água | Gás | Telecom`) na aba ESQ e OMS.

---

## 4. Registro de Auditoria de Etapas (Histórico do Gatekeeper)

| Data | Etapa | Ação / Iteração | Parecer do Gatekeeper |
| :--- | :--- | :--- | :--- |
| 2026-11-12 | **Etapa 0** | Mapeamento completo do projeto, criação de `AGENTS.md`, `GEMINI.md`, `.cursorrules`, 6 agentes especialistas nomeados, skills `.agents/skills/` e especificações `FRAMEWORK_DIAGRAMAS_UNIFILARES.md` + `ROADMAP_ETAPAS_GATEKEEPER.md`. | **Etapa 0 concluída (100%).** SQLs `17`/`27`/`28` validados no PostGIS, 50 testes unitários verdes (`0 fail`), API `/api/trace/path` validada e commit Git consolidado. **Etapa 1 liberada.** |

