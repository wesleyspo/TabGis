# TabGis — Arquitetura de Contingência e Integração: GE Smallworld, Oracle Spatial & SCADA

> **Especificação Funcional e Técnica — Etapa 5 (`helena-scada-gis` & `pedro-postgis`)**  
> Como operar o **TabGis** como plataforma de contingência (*Shadow OMS/GIS*) ou complementar aos sistemas legados de concessionárias de Energia, Água, Gás e Telecom.

---

## 1. Papel do TabGis como Sistema de Contingência / Complementar

Em concessionárias que operam **GE Smallworld (Electric Office, Water Office, Gas Office, PNI)**, **Oracle Spatial (`SDO_GEOMETRY`)** e **SCADA/DMS (DNP3, ICCP, IEC 61850)**, janelas de manutenção de banco, lentidão de licenças ou tempestades severas exigem uma plataforma web leve, independente de licenciamento proprietário e com diagramas unifilares imediatos para os operadores do COI/COD e equipes de campo.

```mermaid
flowchart LR
    subgraph Legado["Sistemas Legados da Concessionária"]
        SW["GE Smallworld<br/>(VMDS / Magik / EO / PNI)"]
        ORA["Oracle Spatial<br/>(SDO_GEOMETRY / RBDMS)"]
        SCADA["SCADA / Front-End<br/>(DNP3 / ICCP / IEC 61850)"]
    end

    subgraph Ponte["Adaptadores TabGis (Etapa 5)"]
        IMP["POST /api/contingency/import-network<br/>(normalizeExternalNetworkPayload)"]
        TEL["POST /api/scada/telemetry-event<br/>(validateScadaTelemetryEvent)"]
        EXP["GET /api/events/export?shape=mongo<br/>(Cursor Incremental pós-crise)"]
    end

    subgraph TabGis["Núcleo Operacional TabGis (PostGIS)"]
        GIS["gis.equipment +<br/>schematic.network_view"]
        ESQ["Framework Unifilar Didático<br/>(Trilha / Escada / Galhos)"]
        EV["events.event<br/>(Diário Imutável)"]
    end

    SW --> IMP
    ORA --> IMP
    SCADA --> TEL
    IMP --> GIS
    TEL --> GIS
    TEL --> EV
    GIS --> ESQ
    EV --> EXP
```

---

## 2. Tabela de Mapeamento de Classes (`SMALLWORLD_CLASS_MAP`)

O módulo [`backend/lib/import/importExternalNetwork.js`](../../backend/lib/import/importExternalNetwork.js) traduz automaticamente as classes nativas do Smallworld e geometrias `SDO_GEOMETRY` para o modelo canônico `gis.equipment` + `schematic.view_node`:

| Domínio (`utility_domain`) | Classe GE Smallworld | Tipo Canônico TabGis (`ref.equipment_type`) | Símbolo Unifilar (`symbol_code`) | Comportamento Padrão |
| :--- | :--- | :--- | :--- | :--- |
| **`electricity`** | `eo_circuit_source` | `1` (`substation`) | `substation` (`⚡`) | Raiz da árvore (`branch: root`) |
| **`electricity`** | `eo_feeder` | `2` (`feeder`) | `feeder` | Tronco de saída de SE |
| **`electricity`** | `eo_circuit_breaker` | `5` (`breaker`) | `breaker` (`⊠`) | Disjuntor de saída NF |
| **`electricity`** | `eo_recloser` | `6` (`recloser`) | `recloser` (`⏻`) | Religador telemedido NF |
| **`electricity`** | `eo_isolating_eqpt` | `7` (`switch_nc`) | `switch_nc` (`⊠`) | Chave seccionadora NF |
| **`electricity`** | `eo_tie_switch` | `8` (`tie_switch_no`) | `tie_switch_no` (`⧖`) | Chave de Socorro NA (`normal_status=2`) |
| **`electricity`** | `eo_power_xfrmr` | `3` (`transformer`) | `transformer` (`⎍`) | Transformador MT/BT |
| **`water`** | `wo_water_treatment_plant` | `1` (`substation`) | `substation` | ETA / Reservatório Fonte |
| **`water`** | `wo_main_valve` | `7` (`switch_nc`) | `switch_nc` | Válvula de Manobra em Adutora |
| **`water`** | `wo_prv_station` | `3` (`transformer`) | `transformer` | VRP (Válvula Redutora de Pressão) |
| **`gas`** | `go_city_gate` | `1` (`substation`) | `substation` | City Gate / Ponto de Entrega |
| **`gas`** | `go_shutoff_valve` | `7` (`switch_nc`) | `switch_nc` | Válvula de Bloqueio de Rede |
| **`gas`** | `go_regulator_station` | `3` (`transformer`) | `transformer` | ERP (Estação Redutora de Pressão) |
| **`telecom`** | `pni_olt` | `1` (`substation`) | `substation` | POP / Chassis OLT GPON |
| **`telecom`** | `pni_splice_closure` | `7` (`switch_nc`) | `switch_nc` | Caixa de Emenda Óptica (CEO) |
| **`telecom`** | `pni_splitter` | `3` (`transformer`) | `transformer` | Splitter Óptico (`1:8`, `1:16`, `1:32`) |
| **`telecom`** | `pni_cto` | `4` (`load`) | `load` | Caixa de Terminação Óptica (CTO) |

---

## 3. Contratos HTTP de Contingência e SCADA

### 3.1 Importação de Alimentador / Rede Externa (`POST /api/contingency/import-network`)
Aceita extrações JSON do Smallworld Magik ou queries Oracle `SDO_UTIL.TO_JSON` / `SDO_GEOMETRY`:

```json
{
  "view_code": "sw_eo_alim_bandeirantes",
  "view_name": "Alimentador Bandeirantes 01 (Contingência Smallworld)",
  "utility_domain": "electricity",
  "source_system": "GE_Smallworld_EO_5",
  "equipments": [
    {
      "code": "SW_SE_BAND_01",
      "label": "SE Bandeirantes 13,8 kV",
      "sw_class": "eo_circuit_source",
      "sdo_geometry": { "sdo_gtype": 2001, "sdo_point": { "x": -46.638, "y": -23.548 } }
    },
    {
      "code": "SW_RL_BAND_10",
      "label": "Religador RL-10",
      "parent_code": "SW_SE_BAND_01",
      "sw_class": "eo_recloser",
      "branch": "east",
      "lat": -23.549,
      "lng": -46.635
    }
  ]
}
```

### 3.2 Ingestão de Telemetria e Alarmes SCADA (`POST /api/scada/telemetry-event`)
Permite que um gateway SCADA (DNP3/ICCP/IEC 61850) ou BOT operacional atualize estados de fase (`status_0..3`), aplique/retire **Hold Tag (LOTO)** e atualize grandezas de fluxo (`active_power_kw`, `reactive_power_kvar`, vazão, pressão ou potência óptica):

```json
{
  "equipment_code": "POC_DEMO_RL_Leste_201",
  "source_protocol": "DNP3_GATEWAY_COI",
  "status_0": 1,
  "status_1": 1,
  "status_2": 1,
  "status_3": 1,
  "hold_tag": false,
  "active_power_kw": 420.5,
  "reactive_power_kvar": 135.0
}
```

