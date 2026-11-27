---
name: unifilar-diagram-framework
description: >-
  Use this skill when designing, implementing, or evolving the TabGis Didactic Network Diagram
  and Single-Line (Unifilar) Framework (module ESQ, Trace /api/trace/path, Schematic /api/schematic/*,
  SVG/Canvas topology rendering, SCADA switching states, or multi-utility expansion for Electric,
  Water, Gas, and Telecom).
---

# TabGis — Framework Didático de Diagramas de Rede e Unifilares

Este skill orienta os especialistas **`carlos-web-diagramas`**, **`ana-funcional`** e **`helena-scada-gis`** na construção e evolução do entregável central do TabGis: **um motor/framework de diagramas de rede e unifilares didático e visual para seres humanos**.

**QA por domínio (aceitação):** [domain-qa-testers](../domain-qa-testers/SKILL.md) — personas `qa-electric` / `qa-water` / `qa-gas` / `qa-telecom` sob **`tiago-tester`**. Para Energia SLD visual (leis L1–L10) usar também [energy-unifilar-sld-specialist](../energy-unifilar-sld-specialist/SKILL.md).

## 1. Princípios de Design Humano (Didática Operacional)

Operadores de Centros de Operação (COI/COD) e equipes de campo sob pressão precisam compreender a topologia em **menos de 3 segundos**:

1. **Hierarquia Visual Clara (Fonte → Tronco → Derivação → Carga):**
   - **Origem / Fonte (`source`):** Subestação (Energia), ETA/Reservatório (Água), City Gate/ERP (Gás), POP/OLT (Telecom) sempre posicionada como âncora visual (topo ou esquerda) com badge de capacidade/tensão/pressão nominal.
   - **Equipamentos de Manobra / Seccionamento (`switch` / `breaker` / `recloser` / `valve`):** Símbolos grandes, clicáveis, diferenciando claramente:
     - **Fechado / Energizado (NF):** Preenchimento sólido e linha contínua energizada na cor do circuito/alimentador.
     - **Aberto / Seccionado (NA / Manobra):** Contato visualmente aberto (gap claro), cor de alerta ou tracejado a jusante se desenergizado.
     - **Chave de Socorro / Tie-Switch (NA entre alimentadores):** Ícone de fronteira com indicação explícita de qual circuito vizinho pode assumir a carga.
     - **Tag de Bloqueio SCADA / Segurança (`Hold Tag` / `LOTO`):** Escudo/cadeado amarelo/vermelho impedindo manobra acidental quando há equipe `mwm`/`operations` trabalhando no trecho.
2. **Detalhamento por Fase / Circuito (`status_0..3` vs `normal_status_0..3`):**
   - Exibir claramente divergências entre o **Estado Atual** (`status_0..3`) e o **Estado Normal de Operação** (`normal_status_0..3` em `gis.equipment`), destacando em âmbar qualquer ativo fora de sua configuração normal (*Abnormal Switch State*).
3. **Impacto Humano e Crítico em Cada Nó/Trecho:**
   - Mostrar badges diretos no nó/trecho: quantidade de consumidores (`gis.consumer`), consumidores críticos/VIP (hospitais, escolas, suporte à vida), ordens OMS ativas (`oms.work_order` / `operations.work_order`) e grandezas operacionais (`P kW`, `Q kVAr`, `V kV`, `Pressão bar/mca`, `Sinal dBm`).
4. **Regra de Ouro Bidirecional (Esquemático ↔ Mapa):**
   - Todo elemento do diagrama DEVE ter o botão/ação **«Ir para o Mapa»** (`focusOperationalMapOnSchematicElement`), ativando camadas de vias e bairros no zoom adequado.
   - Selecionar um equipamento ou ordem no Mapa DEVE permitir abrir e destacar o ativo imediatamente no Unifilar / Trilha.

## 2. Arquitetura de Dados e API do Framework

1. **Camada de Conectividade Física e Lógica (`gis` + `tabgis_utilities_topo`):**
   - `gis.equipment` (`parent_equipment_id`, `type_id`, `status_0..3`, `normal_status_0..3`, `monitoring_status_id`).
   - `gis.network_span` (`equipment_from_id`, `equipment_to_id`, `topo_geom`, `span_geom`, `utility_domain`).
2. **Camada de Vistas e Layout Didático (`schematic`):**
   - `schematic.network_view` (`view_kind`: `'unifilar'`, `'power_flow'`, `'hybrid'`, `'orthogonal_tree'`).
   - `schematic.view_node` (`seq_no`, `symbol_code`, `equipment_id`, `focus_lat`, `focus_lng`, `props` com coordenadas lógicas `(grid_x, grid_y)` para layout ortogonal).
   - `schematic.view_edge` (`from_node_id`, `to_node_id`, `edge_kind`, grandezas de fluxo e `props`).
3. **Motor de Trilha e Precedência (`backend/lib/trace/buildDependencyPath.js`):**
   - `GET /api/trace/path?from=&to=`: contrato determinístico com LCA (*Lowest Common Ancestor*), `keys`, `hops` (com `parent_id`, `child_id`, `precedence`, `role`) e `dependencies`.

## 3. Especialista Energia (obrigatório para SLD MT/BT)

Para **Energia Elétrica** (progressive disclosure, IEC glyphs, vistas densas `mv_dense_*`, `primary-network-graph`), usar **sempre** o skill dedicado:

→ [`.agents/skills/energy-unifilar-sld-specialist/SKILL.md`](../energy-unifilar-sld-specialist/SKILL.md)

Esse skill impõe leis L1–L10, testes `scripts/visual_qa_sld.mjs`, checklist visual e **recomendações de melhoria obrigatórias** no fecho de cada entrega.

## 4. Referência Completa
Consulte sempre [`docs/mds/FRAMEWORK_DIAGRAMAS_UNIFILARES.md`](../../../docs/mds/FRAMEWORK_DIAGRAMAS_UNIFILARES.md) antes de modificar o módulo ESQ, Trace ou `schematic.*`.

