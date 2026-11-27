# TabGis — Documentação Funcional e Técnica do Sistema e da API

> **Versão de referência:** alinhada a `VERSION` / release POC **v0.1.x**  
> **Última actualização:** 2026-11-25  
> **Audiência:** analistas funcionais OMS/MWM, integradores, equipas de API e DBA PostGIS.  
> **Relacionados:** [`Database_Structure_Context.md`](./Database_Structure_Context.md), [`TOPOLOGY_NATIVE_POSTGIS.md`](./TOPOLOGY_NATIVE_POSTGIS.md), [`EVENTS_ARCHITECTURE.md`](./EVENTS_ARCHITECTURE.md), [`OPERATIONS_MWM.md`](./OPERATIONS_MWM.md), [`FRAMEWORK_DIAGRAMAS_UNIFILARES.md`](./FRAMEWORK_DIAGRAMAS_UNIFILARES.md), [`CONTEXT_STATE.md`](./CONTEXT_STATE.md).

---

## 1. Objectivo deste documento

1. Descrever **o que o TabGis persiste** (schemas e tabelas) para: **ordens**, **rede / topologia**, **equipamentos**, **equipas**, **calendários / turnos**, **clima**, segurança, auditoria e esquemático.
2. Catalogar a **API HTTP estável** (implementada) e o **contrato de cadastro** (já existente vs. alvo para versão estável).
3. Explicar a limitação actual «**todas as ordens parecem ter a mesma topologia**» e o caminho correcto de cadastro.

**Entrypoint UI:** `http://homeserver:8088/` · **API:** `http://homeserver:8088/api/` (proxy Nginx → `infra-api-1:3000`).

---

## 2. Visão funcional do sistema

| Domínio | Papel no COI / campo | Persistência principal | UI |
|---------|----------------------|------------------------|-----|
| **OMS — Ordens** | Gestão de interrupções / OS, folha, tarefas, reclamações | `operations.work_order*` (POC activa); canónico `oms.*` | Guia **OMS** |
| **Rede & Topologia** | Segmentos lineares sobre vias, nós partilhados PostGIS | `gis.network_span`, `tabgis_utilities_topo.*` | Guia **Rede & Topologia** + Camadas |
| **Equipamentos / Consumidores** | Activos de rede e pontos de entrega | `gis.equipment`, `gis.consumer`, `ref.*` | Detalhe ordem / ESQ / GetFeatureInfo |
| **Esquemático / Unifilar** | Diagrama didático Fonte→Carga, manobras, Trace | `schematic.network_view`, `view_node`, `view_edge` | Guia **ESQ** |
| **MWM — Equipas** | Equipas, posição, rotas 48h, deslocamentos | `operations.team*`; canónico `mwm.*` | Guia **MWM** |
| **Calendários / Turnos** | Escalas e disponibilidade de campo | `mwm.crew_shift` (modelo); POC parcial | (cadastro alvo) |
| **Clima** | Apoio a deslocamentos (não substitui alertas oficiais) | *Sem persistência local* — proxy Open-Meteo | Guia **TMP** |
| **Eventos / Auditoria** | Diário imutável + arquivo pré-delete | `events.event`, `audit.*` | Guia **AUD** |
| **Segurança / Config** | Utilizadores, RBAC, i18n, parâmetros | `security.*`, `config.*` | Configurações |
| **Landbase** | Fundo cartográfico (municípios, bairros, vias) | `landbase.*` | Camadas WMS |

### 2.1 Porquê «todas as ordens têm a mesma topologia» (estado actual)

Na POC, o painel de detalhe da ordem carrega um **circuito esquemático por defeito** (`demo_tree_se` / primeira vista) quando o equipamento da OS **não está ligado** a um nó em `schematic.view_node.equipment_id`.

| Facto na base (exemplo 2026-11-25) | Valor |
|------------------------------------|-------|
| Ordens em `operations.work_order` | ~400 |
| Com `equipment_code` preenchido | ~400 |
| Vistas esquemáticas | **5** (demo electric / water / gas / telecom) |
| Nós com `equipment_id` nessas vistas | dezenas (POC) |
| Equipamentos GIS | ~430 (`TR-Dxxxx`, `POC_DEMO_*`, …) |

**Consequência:** a maioria dos códigos `TR-Dxxxx` **não** aparece nas vistas demo → o UI reutiliza sempre o mesmo unifilar de demonstração.

**Correcção funcional (cadastro estável):**

1. Cadastrar equipamento em `gis.equipment`.
2. Cadastrar / actualizar vista unifilar (`schematic.network_view` + nós/arestas) **com** `view_node.equipment_id`.
3. Garantir `operations.work_order.equipment_code` = `gis.equipment.location_desc` (ou FK canónica `oms.work_order.equipment_id`).
4. A API/UI resolve a vista com `GET /api/schematic/views/by-equipment?code=…` e **só** então mostra unifilar daquela topologia; se não houver vista, mostra mensagem explícita (sem diagrama genérico).

---

## 3. Persistência — catálogo de tabelas por schema

Legenda de maturidade: **●** em uso pela API/UI · **◐** modelo canónico / seed parcial · **○** previsto / pouco usado na POC.

### 3.1 `operations` (POC operacional activa na UI)

| Tabela | Mat. | Descrição |
|--------|------|-----------|
| `operations.team` | ● | Equipas de campo (código, líder, zona, `last_known_geom`). |
| `operations.work_order` | ● | Ordens (código, categoria, estado, prioridade, `equipment_code`, foco lat/lng, equipa, owner/lock). |
| `operations.work_order_task` | ● | Tarefas da folha da ordem. |
| `operations.work_order_complaint` | ● | Reclamações ligadas à ordem. |
| `operations.team_order_displacement` | ● | Deslocamento equipa↔ordem (planeado/real). |
| `operations.team_route` | ● | Rotas por janela temporal (ex. 48h), geometria. |
| `operations.order_code_counter` | ● | Sequência diária de códigos de OS. |

**Regra:** `DELETE` em tabelas críticas → snapshot em `audit.operations_row_archive` (trigger).

### 3.2 `gis` + topologia nativa

| Tabela / objecto | Mat. | Descrição |
|------------------|------|-----------|
| `gis.equipment` | ● | Activos (tipo, hierarquia `parent_equipment_id`, `status_0..3` / `normal_status_*`, `monitoring_status_id`, `geom`, `utility_domain`). |
| `gis.consumer` | ● | Consumidores / contas e geometria de entrega. |
| `gis.network_span` | ● | Segmentos lineares (`span_geom`, `topo_geom`, `utility_domain`, from/to equipment). |
| `gis.v_network_span_wms` | ● | Vista publicação GeoServer (sem TopoGeometry). |
| `gis.v_network_span_readable` | ◐ | Leitura com comprimento aproximado. |
| `tabgis_utilities_topo.edge_data` / `node` / `face` / `relation` | ● | Primitivas PostGIS Topology. |

### 3.3 `schematic` (unifilar / diagrama)

| Tabela | Mat. | Descrição |
|--------|------|-----------|
| `schematic.network_view` | ● | Vista (código, nome, `view_kind`, `metadata` / `utility_domain`). |
| `schematic.view_node` | ● | Nós do diagrama (`equipment_id`, foco lat/lng, `symbol_code`, `props` layout). |
| `schematic.view_edge` | ● | Arestas (`edge_kind`, potências / grandezas, rótulo). |

### 3.4 `oms` / `mwm` (modelo canónico — coexistência com `operations`)

| Tabela | Mat. | Descrição |
|--------|------|-----------|
| `oms.work_order` | ◐ | Ordem canónica (FK equipamento, owner…). |
| `oms.call` / `oms.call_feedback` | ◐ | Chamadas e feedback. |
| `oms.task` | ◐ | Tarefas canónicas. |
| `oms.network_event` | ◐ | Eventos de rede associados a OS/tarefa. |
| `oms.customer_interruption` | ◐ | Interrupção por consumidor. |
| `mwm.crew` | ◐ | Equipa canónica. |
| `mwm.crew_order_assignment` | ◐ | Atribuição equipa–ordem. |
| `mwm.crew_shift` | ○ | **Calendário / turnos** (persistência alvo de escalas). |
| `mwm.crew_route_daily` / `crew_route_history` | ◐ | Rotas diárias / histórico. |
| `mwm.demo_field_*` | ● | Rotas demo no mapa. |

> **Nota de convergência:** a UI OMS/MWM consome sobretudo `operations.*`. A versão estável deve expor cadastro sobre o modelo canónico **ou** views unificadas — ver secção 6.

### 3.5 `ref` (tipos controlados)

Inclui (entre outros): `equipment_type`, `monitoring_status`, `consumer_*`, `work_order_type`, `task_*`, `crew_*`, `network_*`, `call_type`, … — editáveis via `GET`/`PUT /api/ref/types` (labels).

### 3.6 `config` / `security` / `audit` / `events`

| Tabela | Mat. | Descrição |
|--------|------|-----------|
| `config.language` / `config.translation` | ● | i18n EN/PT/ES/IT. |
| `config.parameter` | ◐ | Parâmetros dinâmicos (exposição UI alvo). |
| `security.users` | ● | Utilizadores. |
| `security.privilege` / `user_group` / `group_privilege` / `user_group_member` | ● | RBAC. |
| `audit.operations_row_archive` | ● | Arquivo pré-delete. |
| `audit.parameter_history` / `login_history` / `domain_event` | ◐ | Históricos e correlação. |
| `events.event` | ● | Diário append-only (integração / SCADA / manobras). |

### 3.7 `landbase` (mapa base)

| Objecto | Mat. | Descrição |
|---------|------|-----------|
| `landbase.municipios_*` / `bairros_alvo_sp` / `vias_alvo_sp` | ● | Recorte RMSP / WMS. |
| `landbase.via_zoom_config` | ● | Escalas de vias. |
| Funções `landbase.route_line_snapped_to_vias`, `snap_point_to_nearest_via` | ● | Encaixe de rotas/malha nas vias. |

### 3.8 Clima

| Persistência | Estado |
|--------------|--------|
| Tabelas locais de previsão / alertas | **Não existem** na POC |
| `GET /api/weather/open-meteo` | Proxy de leitura (sem chave); dados efémeros |
| Radar RainViewer | Cliente / tiles externos |

**Alvo estável (opcional):** `ops.weather_observation` / `ops.weather_alert_cache` (timestamp, bbox, payload JSON, fonte INMET/CPTEC/Open-Meteo) se for necessário auditoria ou offline.

### 3.9 Calendários

| Persistência | Estado |
|--------------|--------|
| `mwm.crew_shift` | Modelo DDL presente; **API de cadastro CRUD ainda não exposta** |
| Calendário corporativo / feriados | Não modelado — candidato `config.calendar` / `config.calendar_day` |

---

## 4. Catálogo da API HTTP (implementada)

Base: `/api`. Com `SECURITY_ENFORCE=1`, enviar `X-TabGis-User-Id` e respeitar privilégios (`module.oms`, `module.mwm`, `module.esq`, `module.aud`, `config.*`, …).

### 4.1 Ordens (OMS)

| Método | Rota | Persistência | Notas |
|--------|------|--------------|-------|
| `GET` | `/work-orders` | `operations.work_order` | Lista OS (exclui categoria evento). |
| `GET` | `/work-orders/:id` | + tasks / complaints | Folha completa. |
| `PATCH` | `/work-orders/:id` | `operations.work_order` | Actualização + evento. |
| `POST` | `/work-orders/:id/tasks` | `work_order_task` | |
| `PATCH` | `/work-orders/:id/tasks/:task_id` | `work_order_task` | |
| `GET` | `/work-orders/:id/links` | JOIN GIS | Equipamento + consumidores. |
| `GET` | `/oms/work-orders` | idem / alias | |
| `GET` | `/oms/work-orders/aggregate` | agregação espacial | Zoom → grelha / métricas heat. |

**Cadastro estável em falta:** `POST /work-orders` (criação), `DELETE` com arquivo, ligação formal `equipment_id` BIGINT.

### 4.2 Equipas e logística (MWM)

| Método | Rota | Persistência |
|--------|------|--------------|
| `GET` | `/teams` | `operations.team` |
| `PATCH` | `/teams/:id` | posição / metadados |
| `GET` | `/mwm/teams/:id` | detalhe + OS + rotas |
| `GET` | `/mwm/team-routes` | `operations.team_route` |
| `GET` | `/mwm/displacements` | `team_order_displacement` |
| `PATCH` | `/mwm/displacements/:id` | horários / notes |
| `GET` | `/mwm/demo-routes` | `mwm.demo_field_*` |

**Cadastro estável em falta:** `POST/PATCH /teams`, CRUD turnos (`crew_shift`), import CSV.

### 4.3 Equipamentos e consumidores (GIS)

| Método | Rota | Persistência |
|--------|------|--------------|
| `GET` | `/equipment/:id` | `gis.equipment` (+ estado operacional) |
| `GET` | `/equipment?code=` | lookup por `location_desc` |
| `PATCH` | `/equipment/:id/state` | `status_*` / LOTO + `events.event` |
| `GET` | `/consumers` / `/consumers/:id` | `gis.consumer` |

**Cadastro estável em falta:** `POST/PATCH/DELETE /equipment`, `POST/PATCH /consumers`, bulk import.

### 4.4 Rede linear e topologia PostGIS

| Método | Rota | Persistência |
|--------|------|--------------|
| `GET` | `/topology/meta` | `topology.*` + contagens |
| `GET` | `/topology/spans` | `gis.network_span` (`?utility_domain=`) |
| `GET` | `/topology/spans/:id` | idem |
| `POST` | `/topology/spans` | cria + `toTopoGeom` |
| `PATCH` | `/topology/spans/:id` | geometria / metadados |
| `DELETE` | `/topology/spans/:id` | arquivo + limpa topo |
| `POST` | `/topology/maintenance/prune` | órfãos da topologia |

Documentação detalhada: [`TOPOLOGY_NATIVE_POSTGIS.md`](./TOPOLOGY_NATIVE_POSTGIS.md).

### 4.5 Esquemático / Unifilar / Trace

| Método | Rota | Persistência |
|--------|------|--------------|
| `GET` | `/schematic/views` | `schematic.network_view` |
| `GET` | `/schematic/views/:id` | + nodes/edges + `operational_state` |
| `GET` | `/schematic/views/by-equipment` | resolve vista(s) por equipamento | `?code=` ou `?equipment_id=` |
| `PATCH` | `/schematic/views/:viewId/nodes/:nodeId` | posição lógica / props |
| `GET` | `/schematic/hierarchy` | árvore GIS `parent_equipment_id` |
| `GET` | `/trace/path` | caminho origem→destino (LCA) |

**Cadastro estável em falta:** `POST/PATCH/DELETE` de views, nodes e edges (CRUD completo do unifilar).

### 4.6 Contingência / SCADA

| Método | Rota | Efeito |
|--------|------|--------|
| `POST` | `/contingency/import-network` | Importa pacote Smallworld/Oracle → `gis.equipment` / hierarquia |
| `POST` | `/scada/telemetry-event` | Actualiza estados / grandezas + `events.event` |

Ver [`CONTINGENCY_SMALLWORLD_ORACLE_SCADA.md`](./CONTINGENCY_SMALLWORLD_ORACLE_SCADA.md).

### 4.7 Eventos, auditoria, segurança, config, geo, clima

| Método | Rota | Persistência / notas |
|--------|------|----------------------|
| `GET` | `/events` | `events.event` |
| `GET` | `/events/export` | cursor / shape Mongo |
| `GET` | `/audit/operations-archive` | `audit.operations_row_archive` |
| `GET/POST/PATCH` | `/users` … | `security.users` |
| `GET/PUT` | `/security/groups/:id/privileges` | RBAC |
| `GET` | `/translations/:lang` | `config.translation` |
| `GET/PUT` | `/ref/types` | `ref.*` labels |
| `GET` | `/geocode` | Nominatim (externo) |
| `GET` | `/geocode-local` | `landbase.vias_alvo_sp` |
| `GET` | `/weather/open-meteo` | proxy; **sem tabela** |

---

## 5. Contrato de cadastro — versão estável (alvo)

**Massa demo actual (2026-11-25):** `infra/sql/35_realistic_mv_network_mass.sql` — backbone `MV_REAL_*` (SE + 3 alimentadores + manobras + trafos + NA), spans `NET_MV_*` / `NET_MU_*`, correcção dos `TR-*` OMS para `transformer` com pai, vista `mv_real_se_centro`. Reaplicar com `psql -f` (idempotente; sem restart).

Prioridade para deixar de depender de seeds SQL manuais e de um único unifilar demo:

### 5.1 Rede e topologia (prioridade P0)

| Operação | Método / rota alvo | Tabelas |
|----------|--------------------|---------|
| Criar segmento | `POST /api/topology/spans` (**já existe**) | `gis.network_span` |
| Actualizar / apagar segmento | `PATCH` / `DELETE` (**já existem**) | idem + topo |
| Criar equipamento | `POST /api/equipment` | `gis.equipment` |
| Actualizar equipamento | `PATCH /api/equipment/:id` | idem |
| Ligar span ↔ equipamentos | body `equipment_from_id` / `to_id` | `gis.network_span` |
| Criar vista unifilar | `POST /api/schematic/views` | `schematic.network_view` |
| CRUD nós / arestas | `POST/PATCH/DELETE …/nodes` `…/edges` | `view_node`, `view_edge` |
| Resolver topologia da OS | `GET /api/schematic/views/by-equipment` | join OS → equipment → view_node |

### 5.2 Ordens e equipas (P1)

| Operação | Rota alvo | Tabelas |
|----------|-----------|---------|
| Criar OS | `POST /api/work-orders` | `operations.work_order` / `oms.work_order` |
| Atribuir equipa | `POST /api/mwm/assignments` | displacement / `crew_order_assignment` |
| Turnos / calendário | `GET/POST /api/mwm/shifts` | `mwm.crew_shift` |
| Feriados | `GET/PUT /api/config/calendar` | `config.calendar*` (novo) |

### 5.3 Clima (P2)

| Operação | Rota | Persistência |
|----------|------|--------------|
| Previsão actual | `GET /api/weather/open-meteo` (existe) | nenhuma |
| Cache / alerta | `POST /api/weather/cache` (alvo) | tabela ops opcional |
| INMET/CPTEC | integração futura | alertas oficiais |

### 5.4 Idempotência e auditoria (obrigatório em cadastro)

- SQL: `ON CONFLICT`, `IF NOT EXISTS`, sem `DROP CASCADE` destrutivo.
- Mutações REST: emitir `events.append_event` / barramento Node.
- `DELETE`: arquivo em `audit.operations_row_archive` onde aplicável.

---

## 6. Modelo de ligação Ordem → Rede → Unifilar

```text
operations.work_order.equipment_code
        │
        ▼
gis.equipment.location_desc  (id, parent_equipment_id, geom, status_*)
        │
        ├── gis.network_span (equipment_from_id / to_id)  → mapa / topologia PostGIS
        │
        └── schematic.view_node.equipment_id
                 │
                 ▼
         schematic.network_view  (+ view_edge)  → unifilar ESQ
```

**Regra de ouro:** sem `view_node.equipment_id` (ou hierarquia GIS para Trace), o unifilar **não** deve inventar topologia partilhada para todas as OS.

---

## 7. Segurança e ambientes

| Item | Valor |
|------|-------|
| Compose canónico | `infra/docker-compose.yml` |
| PostGIS host | `:5433` → contentor `db` |
| Frontend | `:8088` |
| Ambiente partilhado | Proibido reiniciar DB/host sem validação + autorização (ver `AGENTS.md`) |
| Privilégios | `SECURITY_ENFORCE=1` + `X-TabGis-User-Id` |

---

## 8. Matriz rápida «já existe / falta para estável»

| Capacidade | Leitura API | Escrita / cadastro API | Tabelas |
|------------|-------------|------------------------|---------|
| Ordens | ● | ◐ (PATCH; falta POST) | `operations.work_order*` |
| Equipas / rotas | ● | ◐ | `operations.team*` |
| Turnos / calendário | ○ | ○ | `mwm.crew_shift` (+ novo calendar) |
| Equipamentos | ● | ◐ (só state) | `gis.equipment` |
| Segmentos rede | ● | ● | `gis.network_span` |
| Unifilar vistas | ● | ◐ (só PATCH nó) | `schematic.*` |
| Resolve OS→vista | ● (`by-equipment`) | — | join |
| Clima | ● (proxy) | ○ | — |
| Eventos / audit | ● | via sinks | `events` / `audit` |
| Import legado / SCADA | — | ● POST | GIS + events |

---

## 9. Referências de implementação

| Área | Código / SQL |
|------|----------------|
| API | `backend/server.js`, `backend/lib/**` |
| Migrações | `infra/sql/01_` … `33_` |
| UI | `frontend/main.js`, `frontend/index.html` |
| Estilo rede | `infra/geoserver/styles/gis_network_span.sld` |
| Testes | `backend/lib/**/*.test.js`, `e2e/` |

---

## 10. Histórico

| Data | Nota |
|------|------|
| 2026-11-25 | Criação do documento; inventário de persistência e API; diagnóstico unifilar partilhado; contrato de cadastro estável; rota `GET /api/schematic/views/by-equipment`. |
