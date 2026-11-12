-- =============================================================================
-- 30_multi_utility_views_water_gas_telecom.sql — Etapa 6 (Expansão Multi-Utility)
-- Semeia de forma 100% idempotente os tipos de ativos (ref.equipment_type),
-- equipamentos hierárquicos (gis.equipment) e diagramas unifilares/ortogonais
-- (schematic.network_view / view_node / view_edge) para:
--   1. Água / Saneamento (demo_water_adutora, utility_domain = 'water')
--   2. Gás Canalizado (demo_gas_citygate, utility_domain = 'gas')
--   3. Telecomunicações / FTTH (demo_telecom_ftth, utility_domain = 'telecom')
-- E anota utility_domain = 'electricity' nas vistas elétricas existentes.
-- =============================================================================

BEGIN;

-- 0. Garantir coluna polimórfica utility_domain em gis.equipment (paridade com gis.consumer e gis.network_span)
ALTER TABLE gis.equipment
  ADD COLUMN IF NOT EXISTS utility_domain VARCHAR(32) DEFAULT 'electricity';

-- 1. Tipos de equipamento Multi-Utility em ref.equipment_type
INSERT INTO ref.equipment_type (id, code, label_en, label_pt) VALUES
  (10, 'water_eta_source',      'Water Treatment Plant (ETA)',     'ETA / Reservatório (Fonte Água)'),
  (11, 'water_valve_nc',        'Water Gate Valve (NC)',           'Válvula de Manobra Água (NF)'),
  (12, 'water_prv',             'Pressure Reducing Valve (PRV)',   'Válvula Redutora de Pressão (VRP)'),
  (13, 'water_tie_valve_no',    'Water Boundary Tie Valve (NO)',   'Válvula de Fronteira DMC (NA Socorro)'),
  (20, 'gas_city_gate',         'Gas City Gate Station',           'City Gate / Estação de Recebimento Gás'),
  (21, 'gas_block_valve_nc',    'Gas Block Valve (NC)',            'Válvula de Bloqueio Gás (NF)'),
  (22, 'gas_erp_station',       'Gas Pressure Regulation (ERP)',   'Estação Redutora de Pressão Gás (ERP)'),
  (23, 'gas_bypass_valve_no',   'Gas Bypass Tie Valve (NO)',       'Válvula de Bypass / Interligação Gás (NA)'),
  (30, 'telecom_olt_pop',       'Optical Line Terminal (POP/OLT)', 'POP / OLT Central Óptica (Fonte)'),
  (31, 'telecom_splice_closure','Optical Splice Closure (CEO)',    'Caixa de Emenda Óptica (CEO)'),
  (32, 'telecom_splitter',      'Optical Splitter Hub',            'Splitter Óptico Primário/Secundário'),
  (33, 'telecom_cto',           'Fiber Termination Box (CTO)',     'Caixa de Terminação Óptica (CTO / Clientes)'),
  (34, 'telecom_ring_tie_no',   'Optical Ring Protection (NO)',    'Rota de Proteção Anel Óptico (NA Standby)')
ON CONFLICT (id) DO UPDATE
  SET code     = EXCLUDED.code,
      label_en = EXCLUDED.label_en,
      label_pt = EXCLUDED.label_pt;

-- Garantir utility_domain = 'electricity' nas vistas elétricas existentes
UPDATE schematic.network_view
SET metadata = COALESCE(metadata, '{}'::jsonb) || '{"utility_domain":"electricity"}'::jsonb
WHERE code IN ('demo_feeder_central', 'demo_tree_se', 'demo_mt_radial_sp', 'demo_hierarchy_tree')
  AND (metadata->>'utility_domain' IS NULL);

-- =============================================================================
-- 2. DOMÍNIO ÁGUA / SANEAMENTO (ETA Centro -> DMC Jardins / Consolação)
-- =============================================================================
INSERT INTO gis.equipment (
  location_desc, type_id, status_0, status_1, status_2, status_3,
  normal_status_0, normal_status_1, normal_status_2, normal_status_3,
  monitoring_status_id, utility_domain, geom
)
SELECT 'WATER_ETA_Centro_01', 10, 1, 1, 1, 1, 1, 1, 1, 1, 1, 'water',
       ST_SetSRID(ST_MakePoint(-46.6395, -23.5480), 4326)
WHERE NOT EXISTS (SELECT 1 FROM gis.equipment WHERE location_desc = 'WATER_ETA_Centro_01');

INSERT INTO gis.equipment (
  location_desc, type_id, parent_equipment_id, status_0, status_1, status_2, status_3,
  normal_status_0, normal_status_1, normal_status_2, normal_status_3,
  monitoring_status_id, utility_domain, geom
)
SELECT 'WATER_Adutora_Norte_DN600', 11, p.id, 1, 1, 1, 1, 1, 1, 1, 1, 1, 'water',
       ST_SetSRID(ST_MakePoint(-46.6440, -23.5515), 4326)
FROM gis.equipment p WHERE p.location_desc = 'WATER_ETA_Centro_01'
  AND NOT EXISTS (SELECT 1 FROM gis.equipment WHERE location_desc = 'WATER_Adutora_Norte_DN600');

INSERT INTO gis.equipment (
  location_desc, type_id, parent_equipment_id, status_0, status_1, status_2, status_3,
  normal_status_0, normal_status_1, normal_status_2, normal_status_3,
  monitoring_status_id, utility_domain, geom
)
SELECT 'WATER_VM_101_Leste', 11, p.id, 1, 1, 1, 1, 1, 1, 1, 1, 1, 'water',
       ST_SetSRID(ST_MakePoint(-46.6485, -23.5560), 4326)
FROM gis.equipment p WHERE p.location_desc = 'WATER_Adutora_Norte_DN600'
  AND NOT EXISTS (SELECT 1 FROM gis.equipment WHERE location_desc = 'WATER_VM_101_Leste');

INSERT INTO gis.equipment (
  location_desc, type_id, parent_equipment_id, status_0, status_1, status_2, status_3,
  normal_status_0, normal_status_1, normal_status_2, normal_status_3,
  monitoring_status_id, utility_domain, geom
)
SELECT 'WATER_VRP_Jardins_102', 12, p.id, 1, 1, 1, 1, 1, 1, 1, 1, 1, 'water',
       ST_SetSRID(ST_MakePoint(-46.6530, -23.5610), 4326)
FROM gis.equipment p WHERE p.location_desc = 'WATER_VM_101_Leste'
  AND NOT EXISTS (SELECT 1 FROM gis.equipment WHERE location_desc = 'WATER_VRP_Jardins_102');

-- Válvula Oeste com estrangulamento/fecho parcial (status_2 = 2) e Bloqueio LOTO (monitoring_status_id = 3)
INSERT INTO gis.equipment (
  location_desc, type_id, parent_equipment_id, status_0, status_1, status_2, status_3,
  normal_status_0, normal_status_1, normal_status_2, normal_status_3,
  monitoring_status_id, utility_domain, geom
)
SELECT 'WATER_VM_205_Oeste', 11, p.id, 1, 1, 2, 1, 1, 1, 1, 1, 3, 'water',
       ST_SetSRID(ST_MakePoint(-46.6510, -23.5535), 4326)
FROM gis.equipment p WHERE p.location_desc = 'WATER_Adutora_Norte_DN600'
  AND NOT EXISTS (SELECT 1 FROM gis.equipment WHERE location_desc = 'WATER_VM_205_Oeste');

INSERT INTO gis.equipment (
  location_desc, type_id, parent_equipment_id, status_0, status_1, status_2, status_3,
  normal_status_0, normal_status_1, normal_status_2, normal_status_3,
  monitoring_status_id, utility_domain, geom
)
SELECT 'WATER_VRP_Consolacao_206', 12, p.id, 1, 1, 1, 1, 1, 1, 1, 1, 1, 'water',
       ST_SetSRID(ST_MakePoint(-46.6565, -23.5575), 4326)
FROM gis.equipment p WHERE p.location_desc = 'WATER_VM_205_Oeste'
  AND NOT EXISTS (SELECT 1 FROM gis.equipment WHERE location_desc = 'WATER_VRP_Consolacao_206');

-- Válvula de Fronteira DMC (Normalmente Aberta / Fechada em Fronteira = NA no modelo topológico de socorro)
INSERT INTO gis.equipment (
  location_desc, type_id, parent_equipment_id, status_0, status_1, status_2, status_3,
  normal_status_0, normal_status_1, normal_status_2, normal_status_3,
  monitoring_status_id, utility_domain, geom
)
SELECT 'WATER_VF_Socorro_NA_01', 13, p.id, 2, 2, 2, 2, 2, 2, 2, 2, 1, 'water',
       ST_SetSRID(ST_MakePoint(-46.6550, -23.5595), 4326)
FROM gis.equipment p WHERE p.location_desc = 'WATER_VRP_Jardins_102'
  AND NOT EXISTS (SELECT 1 FROM gis.equipment WHERE location_desc = 'WATER_VF_Socorro_NA_01');

-- Vista Esquemática Água
INSERT INTO schematic.network_view (code, name, view_kind, description, metadata)
VALUES (
  'demo_water_adutora',
  '💧 Rede de Água — ETA Centro & DMCs Jardins/Consolação',
  'hybrid',
  'Diagrama operacional de adução e setores de manobra (DMC) com vazão (L/s), pressão (mca), VRP e válvula de fronteira (NA).',
  '{"utility_domain":"water","nominal_pressure_mca":45,"fluid":"potable_water"}'::jsonb
)
ON CONFLICT (code) DO UPDATE
  SET name        = EXCLUDED.name,
      view_kind   = EXCLUDED.view_kind,
      description = EXCLUDED.description,
      metadata    = EXCLUDED.metadata;

DELETE FROM schematic.view_edge WHERE view_id = (SELECT id FROM schematic.network_view WHERE code = 'demo_water_adutora');
DELETE FROM schematic.view_node WHERE view_id = (SELECT id FROM schematic.network_view WHERE code = 'demo_water_adutora');

INSERT INTO schematic.view_node (view_id, seq_no, label, symbol_code, equipment_id, focus_lat, focus_lng, props)
SELECT v.id, x.seq_no, x.label, x.symbol_code, e.id, ST_Y(e.geom), ST_X(e.geom), x.props::jsonb
FROM schematic.network_view v
JOIN (
  VALUES
    (1, 'ETA Centro (Reservatório R1)',        'substation',   'WATER_ETA_Centro_01',       '{"role":"source","branch":"trunk","head_mca":58}'),
    (2, 'Adutora Norte DN600 (Tronco)',        'busbar',       'WATER_Adutora_Norte_DN600', '{"role":"trunk","branch":"trunk","diameter_mm":600}'),
    (3, 'VM-101 Válvula Manobra Leste (NF)',   'switch_nc',    'WATER_VM_101_Leste',        '{"role":"protection","branch":"east","normal_state":"NC"}'),
    (4, 'VRP-102 DMC Jardins (42 mca)',        'transformer',  'WATER_VRP_Jardins_102',     '{"role":"load","branch":"east","pressure_out_mca":42}'),
    (5, 'VM-205 Válvula Oeste (Parcial+LOTO)', 'switch_nc',    'WATER_VM_205_Oeste',        '{"role":"switch","branch":"west","normal_state":"NC","abnormal_open_phase":"B","hold_tag":true}'),
    (6, 'VRP-206 DMC Consolação (Baixa Pres.)','transformer',  'WATER_VRP_Consolacao_206',  '{"role":"load","branch":"west","pressure_out_mca":18}'),
    (7, 'VF-Socorro-01 Fronteira DMC (NA)',    'tie_switch_no','WATER_VF_Socorro_NA_01',    '{"role":"tie_switch","branch":"tie_east_west","normal_state":"NO"}')
) AS x(seq_no, label, symbol_code, eq_code, props) ON TRUE
LEFT JOIN gis.equipment e ON e.location_desc = x.eq_code
WHERE v.code = 'demo_water_adutora';

INSERT INTO schematic.view_edge (view_id, from_node_id, to_node_id, edge_kind, label, active_power_kw, reactive_power_kvar, props)
SELECT v.id, nf.id, nt.id, x.edge_kind, x.label, x.flow_ls, x.pressure_mca, x.props::jsonb
FROM schematic.network_view v
JOIN (
  VALUES
    (1, 2, 'feeder_line', 'Saída ETA DN600',          420.0, 56.0, '{"flow_ls":420,"pressure_mca":56,"unit_primary":"L/s","unit_secondary":"mca"}'),
    (2, 3, 'feeder_line', 'Sub-adutora Leste DN400',  245.0, 48.0, '{"flow_ls":245,"pressure_mca":48,"unit_primary":"L/s","unit_secondary":"mca"}'),
    (3, 4, 'feeder_line', 'Entrada DMC Jardins',      240.0, 42.0, '{"flow_ls":240,"pressure_mca":42,"unit_primary":"L/s","unit_secondary":"mca"}'),
    (2, 5, 'feeder_line', 'Sub-adutora Oeste DN300',  175.0, 31.0, '{"flow_ls":175,"pressure_mca":31,"unit_primary":"L/s","unit_secondary":"mca"}'),
    (5, 6, 'feeder_line', 'Trecho Estrangulado Oeste', 68.0, 18.0, '{"flow_ls":68,"pressure_mca":18,"unit_primary":"L/s","unit_secondary":"mca"}'),
    (4, 7, 'tie_open',    'By-pass Fronteira DMC',      0.0, 42.0, '{"flow_ls":0,"pressure_mca":42,"unit_primary":"L/s","unit_secondary":"mca","normal_open":true}'),
    (6, 7, 'tie_open',    'Recalque Socorro Consolação',0.0, 18.0, '{"flow_ls":0,"pressure_mca":18,"unit_primary":"L/s","unit_secondary":"mca","normal_open":true}')
) AS x(from_seq, to_seq, edge_kind, label, flow_ls, pressure_mca, props) ON TRUE
JOIN schematic.view_node nf ON nf.view_id = v.id AND nf.seq_no = x.from_seq
JOIN schematic.view_node nt ON nt.view_id = v.id AND nt.seq_no = x.to_seq
WHERE v.code = 'demo_water_adutora';

-- =============================================================================
-- 3. DOMÍNIO GÁS CANALIZADO (City Gate SP -> Ramal Leste / Ramal Oeste)
-- =============================================================================
INSERT INTO gis.equipment (
  location_desc, type_id, status_0, status_1, status_2, status_3,
  normal_status_0, normal_status_1, normal_status_2, normal_status_3,
  monitoring_status_id, utility_domain, geom
)
SELECT 'GAS_CityGate_SP_01', 20, 1, 1, 1, 1, 1, 1, 1, 1, 1, 'gas',
       ST_SetSRID(ST_MakePoint(-46.6150, -23.5350), 4326)
WHERE NOT EXISTS (SELECT 1 FROM gis.equipment WHERE location_desc = 'GAS_CityGate_SP_01');

INSERT INTO gis.equipment (
  location_desc, type_id, parent_equipment_id, status_0, status_1, status_2, status_3,
  normal_status_0, normal_status_1, normal_status_2, normal_status_3,
  monitoring_status_id, utility_domain, geom
)
SELECT 'GAS_Coletor_MP_Aco', 21, p.id, 1, 1, 1, 1, 1, 1, 1, 1, 1, 'gas',
       ST_SetSRID(ST_MakePoint(-46.6210, -23.5410), 4326)
FROM gis.equipment p WHERE p.location_desc = 'GAS_CityGate_SP_01'
  AND NOT EXISTS (SELECT 1 FROM gis.equipment WHERE location_desc = 'GAS_Coletor_MP_Aco');

INSERT INTO gis.equipment (
  location_desc, type_id, parent_equipment_id, status_0, status_1, status_2, status_3,
  normal_status_0, normal_status_1, normal_status_2, normal_status_3,
  monitoring_status_id, utility_domain, geom
)
SELECT 'GAS_VB_10_Leste', 21, p.id, 1, 1, 1, 1, 1, 1, 1, 1, 1, 'gas',
       ST_SetSRID(ST_MakePoint(-46.6260, -23.5460), 4326)
FROM gis.equipment p WHERE p.location_desc = 'GAS_Coletor_MP_Aco'
  AND NOT EXISTS (SELECT 1 FROM gis.equipment WHERE location_desc = 'GAS_VB_10_Leste');

INSERT INTO gis.equipment (
  location_desc, type_id, parent_equipment_id, status_0, status_1, status_2, status_3,
  normal_status_0, normal_status_1, normal_status_2, normal_status_3,
  monitoring_status_id, utility_domain, geom
)
SELECT 'GAS_ERP_Mooca_11', 22, p.id, 1, 1, 1, 1, 1, 1, 1, 1, 1, 'gas',
       ST_SetSRID(ST_MakePoint(-46.6090, -23.5520), 4326)
FROM gis.equipment p WHERE p.location_desc = 'GAS_VB_10_Leste'
  AND NOT EXISTS (SELECT 1 FROM gis.equipment WHERE location_desc = 'GAS_ERP_Mooca_11');

-- Válvula de Bloqueio Gás Oeste fechada em emergência com bloqueio LOTO
INSERT INTO gis.equipment (
  location_desc, type_id, parent_equipment_id, status_0, status_1, status_2, status_3,
  normal_status_0, normal_status_1, normal_status_2, normal_status_3,
  monitoring_status_id, utility_domain, geom
)
SELECT 'GAS_VB_20_Oeste', 21, p.id, 1, 1, 2, 1, 1, 1, 1, 1, 3, 'gas',
       ST_SetSRID(ST_MakePoint(-46.6310, -23.5475), 4326)
FROM gis.equipment p WHERE p.location_desc = 'GAS_Coletor_MP_Aco'
  AND NOT EXISTS (SELECT 1 FROM gis.equipment WHERE location_desc = 'GAS_VB_20_Oeste');

INSERT INTO gis.equipment (
  location_desc, type_id, parent_equipment_id, status_0, status_1, status_2, status_3,
  normal_status_0, normal_status_1, normal_status_2, normal_status_3,
  monitoring_status_id, utility_domain, geom
)
SELECT 'GAS_ERP_BelaVista_21', 22, p.id, 1, 1, 1, 1, 1, 1, 1, 1, 1, 'gas',
       ST_SetSRID(ST_MakePoint(-46.6420, -23.5560), 4326)
FROM gis.equipment p WHERE p.location_desc = 'GAS_VB_20_Oeste'
  AND NOT EXISTS (SELECT 1 FROM gis.equipment WHERE location_desc = 'GAS_ERP_BelaVista_21');

INSERT INTO gis.equipment (
  location_desc, type_id, parent_equipment_id, status_0, status_1, status_2, status_3,
  normal_status_0, normal_status_1, normal_status_2, normal_status_3,
  monitoring_status_id, utility_domain, geom
)
SELECT 'GAS_VB_Bypass_NA_01', 23, p.id, 2, 2, 2, 2, 2, 2, 2, 2, 1, 'gas',
       ST_SetSRID(ST_MakePoint(-46.6250, -23.5555), 4326)
FROM gis.equipment p WHERE p.location_desc = 'GAS_ERP_Mooca_11'
  AND NOT EXISTS (SELECT 1 FROM gis.equipment WHERE location_desc = 'GAS_VB_Bypass_NA_01');

-- Vista Esquemática Gás
INSERT INTO schematic.network_view (code, name, view_kind, description, metadata)
VALUES (
  'demo_gas_citygate',
  '🔥 Rede de Gás — City Gate SP & Anel MP (Mooca / Bela Vista)',
  'hybrid',
  'Diagrama operacional de gás canalizado em Média Pressão (MP) com vazão (Nm³/h), pressão (bar), ERPs, proteção catódica e válvula de bypass (NA).',
  '{"utility_domain":"gas","nominal_pressure_bar":15.0,"fluid":"natural_gas"}'::jsonb
)
ON CONFLICT (code) DO UPDATE
  SET name        = EXCLUDED.name,
      view_kind   = EXCLUDED.view_kind,
      description = EXCLUDED.description,
      metadata    = EXCLUDED.metadata;

DELETE FROM schematic.view_edge WHERE view_id = (SELECT id FROM schematic.network_view WHERE code = 'demo_gas_citygate');
DELETE FROM schematic.view_node WHERE view_id = (SELECT id FROM schematic.network_view WHERE code = 'demo_gas_citygate');

INSERT INTO schematic.view_node (view_id, seq_no, label, symbol_code, equipment_id, focus_lat, focus_lng, props)
SELECT v.id, x.seq_no, x.label, x.symbol_code, e.id, ST_Y(e.geom), ST_X(e.geom), x.props::jsonb
FROM schematic.network_view v
JOIN (
  VALUES
    (1, 'City Gate SP-01 (Entrega 35→15 bar)', 'substation',   'GAS_CityGate_SP_01',   '{"role":"source","branch":"trunk","pressure_bar":15.0}'),
    (2, 'Coletor Aço MP 12" (Proteção Catódica)','busbar',     'GAS_Coletor_MP_Aco',   '{"role":"trunk","branch":"trunk","cathodic_v":-1.05}'),
    (3, 'VB-10 Válvula Bloqueio Leste (NF)',   'switch_nc',    'GAS_VB_10_Leste',      '{"role":"protection","branch":"east","normal_state":"NC"}'),
    (4, 'ERP Mooca-11 (Comercial 4.0 bar)',    'transformer',  'GAS_ERP_Mooca_11',     '{"role":"load","branch":"east","pressure_bar":4.0}'),
    (5, 'VB-20 Válvula Oeste (Bloqueio+LOTO)', 'switch_nc',    'GAS_VB_20_Oeste',      '{"role":"switch","branch":"west","normal_state":"NC","abnormal_open_phase":"B","hold_tag":true}'),
    (6, 'ERP Bela Vista-21 (Queda de Pressão)','transformer',  'GAS_ERP_BelaVista_21', '{"role":"load","branch":"west","pressure_bar":1.4}'),
    (7, 'VB-Bypass-NA-01 Anel MP (NA)',        'tie_switch_no','GAS_VB_Bypass_NA_01',  '{"role":"tie_switch","branch":"tie_east_west","normal_state":"NO"}')
) AS x(seq_no, label, symbol_code, eq_code, props) ON TRUE
LEFT JOIN gis.equipment e ON e.location_desc = x.eq_code
WHERE v.code = 'demo_gas_citygate';

INSERT INTO schematic.view_edge (view_id, from_node_id, to_node_id, edge_kind, label, active_power_kw, reactive_power_kvar, props)
SELECT v.id, nf.id, nt.id, x.edge_kind, x.label, x.flow_nm3h, x.pressure_bar, x.props::jsonb
FROM schematic.network_view v
JOIN (
  VALUES
    (1, 2, 'feeder_line', 'Tronco Aço 12" MP',         4850.0, 15.0, '{"flow_nm3h":4850,"pressure_bar":15.0,"unit_primary":"Nm³/h","unit_secondary":"bar"}'),
    (2, 3, 'feeder_line', 'Ramal Leste PEAD 180mm',    3100.0, 14.2, '{"flow_nm3h":3100,"pressure_bar":14.2,"unit_primary":"Nm³/h","unit_secondary":"bar"}'),
    (3, 4, 'feeder_line', 'Alimentação ERP Mooca',     3050.0,  4.0, '{"flow_nm3h":3050,"pressure_bar":4.0,"unit_primary":"Nm³/h","unit_secondary":"bar"}'),
    (2, 5, 'feeder_line', 'Ramal Oeste PEAD 125mm',    1750.0, 13.8, '{"flow_nm3h":1750,"pressure_bar":13.8,"unit_primary":"Nm³/h","unit_secondary":"bar"}'),
    (5, 6, 'feeder_line', 'Trecho em Contingência Gás', 420.0,  1.4, '{"flow_nm3h":420,"pressure_bar":1.4,"unit_primary":"Nm³/h","unit_secondary":"bar"}'),
    (4, 7, 'tie_open',    'Interligação Anel Leste',      0.0,  4.0, '{"flow_nm3h":0,"pressure_bar":4.0,"unit_primary":"Nm³/h","unit_secondary":"bar","normal_open":true}'),
    (6, 7, 'tie_open',    'Interligação Anel Oeste',      0.0,  1.4, '{"flow_nm3h":0,"pressure_bar":1.4,"unit_primary":"Nm³/h","unit_secondary":"bar","normal_open":true}')
) AS x(from_seq, to_seq, edge_kind, label, flow_nm3h, pressure_bar, props) ON TRUE
JOIN schematic.view_node nf ON nf.view_id = v.id AND nf.seq_no = x.from_seq
JOIN schematic.view_node nt ON nt.view_id = v.id AND nt.seq_no = x.to_seq
WHERE v.code = 'demo_gas_citygate';

-- =============================================================================
-- 4. DOMÍNIO TELECOM / FTTH (POP Sé OLT-01 -> Anel Óptico Paulista / Barra Funda)
-- =============================================================================
INSERT INTO gis.equipment (
  location_desc, type_id, status_0, status_1, status_2, status_3,
  normal_status_0, normal_status_1, normal_status_2, normal_status_3,
  monitoring_status_id, utility_domain, geom
)
SELECT 'TEL_POP_Se_OLT01', 30, 1, 1, 1, 1, 1, 1, 1, 1, 1, 'telecom',
       ST_SetSRID(ST_MakePoint(-46.6333, -23.5505), 4326)
WHERE NOT EXISTS (SELECT 1 FROM gis.equipment WHERE location_desc = 'TEL_POP_Se_OLT01');

INSERT INTO gis.equipment (
  location_desc, type_id, parent_equipment_id, status_0, status_1, status_2, status_3,
  normal_status_0, normal_status_1, normal_status_2, normal_status_3,
  monitoring_status_id, utility_domain, geom
)
SELECT 'TEL_DIO_Feeder_144F', 31, p.id, 1, 1, 1, 1, 1, 1, 1, 1, 1, 'telecom',
       ST_SetSRID(ST_MakePoint(-46.6380, -23.5535), 4326)
FROM gis.equipment p WHERE p.location_desc = 'TEL_POP_Se_OLT01'
  AND NOT EXISTS (SELECT 1 FROM gis.equipment WHERE location_desc = 'TEL_DIO_Feeder_144F');

INSERT INTO gis.equipment (
  location_desc, type_id, parent_equipment_id, status_0, status_1, status_2, status_3,
  normal_status_0, normal_status_1, normal_status_2, normal_status_3,
  monitoring_status_id, utility_domain, geom
)
SELECT 'TEL_CEO_04_Leste', 31, p.id, 1, 1, 1, 1, 1, 1, 1, 1, 1, 'telecom',
       ST_SetSRID(ST_MakePoint(-46.6470, -23.5590), 4326)
FROM gis.equipment p WHERE p.location_desc = 'TEL_DIO_Feeder_144F'
  AND NOT EXISTS (SELECT 1 FROM gis.equipment WHERE location_desc = 'TEL_CEO_04_Leste');

INSERT INTO gis.equipment (
  location_desc, type_id, parent_equipment_id, status_0, status_1, status_2, status_3,
  normal_status_0, normal_status_1, normal_status_2, normal_status_3,
  monitoring_status_id, utility_domain, geom
)
SELECT 'TEL_CTO_Paulista_101', 33, p.id, 1, 1, 1, 1, 1, 1, 1, 1, 1, 'telecom',
       ST_SetSRID(ST_MakePoint(-46.6555, -23.5635), 4326)
FROM gis.equipment p WHERE p.location_desc = 'TEL_CEO_04_Leste'
  AND NOT EXISTS (SELECT 1 FROM gis.equipment WHERE location_desc = 'TEL_CTO_Paulista_101');

-- Splitter Oeste com fibra B rompida / atenuação crítica e Tag de Manutenção (LOTO)
INSERT INTO gis.equipment (
  location_desc, type_id, parent_equipment_id, status_0, status_1, status_2, status_3,
  normal_status_0, normal_status_1, normal_status_2, normal_status_3,
  monitoring_status_id, utility_domain, geom
)
SELECT 'TEL_Splitter_Oeste_205', 32, p.id, 1, 1, 2, 1, 1, 1, 1, 1, 3, 'telecom',
       ST_SetSRID(ST_MakePoint(-46.6495, -23.5440), 4326)
FROM gis.equipment p WHERE p.location_desc = 'TEL_DIO_Feeder_144F'
  AND NOT EXISTS (SELECT 1 FROM gis.equipment WHERE location_desc = 'TEL_Splitter_Oeste_205');

INSERT INTO gis.equipment (
  location_desc, type_id, parent_equipment_id, status_0, status_1, status_2, status_3,
  normal_status_0, normal_status_1, normal_status_2, normal_status_3,
  monitoring_status_id, utility_domain, geom
)
SELECT 'TEL_CTO_BarraFunda_206', 33, p.id, 1, 1, 1, 1, 1, 1, 1, 1, 1, 'telecom',
       ST_SetSRID(ST_MakePoint(-46.6610, -23.5310), 4326)
FROM gis.equipment p WHERE p.location_desc = 'TEL_Splitter_Oeste_205'
  AND NOT EXISTS (SELECT 1 FROM gis.equipment WHERE location_desc = 'TEL_CTO_BarraFunda_206');

INSERT INTO gis.equipment (
  location_desc, type_id, parent_equipment_id, status_0, status_1, status_2, status_3,
  normal_status_0, normal_status_1, normal_status_2, normal_status_3,
  monitoring_status_id, utility_domain, geom
)
SELECT 'TEL_Rota_Anel_Reserva_NA_01', 34, p.id, 2, 2, 2, 2, 2, 2, 2, 2, 1, 'telecom',
       ST_SetSRID(ST_MakePoint(-46.6580, -23.5490), 4326)
FROM gis.equipment p WHERE p.location_desc = 'TEL_CTO_Paulista_101'
  AND NOT EXISTS (SELECT 1 FROM gis.equipment WHERE location_desc = 'TEL_Rota_Anel_Reserva_NA_01');

-- Vista Esquemática Telecom / FTTH
INSERT INTO schematic.network_view (code, name, view_kind, description, metadata)
VALUES (
  'demo_telecom_ftth',
  '🌐 Rede Telecom FTTH — POP Sé OLT-01 & Anel Óptico Paulista/Barra Funda',
  'hybrid',
  'Diagrama óptico GPON/FTTH com potência óptica (dBm), atenuação (dB), CEO, Splitters, CTOs e rota de proteção em anel (NA).',
  '{"utility_domain":"telecom","wavelength_nm":1490,"technology":"GPON_FTTH"}'::jsonb
)
ON CONFLICT (code) DO UPDATE
  SET name        = EXCLUDED.name,
      view_kind   = EXCLUDED.view_kind,
      description = EXCLUDED.description,
      metadata    = EXCLUDED.metadata;

DELETE FROM schematic.view_edge WHERE view_id = (SELECT id FROM schematic.network_view WHERE code = 'demo_telecom_ftth');
DELETE FROM schematic.view_node WHERE view_id = (SELECT id FROM schematic.network_view WHERE code = 'demo_telecom_ftth');

INSERT INTO schematic.view_node (view_id, seq_no, label, symbol_code, equipment_id, focus_lat, focus_lng, props)
SELECT v.id, x.seq_no, x.label, x.symbol_code, e.id, ST_Y(e.geom), ST_X(e.geom), x.props::jsonb
FROM schematic.network_view v
JOIN (
  VALUES
    (1, 'POP Sé — OLT-01 (Tx +4.5 dBm)',            'substation',   'TEL_POP_Se_OLT01',           '{"role":"source","branch":"trunk","tx_dbm":4.5}'),
    (2, 'DIO / Cabo Feeder 144F (Tubo Verde/Amarelo)','busbar',     'TEL_DIO_Feeder_144F',        '{"role":"trunk","branch":"trunk","fibers":144}'),
    (3, 'CEO-04 Emenda Leste (Fusão OK)',           'switch_nc',    'TEL_CEO_04_Leste',           '{"role":"protection","branch":"east","normal_state":"NC"}'),
    (4, 'CTO Paulista-101 (16 Assinantes · -17 dBm)','transformer', 'TEL_CTO_Paulista_101',       '{"role":"load","branch":"east","rx_dbm":-17.2}'),
    (5, 'Splitter Oeste 1:16 (LOS Fibra B + LOTO)', 'switch_nc',    'TEL_Splitter_Oeste_205',     '{"role":"switch","branch":"west","normal_state":"NC","abnormal_open_phase":"B","hold_tag":true}'),
    (6, 'CTO Barra Funda-206 (Sinal Degradado -29 dBm)','transformer','TEL_CTO_BarraFunda_206',   '{"role":"load","branch":"west","rx_dbm":-29.4}'),
    (7, 'Chave Óptica Anel Proteção (NA Standby)',  'tie_switch_no','TEL_Rota_Anel_Reserva_NA_01','{"role":"tie_switch","branch":"tie_east_west","normal_state":"NO"}')
) AS x(seq_no, label, symbol_code, eq_code, props) ON TRUE
LEFT JOIN gis.equipment e ON e.location_desc = x.eq_code
WHERE v.code = 'demo_telecom_ftth';

INSERT INTO schematic.view_edge (view_id, from_node_id, to_node_id, edge_kind, label, active_power_kw, reactive_power_kvar, props)
SELECT v.id, nf.id, nt.id, x.edge_kind, x.label, x.optical_dbm, x.attenuation_db, x.props::jsonb
FROM schematic.network_view v
JOIN (
  VALUES
    (1, 2, 'feeder_line', 'Cabo Feeder 144F Saída POP',  3.8,  0.7, '{"optical_dbm":3.8,"attenuation_db":0.7,"unit_primary":"dBm","unit_secondary":"dB"}'),
    (2, 3, 'feeder_line', 'Rota Subterrânea Leste 72F',  1.2,  2.6, '{"optical_dbm":1.2,"attenuation_db":2.6,"unit_primary":"dBm","unit_secondary":"dB"}'),
    (3, 4, 'feeder_line', 'Drop Distribuição Paulista',-17.2, 18.4, '{"optical_dbm":-17.2,"attenuation_db":18.4,"unit_primary":"dBm","unit_secondary":"dB"}'),
    (2, 5, 'feeder_line', 'Rota Aérea Oeste 36F',        0.5,  3.3, '{"optical_dbm":0.5,"attenuation_db":3.3,"unit_primary":"dBm","unit_secondary":"dB"}'),
    (5, 6, 'feeder_line', 'Trecho c/ Macrocurvatura B',-29.4, 29.9, '{"optical_dbm":-29.4,"attenuation_db":29.9,"unit_primary":"dBm","unit_secondary":"dB"}'),
    (4, 7, 'tie_open',    'Fibra Escura Anel Leste',   -17.5,  0.3, '{"optical_dbm":-17.5,"attenuation_db":0.3,"unit_primary":"dBm","unit_secondary":"dB","normal_open":true}'),
    (6, 7, 'tie_open',    'Rota Redundante Barra Funda',-18.0, 0.8, '{"optical_dbm":-18.0,"attenuation_db":0.8,"unit_primary":"dBm","unit_secondary":"dB","normal_open":true}')
) AS x(from_seq, to_seq, edge_kind, label, optical_dbm, attenuation_db, props) ON TRUE
JOIN schematic.view_node nf ON nf.view_id = v.id AND nf.seq_no = x.from_seq
JOIN schematic.view_node nt ON nt.view_id = v.id AND nt.seq_no = x.to_seq
WHERE v.code = 'demo_telecom_ftth';

-- =============================================================================
-- 5. Consumidores de demonstração Multi-Utility para Rollup a jusante
-- =============================================================================
INSERT INTO gis.consumer (account_number, status_id, type_id, equipment_id, first_name, last_name, location_desc, utility_domain, geom)
SELECT 'WATER-ACC-9001', 1, 1, e.id, 'Hospital', 'Jardins (Crítico Água)', 'WATER_VRP_Jardins_102', 'water', e.geom
FROM gis.equipment e WHERE e.location_desc = 'WATER_VRP_Jardins_102'
  AND NOT EXISTS (SELECT 1 FROM gis.consumer WHERE account_number = 'WATER-ACC-9001');

INSERT INTO gis.consumer (account_number, status_id, type_id, equipment_id, first_name, last_name, location_desc, utility_domain, geom)
SELECT 'WATER-ACC-9002', 1, 1, e.id, 'Condomínio', 'Consolação Bloco A', 'WATER_VRP_Consolacao_206', 'water', e.geom
FROM gis.equipment e WHERE e.location_desc = 'WATER_VRP_Consolacao_206'
  AND NOT EXISTS (SELECT 1 FROM gis.consumer WHERE account_number = 'WATER-ACC-9002');

INSERT INTO gis.consumer (account_number, status_id, type_id, equipment_id, first_name, last_name, location_desc, utility_domain, geom)
SELECT 'GAS-ACC-8001', 1, 1, e.id, 'Polo', 'Gastronômico Mooca', 'GAS_ERP_Mooca_11', 'gas', e.geom
FROM gis.equipment e WHERE e.location_desc = 'GAS_ERP_Mooca_11'
  AND NOT EXISTS (SELECT 1 FROM gis.consumer WHERE account_number = 'GAS-ACC-8001');

INSERT INTO gis.consumer (account_number, status_id, type_id, equipment_id, first_name, last_name, location_desc, utility_domain, geom)
SELECT 'GAS-ACC-8002', 1, 1, e.id, 'Padaria & Cozinha', 'Bela Vista', 'GAS_ERP_BelaVista_21', 'gas', e.geom
FROM gis.equipment e WHERE e.location_desc = 'GAS_ERP_BelaVista_21'
  AND NOT EXISTS (SELECT 1 FROM gis.consumer WHERE account_number = 'GAS-ACC-8002');

INSERT INTO gis.consumer (account_number, status_id, type_id, equipment_id, first_name, last_name, location_desc, utility_domain, geom)
SELECT 'TEL-ACC-7001', 1, 1, e.id, 'DataCenter', 'Paulista Link Dedicado', 'TEL_CTO_Paulista_101', 'telecom', e.geom
FROM gis.equipment e WHERE e.location_desc = 'TEL_CTO_Paulista_101'
  AND NOT EXISTS (SELECT 1 FROM gis.consumer WHERE account_number = 'TEL-ACC-7001');

INSERT INTO gis.consumer (account_number, status_id, type_id, equipment_id, first_name, last_name, location_desc, utility_domain, geom)
SELECT 'TEL-ACC-7002', 1, 1, e.id, 'Hub Logístico', 'Barra Funda FTTH', 'TEL_CTO_BarraFunda_206', 'telecom', e.geom
FROM gis.equipment e WHERE e.location_desc = 'TEL_CTO_BarraFunda_206'
  AND NOT EXISTS (SELECT 1 FROM gis.consumer WHERE account_number = 'TEL-ACC-7002');

COMMIT;
