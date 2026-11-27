# TabGis — Especificação Funcional e Técnica: Framework Didático de Diagramas de Rede e Unifilares (Multi-Utilities & Contingência SCADA/GIS)

> **Entregável Principal da Plataforma TabGis**  
> **Responsáveis Técnicos (Agentes):** `carlos-web-diagramas` (Arquitetura Visual/Web), `ana-funcional` (Regras OMS/Operação Humana), `pedro-postgis` (Topologia e Modelo de Dados), `helena-scada-gis` (Integração Smallworld GE / Oracle / SCADA).

---

## 1. Visão Executiva e Propósito Operacional

Nos Centros de Operação Integrados (COI/COD) de concessionárias que utilizam **GE Smallworld (Electric Office / PNI / GDO)**, **Oracle Spatial** e sistemas **SCADA/DMS** proprietários, dois problemas críticos ocorrem com frequência:
1. **Complexidade Visual Excessiva:** Os diagramas unifilares de sistemas legados são frequentemente densos, gerados por algoritmos CAD/GIS sem hierarquia cognitiva clara ou restritos a estações de trabalho pesadas. Um despachante ou engenheiro sob pressão (durante uma contingência climática severa) leva minutos preciosos para responder: *"Quem alimenta este trecho? Qual chave está fora do estado normal? Onde está a chave de socorro (NA) para transferir carga? Quantos clientes críticos estão pendurados neste religador?"*
2. **Vulnerabilidade em Contingência / Indisponibilidade do Legado:** Manutenções programadas no banco Oracle/Smallworld VMDS, lentidão na geração de alternativas (*Design Manager*) ou queda de barramentos corporativos deixam a operação às cegas.

O **Framework de Diagramas de Rede e Unifilares do TabGis** resolve ambas as dores:
- **Principal Entregável:** Um motor visual e topológico **didático para seres humanos**, que sintetiza a malha física e lógica em diagramas limpos, semânticos e interativos no navegador, sem dependências proprietárias.
- **Papel de Contingência e Complemento:** Opera de forma autônoma sobre PostgreSQL/PostGIS com mapas offline (MBTiles Satélite + GeoSampa + Vias OSM), recebendo snapshots incrementais do Smallworld/Oracle e eventos em tempo real do SCADA/BOTs.

---

## 2. Anatomia Funcional do Diagrama Didático para Humanos (`ana-funcional`)

Para que um diagrama unifilar/esquemático seja **didático de verdade para um operador humano**, o framework TabGis estabelece **7 Leis Visuais Obrigatórias**:

### 2.1. Lei 1 — Leitura Cognitiva em 3 Camadas (Zoom Semântico)
Em vez de despejar centenas de textos sobrepostos, cada nó e trecho do diagrama apresenta informação progressiva:
1. **Camada Instantânea (Visão de Relance < 2s):**
   - Símbolo padronizado grande + Código curto operacional (`SE-SE`, `AL-LESTE-01`, `RL-204`, `CH-NA-09`, `TR-150kVA`).
   - Cor semântica de estado energético/operacional.
   - Indicador visual imediato de **Anomalia de Estado** (quando o estado atual difere do estado normal).
2. **Camada de Contexto Operacional (Badges no Cartão/Trecho):**
   - **Fluxo/Grandeza:** `P (kW) / Q (kVAr)` (Energia), `Pressão (mca/bar) / Vazão (L/s)` (Água/Gás), `Potência (dBm) / Atenuação` (Telecom).
   - **Impacto Humano:** Badge de consumidores totais (`👥 142`) e consumidores críticos/prioritários (`🏥 2 VIP`).
   - **Alerta OMS/MWM:** Badge de ordens abertas (`⚠️ 3 OS`) e equipe em deslocamento/local (`👷 EQ-ALPHA`).
3. **Camada de Inspeção Profunda (Drawer/Ficha Canônica ao Clicar):**
   - Ficha completa do equipamento (`GET /api/equipment/:id`), estado por fase (`A, B, C, N`), lista de consumidores servidos, histórico de eventos (`events.event`) e simulação de manobra.

### 2.2. Lei 2 — Semântica de Cores e Estados Operacionais (`status_0..3` vs `normal_status_0..3`)
O operador nunca deve adivinhar se uma chave aberta é um problema ou uma condição normal de projeto:

| Condição Operacional | Regra no Banco (`gis.equipment`) | Representação Visual Didática no Diagrama |
| :--- | :--- | :--- |
| **Normalmente Fechado (NF) — Energizado/Ativo** | `status_0 = 1` (connected) e `normal_status_0 = 1` | Símbolo fechado sólido; linha contínua na cor do alimentador/tronco; fluxo animado suave opcional. |
| **Normalmente Aberto (NA) — Ponto de Fronteira/Socorro** | `status_0 = 2` (disconnected) e `normal_status_0 = 2` | Símbolo de chave aberta com **borda dupla tracejada ciano** e badge `NA · SOCORRO` indicando o alimentador adjacente. |
| **Anormalmente Aberto (Disparo / Manobra de Isolamento)** | `status_0 = 2` (disconnected) e `normal_status_0 = 1` | **Destaque Crítico Vermelho/Âmbar Pulsante** (`ABERTA FORA DO NORMAL`); trecho a jusante em cinza tracejado (desenergizado/sem fluxo). |
| **Anormalmente Fechado (Paralelismo / Transferência de Carga Ativa)** | `status_0 = 1` (connected) e `normal_status_0 = 2` | **Destaque Roxo/Âmbar** (`NA FECHADA — TRANSFERÊNCIA ATIVA`), alertando que dois troncos estão interligados ou em manobra de socorro. |
| **Desequilíbrio / Abertura Monofásica ou Bifásica** | `status_1, status_2, status_3` divergentes entre si | Badge explícito de fases no ativo: `[A:🟢 B:🔴 C:🟢]` (*Fase B aberta — fusível queimado*). |
| **Canais A B C D (fluxo didático)** | `status_1..3` = A/B/C; `status_0` = canal D (pólo agregado / 4.ª tubulação / 4.º canal) | Unifilar claro (`selectKeyNodesForClearFlow`): seta ↓ de fluxo Fonte→Manobra→Carga; faixas ABCD entre nós-chave; trechos e alimentadores limpos omitidos. Em Água/Gás = tubulações; em Telecom = canais/fibras. |
| **Grafo da Rede Primária** | `schematic.view_node/edge` + foco montante/jusante/NA | Módulo `frontend/modules/primary-network-graph/` — layout ortogonal por raias, arestas H–V–H, calha NA, faixas ABCD. Ver [`MODULE_PRIMARY_NETWORK_GRAPH.md`](./MODULE_PRIMARY_NETWORK_GRAPH.md). |
| **Bloqueio de Segurança SCADA / Campo (`LOTO` / `Hold Tag`)** | `monitoring_status_id` ou `props.scada_tag` | Ícone de **Cadeado/Escudo de Bloqueio** sobre a chave ("IMPEDIDO DE MANOBRA — Equipe em Campo"). |

### 2.3. Lei 3 — Três Modos Complementares de Visualização na Aba ESQ
O operador pode alternar instantaneamente entre três lentes didáticas sobre a mesma rede:
1. **Modo Unifilar Ortogonal / Árvore (`Unifilar`):**
   - Desenha o alimentador/tronco principal na espinha dorsal (*backbone* horizontal ou vertical) e os **galhos/ramais laterais** de forma ortogonal limpa (ângulos de 90°), mostrando onde cada chave seccionadora, transformador e chave de socorro (NA) se encaixa.
2. **Modo Trilha de Dependência e Precedência (`Trilha / Trace` — já iniciado em `backend/lib/trace`):**
   - Foca exclusivamente no contrato operacional entre um ponto **Origem (`from`)** e um ponto **Destino (`to`)** via ancestral comum mais baixo (LCA).
   - Numerado por **Precedência (`1 → 2 → … → N`)**, destacando todas as chaves no caminho (`keys`), quem é pai, quem é filho e qual manobra isola o ponto.
3. **Modo Impacto de Manobra / Isolamento (`Isolamento OMS` — evolução Fase 2):**
   - Ao selecionar um equipamento em falha (ou uma Ordem OMS), o diagrama responde visualmente:
     - **Trecho em Falha:** Vermelho.
     - **Chave Montante a Abrir (Isolamento):** Destacada com passo `1º ABRIR`.
     - **Chave Jusante a Abrir + Chave NA a Fechar (Recomposição/Socorro):** Destacadas com `2º ABRIR` e `3º FECHAR (SOCORRO)`, calculando quantos clientes são recuperados.

### 2.4. Lei 4 — A Regra de Ouro Bidirecional («Ir para o Mapa» ↔ «Ver no Diagrama»)
- **Do Diagrama para o Mapa:** Todo nó, hop ou segmento possui o botão **«Ir para o Mapa»** que centraliza o mapa Leaflet nas coordenadas reais (`focus_lat`/`focus_lng` ou `gis.equipment.geom`), ativa automaticamente as camadas de **Vias** e **Bairros** e pulsa um marcador de destaque no ativo.
- **Do Mapa para o Diagrama:** Na ficha de inspeção do mapa (GetFeatureInfo ou clique em Ordem OMS / Equipamento GIS), o botão **«Abrir no Unifilar / Trilha»** abre o painel ESQ já focado e centralizado naquele ativo.

---

## 3. Arquitetura Técnica do Framework (`carlos-web-diagramas` & `pedro-postgis`)

```mermaid
flowchart TB
    subgraph Legado["Sistemas Legados / Campo (Contingência)"]
        SW["Smallworld GE / Oracle Spatial<br/>(Extrator CIM / GeoJSON / CSV)"]
        SCADA["SCADA / DMS / BOTs<br/>(Eventos de Chaveamento / Telemetria)"]
    end

    subgraph PostGIS["PostgreSQL 15 + PostGIS (Fonte Canônica TabGis)"]
        GIS["Schema gis<br/>gis.equipment (parent_equipment_id, status_0..3)<br/>gis.consumer + gis.network_span"]
        TOPO["Schema tabgis_utilities_topo<br/>postgis_topology (node, edge_data, relation)"]
        SCHEM["Schema schematic<br/>network_view, view_node, view_edge"]
        OMS["Schemas oms / operations / events<br/>work_order, network_event, events.event"]
    end

    subgraph Engine["Backend Node.js — Motor Topológico e Didático"]
        TRACE["lib/trace/buildDependencyPath.js<br/>(LCA, Precedência, Hops, Chaves)"]
        TREE["lib/schematic/buildHierarchyTree.js<br/>(Árvore, Caminho à Fonte, Galhos)"]
        LAYOUT["lib/schematic/buildDidacticLayout.js (Novo)<br/>(Coordenadas Ortogonais, Estados Anormais, Impacto)"]
    end

    subgraph UI["Frontend Web (Painel ESQ 50/50 + Mapa Leaflet)"]
        UNIF["Renderizador Unifilar Ortogonal (SVG/HTML)<br/>Simbologia ANSI/IEC + Multi-Utility"]
        TRILHA["Renderizador Trilha de Precedência<br/>Spine Origem -> LCA -> Destino"]
        MAP["Mapa Operacional Leaflet<br/>Sincronismo Bidirecional 'Ir para o Mapa'"]
    end

    SW -->|Carga Incremental Idempotente| GIS
    SW -->|Malha Linear| TOPO
    SCADA -->|POST /api/events / PATCH status| OMS
    OMS --> GIS
    GIS --> TRACE
    GIS --> TREE
    TOPO --> LAYOUT
    SCHEM --> LAYOUT
    TRACE --> TRILHA
    TREE --> LAYOUT
    LAYOUT --> UNIF
    UNIF <-->|Regra de Ouro: Foco Bidirecional| MAP
    TRILHA <-->|Regra de Ouro: Foco Bidirecional| MAP
```

### 3.1. Unificação do Grafo: Hierarquia Lógica + Topologia Física + Vistas Esquemáticas
Atualmente o TabGis já possui três blocos fundamentais no banco que formam a fundação do framework:
1. **Grafo de Alimentação (`gis.equipment.parent_equipment_id`):** Permite navegação rápida em árvore (usado por `/api/schematic/hierarchy` e `/api/trace/path`).
2. **Malha Física Contínua (`gis.network_span` + `tabgis_utilities_topo`):** Garante que segmentos lineares compartilhem vértices topológicos reais (`node`, `edge_data`) e se liguem a equipamentos terminais via `equipment_from_id` e `equipment_to_id`.
3. **Vistas Curadas (`schematic.network_view`, `view_node`, `view_edge`):** Armazenam vistas didáticas e anotações de fluxo (`active_power_kw`, `reactive_power_kvar`, `props`).

**Evolução Arquitetural Planejada (Etapas 2 e 3 do Roadmap):**
- **Geração Automática de Vista Unifilar a partir do GIS (`Auto-Schematic Generator`):** Além das vistas salvas em `schematic.network_view`, o backend poderá gerar dinamicamente o JSON do diagrama unifilar para **qualquer subestação/alimentador/tronco** cadastrado em `gis.equipment` + `gis.network_span`, calculando posições lógicas `(col, row)` (tronco principal na linha `row = 0`, ramais laterais em `row = ±1, ±2...`) e acoplando contagens agregadas de `gis.consumer` e `operations.work_order`.
- **Suporte a Chaves de Socorro / Anéis (`tie_equipment_id` / Arestas Normalmente Abertas):** Enquanto `parent_equipment_id` modela a árvore radial ativa, uma tabela/relação complementar de fronteira (`gis.network_span` onde o equipamento terminal é uma chave NA com `status_0 = 2`) representa conexões de socorro entre dois alimentadores distintos.

---

## 4. Matriz de Expansão Multi-Utilities (`ana-funcional` & `helena-scada-gis`)

O TabGis foi projetado para que **o mesmo motor de grafo, trilha e renderização unifilar** atenda quatro setores de infraestrutura crítica sem reescrever código, variando apenas os catálogos `ref.*`, a coluna `utility_domain` (`electric`, `water`, `gas`, `telecom`) e o dicionário de símbolos/unidades:

| Conceito Canônico no Framework TabGis | ⚡ Energia Elétrica (`electric`) | 💧 Água e Saneamento (`water`) | 🔥 Gás Canalizado (`gas`) | 📡 Telefonia / Fibra FTTH (`telecom`) |
| :--- | :--- | :--- | :--- | :--- |
| **Fonte Primária (`source`)** | Subestação (SE / Transformador de Força) | ETA / Reservatório / Booster | *City Gate* / Estação Redutora (ERP) | POP / Central / OLT (*Optical Line Terminal*) |
| **Tronco Principal (`feeder` / `trunk`)** | Alimentador de Média Tensão (13.8kV / 34.5kV) | Adutora / Rede Mestre de Distribuição | Gasoduto de Distribuição / Ramal Aço/PEAD | Cabo Tronco Óptico (*Feeder Fiber Cable*) |
| **Dispositivo de Manobra / Proteção (`switch` / `breaker`)** | Disjuntor, Religador (RA), Chave Fusível, Seccionadora | Válvula de Manobra (Gaveta/Borboleta), VRP | Válvula de Bloqueio de Linha, Regulador | DIO / Chave Óptica de Proteção / *Patch Panel* |
| **Ponto de Fronteira / Socorro (`tie`)** | Chave Normalmente Aberta (NA) de Socorro | Válvula de Interligação entre Setores (DMC) | Válvula de *Bypass* / Anel de Pressão | Rota Óptica Redundante (Anel DWDM/GPON) |
| **Transformação / Derivação (`transformer` / `node`)** | Transformador de Distribuição (MT/BT) | Ventosa, Descarga, Hidrante, Derivação DMC | Conjunto de Regulagem e Medição (CRM) | Caixa de Emenda (CEO) / *Splitter* (1:8, 1:16) / CTO |
| **Ponto de Entrega (`gis.consumer`)** | Unidade Consumidora (UC) / Smart Meter | Ligação Predial / Hidrômetro | Ponto de Consumo / Medidor de Gás | Assinante / ONT / ONU |
| **estados (`status_1..3`)** | Fase A, Fase B, Fase C | Fluxo Primário, Secundário, Pressurização | Linha Principal, Linha Reserva | Fibra/Porta Primária, Fibra Backup |
| **Grandezas nas Arestas (`view_edge.props`)** | $P\text{ (kW)}$, $Q\text{ (kVAr)}$, $V\text{ (kV)}$, $I\text{ (A)}$ | Vazão $(\text{L/s})$, Pressão $(\text{mca})$ | Vazão $(\text{Nm}^3/\text{h})$, Pressão $(\text{bar})$ | Potência Óptica $(\text{dBm})$, Atenuação $(\text{dB})$, Banda $(\text{Gbps})$ |
| **Evento Crítico OMS (`oms.work_order`)** | Falta de Energia, Fio Partido, Explosão de Trafo | Falta d'Água, Vazamento na Rede, Baixa Pressão | Odoração/Vazamento de Gás, Queda de Pressão | Rompimento de Fibra (*Fiber Cut*), LOS na PON |

---

## 5. Arquitetura de Contingência e Integração com Smallworld GE, Oracle e SCADA (`helena-scada-gis`)

Como especialista em **Smallworld GE, Oracle e SCADA**, você conhece a dificuldade de extrair dados consistentes do VMDS (Smallworld Version Managed Data Store) e mantê-los sincronizados com o SCADA. O TabGis adota o padrão **Shadow Operational Twin (Gêmeo Operacional de Contingência)**:

### 5.1. Pipeline de Sincronização GIS (Smallworld GE / Oracle → PostGIS)
1. **Extração Desacoplada:** Um adaptador externo (Magik script / FME / GDAL / Oracle SQL Extractor) exporta periodicamente (ou por delta de *checkpoint/alternative* aprovado no Smallworld) um pacote padronizado contendo:
   - Ativos de manobra e transformação → carregados de forma idempotente em `gis.equipment` (preservando o identificador externo em `location_desc` ou chave de negócio `external_gis_id`).
   - Conectividade pai-filho e chaveamento normal → `parent_equipment_id`, `normal_status_0..3`.
   - Trechos de condutores/tubulações → `gis.network_span` + materialização automática em `tabgis_utilities_topo` via `toTopoGeom`.
   - Consumidores vinculados ao ativo de fornecimento → `gis.consumer`.
2. **Versionamento Bi-Temporal (Real vs. Histórico/Estudo):**
   - A instância principal reflete o estado **Em Operação (Real / As-Operated)**.
   - Alterações de estado geram registros imutáveis em `audit.domain_event` e `events.event`, permitindo reconstruir a fotografia exata da rede em qualquer instante passado (essencial para auditoria regulatória de interrupções ANEEL/ARSESP/ANATEL).

### 5.2. Ingestão de Telemetria e Eventos SCADA / BOTs
- O SCADA (ou gateway ICCP/DNP3/MQTT/Node-RED/BOT) não precisa conhecer o schema interno completo do PostGIS:
  1. Ao ocorrer um *trip* de disjuntor/religador ou abertura de válvula, o integrador envia um payload JSON para a API do TabGis.
  2. A API atualiza `gis.equipment.status_0..3`, registra o evento em `oms.network_event` e emite no barramento `events.append_event` (`domain: 'dms'` ou `'oms'`, `event_type: 'gis.equipment.state_changed'`).
  3. O **Framework de Diagramas e Unifilares** reflete imediatamente a abertura anormal, destaca o trecho desenergizado a jusante e permite gerar ou associar a Ordem de Serviço OMS correspondente.

