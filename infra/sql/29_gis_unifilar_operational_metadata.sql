-- ============================================================================
-- TabGis — Etapa 1 (E1.1): Núcleo Conectivo GIS & Estados Operacionais de Rede
-- ============================================================================
-- Objetivo:
--   1. Expandir ref.equipment_type com dispositivos de manobra/proteção (Disjuntor,
--      Religador, Chave Seccionadora NF, Chave de Socorro NA, Fusível).
--   2. Criar ref.monitoring_status (Telemetria SCADA e Tag de Bloqueio / LOTO).
--   3. Enriquecer a rede POC (gis.equipment + schematic) com estados normais vs
--      atuais (status_0..3 vs normal_status_0..3), chave de socorro NA entre
--      alimentadores e ativo em condição anormal com bloqueio SCADA.
-- Idempotente. Ordem: após 14, 16, 17, 26, 27, 28.
-- ============================================================================

BEGIN;

-- 1. Catálogo expandido de tipos de equipamento (ref.equipment_type)
INSERT INTO ref.equipment_type (id, code, label_en, label_pt)
VALUES
  (1, 'substation',    'Substation',                'Subestação'),
  (2, 'feeder',        'Feeder',                    'Alimentador'),
  (3, 'transformer',   'Transformer',               'Transformador'),
  (4, 'load',          'Load',                      'Carga'),
  (5, 'breaker',       'Circuit Breaker',           'Disjuntor'),
  (6, 'recloser',      'Automatic Recloser',        'Religador Automático'),
  (7, 'switch_nc',     'Sectionalizer Switch (NC)', 'Chave Seccionadora (NF)'),
  (8, 'tie_switch_no', 'Tie Switch (NO)',           'Chave de Socorro (NA)'),
  (9, 'fuse',          'Fuse Cutout',               'Chave Fusível')
ON CONFLICT (id) DO UPDATE
  SET code     = EXCLUDED.code,
      label_en = EXCLUDED.label_en,
      label_pt = EXCLUDED.label_pt;

-- 2. Catálogo de estado de monitorização / bloqueio SCADA (ref.monitoring_status)
CREATE TABLE IF NOT EXISTS ref.monitoring_status (
  id SMALLINT PRIMARY KEY,
  code VARCHAR(32) NOT NULL UNIQUE,
  label_en VARCHAR(120),
  label_pt VARCHAR(120)
);

INSERT INTO ref.monitoring_status (id, code, label_en, label_pt)
VALUES
  (1, 'telemetered',  'Telemetered (SCADA OK)',         'Telemetrado (SCADA OK)'),
  (2, 'no_comm',      'Telemetry Communication Lost',   'Sem Comunicação SCADA'),
  (3, 'hold_tag',     'SCADA Hold Tag / LOTO Blocked',  'Bloqueio de Segurança (Tag SCADA / LOTO)'),
  (4, 'manual_local', 'Manual / Local Operation Only',  'Operação Manual / Local')
ON CONFLICT (id) DO UPDATE
  SET code     = EXCLUDED.code,
      label_en = EXCLUDED.label_en,
      label_pt = EXCLUDED.label_pt;

-- 3. Garantir normal_status_0..3 e monitoring_status_id nos equipamentos existentes
UPDATE gis.equipment
SET normal_status_0 = COALESCE(normal_status_0, 1),
    normal_status_1 = COALESCE(normal_status_1, 1),
    normal_status_2 = COALESCE(normal_status_2, 1),
    normal_status_3 = COALESCE(normal_status_3, 1),
    monitoring_status_id = COALESCE(monitoring_status_id, 1)
WHERE location_desc LIKE 'POC_DEMO_%' OR location_desc LIKE 'TR-%';

-- 4. Inserir dispositivos de manobra na árvore POC (Religador Leste, Chave Seccionadora Oeste e Chave NA de Socorro)
DO $$
DECLARE
  eq_se     BIGINT;
  eq_fd_l   BIGINT;
  eq_fd_o   BIGINT;
  eq_rl_l   BIGINT;
  eq_ch_o   BIGINT;
  eq_tie_na BIGINT;
  eq_tr_l   BIGINT;
  eq_tr_o   BIGINT;
  vid_tree  BIGINT;
  vid_feed  BIGINT;
  n_se      BIGINT;
  n_el      BIGINT;
  n_eo      BIGINT;
  n_rll     BIGINT;
  n_cho     BIGINT;
  n_tie     BIGINT;
  n_tl      BIGINT;
  n_to      BIGINT;
BEGIN
  SELECT id INTO eq_se   FROM gis.equipment WHERE location_desc = 'POC_DEMO_Subestação Sé' LIMIT 1;
  SELECT id INTO eq_fd_l FROM gis.equipment WHERE location_desc = 'POC_DEMO_Alimentador Leste-01' LIMIT 1;
  SELECT id INTO eq_fd_o FROM gis.equipment WHERE location_desc = 'POC_DEMO_Alimentador Oeste-02' LIMIT 1;
  SELECT id INTO eq_tr_l FROM gis.equipment WHERE location_desc = 'POC_DEMO_TR_Leste_150kVA' LIMIT 1;
  SELECT id INTO eq_tr_o FROM gis.equipment WHERE location_desc = 'POC_DEMO_TR_Oeste_300kVA' LIMIT 1;

  IF eq_se IS NULL OR eq_fd_l IS NULL OR eq_fd_o IS NULL THEN
    RAISE NOTICE '29_gis_unifilar_operational_metadata: base POC 14/27 ausente, ignorando seed incremental.';
    RETURN;
  END IF;

  -- 4.1 Religador Automático RL-Leste-201 (NF, Operação Normal, Telemetrado SCADA)
  SELECT id INTO eq_rl_l FROM gis.equipment WHERE location_desc = 'POC_DEMO_RL_Leste_201' LIMIT 1;
  IF eq_rl_l IS NULL THEN
    INSERT INTO gis.equipment (
      type_id, network_type_id, network_level_id,
      status_0, status_1, status_2, status_3,
      normal_status_0, normal_status_1, normal_status_2, normal_status_3,
      monitoring_status_id, parent_equipment_id, location_desc, geom
    ) VALUES (
      6, 1, 1,
      1, 1, 1, 1,
      1, 1, 1, 1,
      1, eq_fd_l, 'POC_DEMO_RL_Leste_201',
      ST_SetSRID(ST_MakePoint(-46.628200, -23.547800), 4326)
    ) RETURNING id INTO eq_rl_l;
  ELSE
    UPDATE gis.equipment
    SET type_id = 6,
        status_0 = 1, status_1 = 1, status_2 = 1, status_3 = 1,
        normal_status_0 = 1, normal_status_1 = 1, normal_status_2 = 1, normal_status_3 = 1,
        monitoring_status_id = 1,
        parent_equipment_id = eq_fd_l
    WHERE id = eq_rl_l;
  END IF;

  -- 4.2 Chave Seccionadora CH-Oeste-305 (FORA DO NORMAL: Aberta na Fase B/Geral + Tag de Bloqueio SCADA LOTO)
  SELECT id INTO eq_ch_o FROM gis.equipment WHERE location_desc = 'POC_DEMO_CH_Oeste_305' LIMIT 1;
  IF eq_ch_o IS NULL THEN
    INSERT INTO gis.equipment (
      type_id, network_type_id, network_level_id,
      status_0, status_1, status_2, status_3,
      normal_status_0, normal_status_1, normal_status_2, normal_status_3,
      monitoring_status_id, parent_equipment_id, location_desc, geom
    ) VALUES (
      7, 1, 1,
      2, 1, 2, 1,
      1, 1, 1, 1,
      3, eq_fd_o, 'POC_DEMO_CH_Oeste_305',
      ST_SetSRID(ST_MakePoint(-46.638650, -23.553550), 4326)
    ) RETURNING id INTO eq_ch_o;
  ELSE
    UPDATE gis.equipment
    SET type_id = 7,
        status_0 = 2, status_1 = 1, status_2 = 2, status_3 = 1,
        normal_status_0 = 1, normal_status_1 = 1, normal_status_2 = 1, normal_status_3 = 1,
        monitoring_status_id = 3,
        parent_equipment_id = eq_fd_o
    WHERE id = eq_ch_o;
  END IF;

  -- 4.3 Chave de Socorro NA (Fronteira Leste-01 <-> Oeste-02: Normalmente Aberta)
  SELECT id INTO eq_tie_na FROM gis.equipment WHERE location_desc = 'POC_DEMO_CH_NA_Socorro_01' LIMIT 1;
  IF eq_tie_na IS NULL THEN
    INSERT INTO gis.equipment (
      type_id, network_type_id, network_level_id,
      status_0, status_1, status_2, status_3,
      normal_status_0, normal_status_1, normal_status_2, normal_status_3,
      monitoring_status_id, parent_equipment_id, location_desc, geom
    ) VALUES (
      8, 1, 1,
      2, 2, 2, 2,
      2, 2, 2, 2,
      1, eq_rl_l, 'POC_DEMO_CH_NA_Socorro_01',
      ST_SetSRID(ST_MakePoint(-46.633500, -23.551200), 4326)
    ) RETURNING id INTO eq_tie_na;
  ELSE
    UPDATE gis.equipment
    SET type_id = 8,
        status_0 = 2, status_1 = 2, status_2 = 2, status_3 = 2,
        normal_status_0 = 2, normal_status_1 = 2, normal_status_2 = 2, normal_status_3 = 2,
        monitoring_status_id = 1,
        parent_equipment_id = eq_rl_l
    WHERE id = eq_tie_na;
  END IF;

  -- 4.4 Encadear Trafos sob seus respectivos dispositivos de manobra
  IF eq_tr_l IS NOT NULL THEN
    UPDATE gis.equipment
    SET parent_equipment_id = eq_rl_l,
        normal_status_0 = 1, normal_status_1 = 1, normal_status_2 = 1, normal_status_3 = 1,
        monitoring_status_id = 1
    WHERE id = eq_tr_l;
  END IF;

  IF eq_tr_o IS NOT NULL THEN
    UPDATE gis.equipment
    SET parent_equipment_id = eq_ch_o,
        normal_status_0 = 1, normal_status_1 = 1, normal_status_2 = 1, normal_status_3 = 1,
        monitoring_status_id = 4
    WHERE id = eq_tr_o;
  END IF;

  -- 5. Atualizar a vista `demo_tree_se` com os novos nós operacionais (Religador, Chave Anormal e Chave NA Socorro)
  SELECT id INTO vid_tree FROM schematic.network_view WHERE code = 'demo_tree_se' LIMIT 1;
  IF vid_tree IS NOT NULL THEN
    DELETE FROM schematic.view_edge WHERE view_id = vid_tree;
    DELETE FROM schematic.view_node WHERE view_id = vid_tree;

    INSERT INTO schematic.view_node (view_id, seq_no, label, symbol_code, equipment_id, focus_lat, focus_lng, props)
    VALUES (vid_tree, 1, 'SE Centro (13,8 kV)', 'substation', eq_se, -23.55051, -46.633308, '{"role":"source","voltage_kv":13.8}'::jsonb)
    RETURNING id INTO n_se;

    INSERT INTO schematic.view_node (view_id, seq_no, label, symbol_code, equipment_id, focus_lat, focus_lng, props)
    VALUES (vid_tree, 2, 'Alim. Leste-01', 'feeder', eq_fd_l, -23.5482, -46.6289, '{"branch":"east","feeder_code":"AL-LESTE-01"}'::jsonb)
    RETURNING id INTO n_el;

    INSERT INTO schematic.view_node (view_id, seq_no, label, symbol_code, equipment_id, focus_lat, focus_lng, props)
    VALUES (vid_tree, 3, 'RL-Leste-201 (NF)', 'recloser', eq_rl_l, -23.5478, -46.6282, '{"branch":"east","scada":true}'::jsonb)
    RETURNING id INTO n_rll;

    IF eq_tr_l IS NOT NULL THEN
      INSERT INTO schematic.view_node (view_id, seq_no, label, symbol_code, equipment_id, focus_lat, focus_lng, props)
      VALUES (vid_tree, 4, 'TR Leste 150 kVA', 'trafo', eq_tr_l, -23.5474, -46.6275, '{"branch":"east","sn_kva":150}'::jsonb)
      RETURNING id INTO n_tl;
    END IF;

    INSERT INTO schematic.view_node (view_id, seq_no, label, symbol_code, equipment_id, focus_lat, focus_lng, props)
    VALUES (vid_tree, 5, 'CH-NA Socorro 01 (Fronteira)', 'tie_switch_no', eq_tie_na, -23.5512, -46.6335, '{"branch":"tie","tie_between":["AL-LESTE-01","AL-OESTE-02"]}'::jsonb)
    RETURNING id INTO n_tie;

    INSERT INTO schematic.view_node (view_id, seq_no, label, symbol_code, equipment_id, focus_lat, focus_lng, props)
    VALUES (vid_tree, 6, 'Alim. Oeste-02', 'feeder', eq_fd_o, -23.5531, -46.6382, '{"branch":"west","feeder_code":"AL-OESTE-02"}'::jsonb)
    RETURNING id INTO n_eo;

    INSERT INTO schematic.view_node (view_id, seq_no, label, symbol_code, equipment_id, focus_lat, focus_lng, props)
    VALUES (vid_tree, 7, 'CH-Oeste-305 (Aberta/Bloq.)', 'switch_nc', eq_ch_o, -23.55355, -46.63865, '{"branch":"west","hold_tag":true,"abnormal_reason":"Fase B aberta - Equipe em linha"}'::jsonb)
    RETURNING id INTO n_cho;

    IF eq_tr_o IS NOT NULL THEN
      INSERT INTO schematic.view_node (view_id, seq_no, label, symbol_code, equipment_id, focus_lat, focus_lng, props)
      VALUES (vid_tree, 8, 'TR Oeste 300 kVA', 'trafo', eq_tr_o, -23.5540, -46.6391, '{"branch":"west","sn_kva":300}'::jsonb)
      RETURNING id INTO n_to;
    END IF;

    -- Arestas da vista demo_tree_se
    INSERT INTO schematic.view_edge (view_id, from_node_id, to_node_id, edge_kind, label, active_power_kw, reactive_power_kvar, props)
    VALUES
      (vid_tree, n_se,  n_el,  'line', 'Saída Leste', 620, 40, '{"branch":"east"}'::jsonb),
      (vid_tree, n_el,  n_rll, 'line', 'Tronco Leste', 610, 38, '{"branch":"east"}'::jsonb),
      (vid_tree, n_rll, n_tie, 'tie',  'Socorro NA ↔ Oeste-02', 0, 0, '{"is_tie":true,"normal_open":true}'::jsonb),
      (vid_tree, n_se,  n_eo,  'line', 'Saída Oeste', 580, 45, '{"branch":"west"}'::jsonb),
      (vid_tree, n_eo,  n_cho, 'line', 'Tronco Oeste', 575, 42, '{"branch":"west"}'::jsonb);

    IF n_tl IS NOT NULL THEN
      INSERT INTO schematic.view_edge (view_id, from_node_id, to_node_id, edge_kind, label, active_power_kw, reactive_power_kvar, props)
      VALUES (vid_tree, n_rll, n_tl, 'line', 'Ramal TR Leste', 140, 32, '{"branch":"east"}'::jsonb);
    END IF;

    IF n_to IS NOT NULL THEN
      INSERT INTO schematic.view_edge (view_id, from_node_id, to_node_id, edge_kind, label, active_power_kw, reactive_power_kvar, props)
      VALUES (vid_tree, n_cho, n_to, 'line', 'Ramal TR Oeste (Isolado)', 0, 0, '{"branch":"west","deenergized":true}'::jsonb);
    END IF;
  END IF;

  -- 6. Vincular Carga Agregada da vista demo_feeder_central ao Religador RL-Leste-201 se necessário
  SELECT id INTO vid_feed FROM schematic.network_view WHERE code = 'demo_feeder_central' LIMIT 1;
  IF vid_feed IS NOT NULL THEN
    UPDATE schematic.view_node
    SET equipment_id = eq_rl_l,
        symbol_code = 'recloser'
    WHERE view_id = vid_feed AND seq_no = 2;
  END IF;
END $$;

ANALYZE ref.equipment_type;
ANALYZE ref.monitoring_status;
ANALYZE gis.equipment;
ANALYZE schematic.view_node;
ANALYZE schematic.view_edge;

COMMIT;
