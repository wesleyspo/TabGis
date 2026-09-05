-- ============================================================================
-- TabGis — Hierarquia de rede (árvore / caminho à fonte) para ESQ
-- ============================================================================
-- Estende a massa POC (14): sob cada alimentador, um trafo + vista schematic em ramos.
-- Idempotente. Ordem: após 14 e 16/17.
-- ============================================================================

INSERT INTO ref.equipment_type (id, code, label_en, label_pt)
VALUES
  (3, 'transformer', 'Transformer', 'Transformador'),
  (4, 'load', 'Load', 'Carga')
ON CONFLICT (id) DO UPDATE
  SET code = EXCLUDED.code,
      label_en = EXCLUDED.label_en,
      label_pt = EXCLUDED.label_pt;

-- Trafo sob Alimentador Leste-01
INSERT INTO gis.equipment (
  type_id, network_type_id, network_level_id,
  status_0, status_1, status_2, status_3,
  parent_equipment_id, location_desc, geom
)
SELECT
  3, 2, 2,
  1, 1, 1, 1,
  e.id,
  'POC_DEMO_TR_Leste_150kVA',
  ST_SetSRID(ST_MakePoint(-46.627500, -23.547400), 4326)
FROM gis.equipment e
WHERE e.location_desc = 'POC_DEMO_Alimentador Leste-01'
  AND NOT EXISTS (
    SELECT 1 FROM gis.equipment x WHERE x.location_desc = 'POC_DEMO_TR_Leste_150kVA'
  );

-- Trafo sob Alimentador Oeste-02
INSERT INTO gis.equipment (
  type_id, network_type_id, network_level_id,
  status_0, status_1, status_2, status_3,
  parent_equipment_id, location_desc, geom
)
SELECT
  3, 2, 1,
  1, 1, 1, 1,
  e.id,
  'POC_DEMO_TR_Oeste_300kVA',
  ST_SetSRID(ST_MakePoint(-46.639100, -23.554000), 4326)
FROM gis.equipment e
WHERE e.location_desc = 'POC_DEMO_Alimentador Oeste-02'
  AND NOT EXISTS (
    SELECT 1 FROM gis.equipment x WHERE x.location_desc = 'POC_DEMO_TR_Oeste_300kVA'
  );

-- Consumidores nos trafos (além dos já ligados aos alimentadores)
INSERT INTO gis.consumer (
  account_number, status_id, type_id, equipment_id,
  last_name, city, state, geom, location_desc, utility_domain
)
SELECT
  'POC-DEMO-TR-L',
  1, 1, t.id,
  'Carga Leste', 'São Paulo', 'SP',
  ST_SetSRID(ST_MakePoint(-46.627200, -23.547100), 4326),
  'POC_DEMO_CONSUMER_TR_L',
  'energy'
FROM gis.equipment t
WHERE t.location_desc = 'POC_DEMO_TR_Leste_150kVA'
  AND NOT EXISTS (SELECT 1 FROM gis.consumer c WHERE c.account_number = 'POC-DEMO-TR-L');

INSERT INTO gis.consumer (
  account_number, status_id, type_id, equipment_id,
  last_name, city, state, geom, location_desc, utility_domain
)
SELECT
  'POC-DEMO-TR-O',
  1, 1, t.id,
  'Carga Oeste', 'São Paulo', 'SP',
  ST_SetSRID(ST_MakePoint(-46.639400, -23.554300), 4326),
  'POC_DEMO_CONSUMER_TR_O',
  'energy'
FROM gis.equipment t
WHERE t.location_desc = 'POC_DEMO_TR_Oeste_300kVA'
  AND NOT EXISTS (SELECT 1 FROM gis.consumer c WHERE c.account_number = 'POC-DEMO-TR-O');

-- Vista esquemática adicional: árvore (ramos) — código demo_tree_se
INSERT INTO schematic.network_view (code, name, view_kind, description, metadata)
VALUES (
  'demo_tree_se',
  'Árvore SE Centro (ramos)',
  'unifilar',
  'Hierarquia SE → alimentadores → trafos. Use o modo Árvore na UI ESQ para ver caminho à fonte e galhos.',
  jsonb_build_object('voltage_kv', 13.8, 'feeder_code', 'TREE-DEMO', 'layout', 'tree')
)
ON CONFLICT (code) DO UPDATE
  SET name = EXCLUDED.name,
      description = EXCLUDED.description,
      metadata = EXCLUDED.metadata;

DO $$
DECLARE
  vid BIGINT;
  n_se BIGINT;
  n_el BIGINT;
  n_eo BIGINT;
  n_tl BIGINT;
  n_to BIGINT;
  eq_se BIGINT;
  eq_el BIGINT;
  eq_eo BIGINT;
  eq_tl BIGINT;
  eq_to BIGINT;
BEGIN
  SELECT id INTO vid FROM schematic.network_view WHERE code = 'demo_tree_se';
  SELECT id INTO eq_se FROM gis.equipment WHERE location_desc = 'POC_DEMO_Subestação Sé';
  SELECT id INTO eq_el FROM gis.equipment WHERE location_desc = 'POC_DEMO_Alimentador Leste-01';
  SELECT id INTO eq_eo FROM gis.equipment WHERE location_desc = 'POC_DEMO_Alimentador Oeste-02';
  SELECT id INTO eq_tl FROM gis.equipment WHERE location_desc = 'POC_DEMO_TR_Leste_150kVA';
  SELECT id INTO eq_to FROM gis.equipment WHERE location_desc = 'POC_DEMO_TR_Oeste_300kVA';

  IF vid IS NULL OR eq_se IS NULL THEN
    RAISE NOTICE 'schematic tree: missing view or SE — skip';
    RETURN;
  END IF;

  DELETE FROM schematic.view_edge WHERE view_id = vid;
  DELETE FROM schematic.view_node WHERE view_id = vid;

  INSERT INTO schematic.view_node (view_id, seq_no, label, symbol_code, equipment_id, focus_lat, focus_lng, props)
  VALUES
    (vid, 1, 'SE Centro', 'substation', eq_se, -23.55051, -46.633308, '{"role":"source"}'::jsonb)
  RETURNING id INTO n_se;

  INSERT INTO schematic.view_node (view_id, seq_no, label, symbol_code, equipment_id, focus_lat, focus_lng, props)
  VALUES
    (vid, 2, 'Alim. Leste-01', 'breaker', eq_el, -23.5482, -46.6289, '{"branch":"east"}'::jsonb)
  RETURNING id INTO n_el;

  INSERT INTO schematic.view_node (view_id, seq_no, label, symbol_code, equipment_id, focus_lat, focus_lng, props)
  VALUES
    (vid, 3, 'Alim. Oeste-02', 'breaker', eq_eo, -23.5531, -46.6382, '{"branch":"west"}'::jsonb)
  RETURNING id INTO n_eo;

  IF eq_tl IS NOT NULL THEN
    INSERT INTO schematic.view_node (view_id, seq_no, label, symbol_code, equipment_id, focus_lat, focus_lng, props)
    VALUES
      (vid, 4, 'TR Leste 150 kVA', 'trafo', eq_tl, -23.5474, -46.6275, '{"branch":"east"}'::jsonb)
    RETURNING id INTO n_tl;
  END IF;

  IF eq_to IS NOT NULL THEN
    INSERT INTO schematic.view_node (view_id, seq_no, label, symbol_code, equipment_id, focus_lat, focus_lng, props)
    VALUES
      (vid, 5, 'TR Oeste 300 kVA', 'trafo', eq_to, -23.5540, -46.6391, '{"branch":"west"}'::jsonb)
    RETURNING id INTO n_to;
  END IF;

  -- Arestas: SE → ambos alimentadores; cada alimentador → seu trafo
  INSERT INTO schematic.view_edge (view_id, from_node_id, to_node_id, edge_kind, label, active_power_kw, reactive_power_kvar)
  VALUES
    (vid, n_se, n_el, 'line', 'Ramo Leste', 620, 40),
    (vid, n_se, n_eo, 'line', 'Ramo Oeste', 580, 45);

  IF n_tl IS NOT NULL THEN
    INSERT INTO schematic.view_edge (view_id, from_node_id, to_node_id, edge_kind, label, active_power_kw, reactive_power_kvar)
    VALUES (vid, n_el, n_tl, 'line', 'BT Leste', 140, 32);
  END IF;
  IF n_to IS NOT NULL THEN
    INSERT INTO schematic.view_edge (view_id, from_node_id, to_node_id, edge_kind, label, active_power_kw, reactive_power_kvar)
    VALUES (vid, n_eo, n_to, 'line', 'BT Oeste', 205, 48);
  END IF;
END $$;

ANALYZE gis.equipment;
ANALYZE schematic.view_node;
ANALYZE schematic.view_edge;
