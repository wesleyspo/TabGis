-- TabGis — Massa realista de rede MT / equipamentos (centro de SP)
-- Idempotente. Prefixo MV_REAL_* (+ correcção TR-* / TR-D*).
-- Não reinicia serviços. Não apaga POC_DEMO_* nem ordens.
-- Pré-requisitos: 14/26/27/29/32 (equipment, spans, vias, topo).
--
-- Entrega:
--   1) Corrigir TR-* tipados erroneamente como substation → transformer
--   2) Backbone SE → 3 alimentadores → DJ/RL/CH/FU/TR + NA de socorro
--   3) Spans gis.network_span com from/to e geometria encaixada em vias
--   4) Hierarquia parent_equipment_id nos TR-D* (órgãos OMS)
--   5) Vista esquemática mv_real_se_centro (nós-chave, sem cada trecho)

BEGIN;

-- ---------------------------------------------------------------------------
-- 0) Corrigir massa sintética TR-* / TR-D* (script 26 tipou tudo como SE)
-- ---------------------------------------------------------------------------
UPDATE gis.equipment e
SET
  type_id = 3,                 -- transformer
  network_type_id = COALESCE(network_type_id, 2),
  network_level_id = COALESCE(network_level_id, 2),
  utility_domain = COALESCE(NULLIF(utility_domain, ''), 'electric'),
  status_0 = COALESCE(status_0, 1),
  status_1 = COALESCE(status_1, 1),
  status_2 = COALESCE(status_2, 1),
  status_3 = COALESCE(status_3, 1),
  normal_status_0 = COALESCE(normal_status_0, 1),
  normal_status_1 = COALESCE(normal_status_1, 1),
  normal_status_2 = COALESCE(normal_status_2, 1),
  normal_status_3 = COALESCE(normal_status_3, 1),
  monitoring_status_id = COALESCE(monitoring_status_id, 1)
WHERE e.location_desc ~ '^TR-'
  AND e.type_id = 1;

UPDATE gis.equipment e
SET utility_domain = 'electric'
WHERE e.location_desc LIKE 'POC_DEMO_%'
  AND (e.utility_domain IS NULL OR e.utility_domain = '');

-- ---------------------------------------------------------------------------
-- 1) Catálogo auxiliar: pontos do backbone ao longo do corredor Sé→Paulista
--    (frações sobre a união das vias eléctricas NET_VIA_DEMO_EL_*)
-- ---------------------------------------------------------------------------
CREATE TEMP TABLE tmp_mv_backbone (
  code            VARCHAR(96) PRIMARY KEY,
  eq_type_code    VARCHAR(64) NOT NULL,
  label           TEXT NOT NULL,
  parent_code     VARCHAR(96),
  feeder_code     VARCHAR(32),
  frac            DOUBLE PRECISION,          -- posição ao longo do tronco (0..1)
  lng             DOUBLE PRECISION,          -- override opcional
  lat             DOUBLE PRECISION,
  status_0        SMALLINT NOT NULL DEFAULT 1,
  status_1        SMALLINT NOT NULL DEFAULT 1,
  status_2        SMALLINT NOT NULL DEFAULT 1,
  status_3        SMALLINT NOT NULL DEFAULT 1,
  normal_0        SMALLINT NOT NULL DEFAULT 1,
  normal_1        SMALLINT NOT NULL DEFAULT 1,
  normal_2        SMALLINT NOT NULL DEFAULT 1,
  normal_3        SMALLINT NOT NULL DEFAULT 1,
  monitoring_code VARCHAR(32) NOT NULL DEFAULT 'telemetered',
  is_tie          BOOLEAN NOT NULL DEFAULT FALSE,
  kva             INTEGER,
  notes           TEXT
) ON COMMIT DROP;

-- Tronco de referência (Sé → Brigadeiro via EL_01..04)
CREATE TEMP TABLE tmp_mv_trunk AS
SELECT ST_LineMerge(ST_Collect(span_geom)) AS geom
FROM (
  SELECT span_geom
  FROM gis.network_span
  WHERE code IN (
    'NET_VIA_DEMO_EL_01', 'NET_VIA_DEMO_EL_02',
    'NET_VIA_DEMO_EL_03', 'NET_VIA_DEMO_EL_04'
  )
  AND span_geom IS NOT NULL
  ORDER BY code
) s;

-- Fallback se merge falhar: linha recta Sé→Paulista
UPDATE tmp_mv_trunk
SET geom = ST_SetSRID(ST_MakeLine(
  ST_MakePoint(-46.63330, -23.55050),
  ST_MakePoint(-46.64800, -23.56800)
), 4326)
WHERE geom IS NULL OR ST_IsEmpty(geom) OR GeometryType(geom) NOT IN ('LINESTRING', 'MULTILINESTRING');

-- Se MULTILINESTRING, pega o maior componente
UPDATE tmp_mv_trunk
SET geom = (
  SELECT (d).geom
  FROM (
    SELECT ST_Dump(geom) AS d FROM tmp_mv_trunk
  ) x
  ORDER BY ST_Length((d).geom) DESC
  LIMIT 1
)
WHERE GeometryType(geom) = 'MULTILINESTRING';

INSERT INTO tmp_mv_backbone (
  code, eq_type_code, label, parent_code, feeder_code, frac,
  status_0, status_1, status_2, status_3,
  normal_0, normal_1, normal_2, normal_3,
  monitoring_code, is_tie, kva, notes
) VALUES
  -- Fonte
  ('MV_REAL_SE_CENTRO', 'substation', 'SE Centro (13,8 kV)', NULL, NULL, 0.00,
    1,1,1,1, 1,1,1,1, 'telemetered', false, NULL, 'Barramento MT SE Sé'),

  -- Alimentador Leste (tronco 0.05 → 0.45)
  ('MV_REAL_AL_LESTE_01', 'feeder', 'AL-Leste-01', 'MV_REAL_SE_CENTRO', 'AL-Leste-01', 0.04,
    1,1,1,1, 1,1,1,1, 'telemetered', false, NULL, 'Alimentador radial Leste'),
  ('MV_REAL_DJ_AL01', 'breaker', 'DJ-AL01 (saída SE)', 'MV_REAL_AL_LESTE_01', 'AL-Leste-01', 0.06,
    1,1,1,1, 1,1,1,1, 'telemetered', false, NULL, 'Disjuntor de saída'),
  ('MV_REAL_RL_201', 'recloser', 'RL-201 (NF)', 'MV_REAL_DJ_AL01', 'AL-Leste-01', 0.12,
    1,1,1,1, 1,1,1,1, 'telemetered', false, NULL, 'Religador de tronco'),
  ('MV_REAL_CH_210', 'switch_nc', 'CH-210 (NF)', 'MV_REAL_RL_201', 'AL-Leste-01', 0.18,
    1,1,1,1, 1,1,1,1, 'telemetered', false, NULL, 'Chave seccionadora'),
  ('MV_REAL_FU_211', 'fuse', 'FU-211', 'MV_REAL_CH_210', 'AL-Leste-01', 0.20,
    1,1,1,1, 1,1,1,1, 'telemetered', false, NULL, 'Elo fusível ramal'),
  ('MV_REAL_TR_L211', 'transformer', 'TR-L211 150 kVA', 'MV_REAL_FU_211', 'AL-Leste-01', 0.21,
    1,1,1,1, 1,1,1,1, 'telemetered', false, 150, 'Trafo distribuição'),
  ('MV_REAL_CH_220', 'switch_nc', 'CH-220 (NF)', 'MV_REAL_RL_201', 'AL-Leste-01', 0.28,
    1,1,1,1, 1,1,1,1, 'telemetered', false, NULL, NULL),
  ('MV_REAL_FU_221', 'fuse', 'FU-221', 'MV_REAL_CH_220', 'AL-Leste-01', 0.30,
    1,1,1,1, 1,1,1,1, 'telemetered', false, NULL, NULL),
  ('MV_REAL_TR_L221', 'transformer', 'TR-L221 225 kVA', 'MV_REAL_FU_221', 'AL-Leste-01', 0.31,
    1,1,1,1, 1,1,1,1, 'telemetered', false, 225, NULL),
  ('MV_REAL_RL_230', 'recloser', 'RL-230 (NF)', 'MV_REAL_RL_201', 'AL-Leste-01', 0.36,
    1,1,1,1, 1,1,1,1, 'telemetered', false, NULL, 'Religador a jusante'),
  ('MV_REAL_CH_240', 'switch_nc', 'CH-240 (NF)', 'MV_REAL_RL_230', 'AL-Leste-01', 0.40,
    1,1,1,1, 1,1,1,1, 'telemetered', false, NULL, NULL),
  ('MV_REAL_FU_241', 'fuse', 'FU-241', 'MV_REAL_CH_240', 'AL-Leste-01', 0.42,
    1,1,1,1, 1,1,1,1, 'telemetered', false, NULL, NULL),
  ('MV_REAL_TR_L241', 'transformer', 'TR-L241 300 kVA', 'MV_REAL_FU_241', 'AL-Leste-01', 0.43,
    1,1,1,1, 1,1,1,1, 'telemetered', false, 300, 'Hospital / crítico'),
  ('MV_REAL_TR_L245', 'transformer', 'TR-L245 112,5 kVA', 'MV_REAL_CH_240', 'AL-Leste-01', 0.45,
    1,1,1,1, 1,1,1,1, 'telemetered', false, 112, NULL),

  -- Alimentador Oeste (usa ramo EL_05/06 — frac mapeada no tronco + offset lat)
  ('MV_REAL_AL_OESTE_02', 'feeder', 'AL-Oeste-02', 'MV_REAL_SE_CENTRO', 'AL-Oeste-02', 0.05,
    1,1,1,1, 1,1,1,1, 'telemetered', false, NULL, 'Alimentador radial Oeste'),
  ('MV_REAL_DJ_AL02', 'breaker', 'DJ-AL02 (saída SE)', 'MV_REAL_AL_OESTE_02', 'AL-Oeste-02', 0.07,
    1,1,1,1, 1,1,1,1, 'telemetered', false, NULL, NULL),
  ('MV_REAL_RL_301', 'recloser', 'RL-301 (NF)', 'MV_REAL_DJ_AL02', 'AL-Oeste-02', 0.15,
    1,1,1,1, 1,1,1,1, 'telemetered', false, NULL, NULL),
  ('MV_REAL_CH_305', 'switch_nc', 'CH-305 (ABERTA + LOTO)', 'MV_REAL_RL_301', 'AL-Oeste-02', 0.22,
    2,2,2,2, 1,1,1,1, 'hold_tag', false, NULL, 'Anormalmente aberta com bloqueio'),
  ('MV_REAL_FU_310', 'fuse', 'FU-310', 'MV_REAL_RL_301', 'AL-Oeste-02', 0.26,
    1,1,1,1, 1,1,1,1, 'telemetered', false, NULL, NULL),
  ('MV_REAL_TR_O310', 'transformer', 'TR-O310 300 kVA', 'MV_REAL_FU_310', 'AL-Oeste-02', 0.27,
    1,1,1,1, 1,1,1,1, 'telemetered', false, 300, NULL),
  ('MV_REAL_CH_320', 'switch_nc', 'CH-320 (NF)', 'MV_REAL_RL_301', 'AL-Oeste-02', 0.33,
    1,1,1,1, 1,1,1,1, 'telemetered', false, NULL, NULL),
  ('MV_REAL_TR_O320', 'transformer', 'TR-O320 150 kVA', 'MV_REAL_CH_320', 'AL-Oeste-02', 0.34,
    1,1,1,1, 1,1,1,1, 'telemetered', false, 150, NULL),
  ('MV_REAL_TR_O330', 'transformer', 'TR-O330 75 kVA', 'MV_REAL_CH_320', 'AL-Oeste-02', 0.38,
    1,1,1,1, 1,1,1,1, 'telemetered', false, 75, NULL),

  -- Alimentador Centro (Paulista / Consolação)
  ('MV_REAL_AL_CENTRO_03', 'feeder', 'AL-Centro-03', 'MV_REAL_SE_CENTRO', 'AL-Centro-03', 0.48,
    1,1,1,1, 1,1,1,1, 'telemetered', false, NULL, 'Alimentador radial Centro'),
  ('MV_REAL_DJ_AL03', 'breaker', 'DJ-AL03 (saída SE)', 'MV_REAL_AL_CENTRO_03', 'AL-Centro-03', 0.50,
    1,1,1,1, 1,1,1,1, 'telemetered', false, NULL, NULL),
  ('MV_REAL_RL_401', 'recloser', 'RL-401 (NF)', 'MV_REAL_DJ_AL03', 'AL-Centro-03', 0.58,
    1,1,1,1, 1,1,1,1, 'telemetered', false, NULL, NULL),
  ('MV_REAL_CH_410', 'switch_nc', 'CH-410 (NF)', 'MV_REAL_RL_401', 'AL-Centro-03', 0.65,
    1,1,1,1, 1,1,1,1, 'telemetered', false, NULL, NULL),
  ('MV_REAL_FU_411', 'fuse', 'FU-411', 'MV_REAL_CH_410', 'AL-Centro-03', 0.67,
    1,1,1,1, 1,1,1,1, 'telemetered', false, NULL, NULL),
  ('MV_REAL_TR_C411', 'transformer', 'TR-C411 500 kVA', 'MV_REAL_FU_411', 'AL-Centro-03', 0.68,
    1,1,1,1, 1,1,1,1, 'telemetered', false, 500, 'Shopping / carga densa'),
  ('MV_REAL_CH_420', 'switch_nc', 'CH-420 (NF)', 'MV_REAL_RL_401', 'AL-Centro-03', 0.75,
    1,1,1,1, 1,1,1,1, 'telemetered', false, NULL, NULL),
  ('MV_REAL_TR_C420', 'transformer', 'TR-C420 225 kVA', 'MV_REAL_CH_420', 'AL-Centro-03', 0.76,
    1,1,1,1, 1,1,1,1, 'telemetered', false, 225, NULL),
  ('MV_REAL_TR_C430', 'transformer', 'TR-C430 150 kVA', 'MV_REAL_CH_420', 'AL-Centro-03', 0.82,
    1,1,1,1, 1,1,1,1, 'telemetered', false, 150, NULL),
  ('MV_REAL_RL_440', 'recloser', 'RL-440 (NF)', 'MV_REAL_RL_401', 'AL-Centro-03', 0.88,
    1,1,1,1, 1,1,1,1, 'telemetered', false, NULL, NULL),
  ('MV_REAL_TR_C450', 'transformer', 'TR-C450 112,5 kVA', 'MV_REAL_RL_440', 'AL-Centro-03', 0.92,
    1,1,1,1, 1,1,1,1, 'telemetered', false, 112, NULL),

  -- Fronteiras NA (socorro)
  ('MV_REAL_CH_NA_L_O', 'tie_switch_no', 'CH-NA Leste↔Oeste', 'MV_REAL_CH_240', 'AL-Leste-01', 0.44,
    2,2,2,2, 2,2,2,2, 'telemetered', true, NULL, 'Normalmente aberta entre AL-Leste e AL-Oeste'),
  ('MV_REAL_CH_NA_L_C', 'tie_switch_no', 'CH-NA Leste↔Centro', 'MV_REAL_TR_L245', 'AL-Leste-01', 0.47,
    2,2,2,2, 2,2,2,2, 'telemetered', true, NULL, 'Normalmente aberta entre AL-Leste e AL-Centro');

-- Offsets laterais para ramais Oeste (não colapsar no mesmo ponto do tronco)
UPDATE tmp_mv_backbone b
SET
  lng = ST_X(ST_LineInterpolatePoint((SELECT geom FROM tmp_mv_trunk), LEAST(GREATEST(b.frac, 0), 1)))
        + CASE
            WHEN b.feeder_code = 'AL-Oeste-02' THEN -0.0045
            WHEN b.feeder_code = 'AL-Centro-03' THEN 0.0015
            ELSE 0
          END,
  lat = ST_Y(ST_LineInterpolatePoint((SELECT geom FROM tmp_mv_trunk), LEAST(GREATEST(b.frac, 0), 1)))
        + CASE
            WHEN b.feeder_code = 'AL-Oeste-02' THEN 0.0030
            WHEN b.feeder_code = 'AL-Centro-03' THEN -0.0020
            ELSE 0
          END
WHERE b.lng IS NULL;

-- SE no ponto real conhecido
UPDATE tmp_mv_backbone
SET lng = -46.633308, lat = -23.550510
WHERE code = 'MV_REAL_SE_CENTRO';

-- ---------------------------------------------------------------------------
-- 2) Upsert equipamentos do backbone
-- ---------------------------------------------------------------------------
INSERT INTO gis.equipment (
  type_id, network_type_id, network_level_id,
  status_0, status_1, status_2, status_3,
  normal_status_0, normal_status_1, normal_status_2, normal_status_3,
  monitoring_status_id, parent_equipment_id, location_desc, geom, utility_domain
)
SELECT
  et.id,
  CASE WHEN b.eq_type_code = 'substation' THEN 1 ELSE 2 END,
  CASE
    WHEN b.eq_type_code = 'substation' THEN 1
    WHEN b.eq_type_code IN ('feeder', 'breaker') THEN 1
    ELSE 2
  END,
  b.status_0, b.status_1, b.status_2, b.status_3,
  b.normal_0, b.normal_1, b.normal_2, b.normal_3,
  ms.id,
  NULL,
  b.code,
  ST_SetSRID(ST_MakePoint(b.lng, b.lat), 4326),
  'electric'
FROM tmp_mv_backbone b
JOIN ref.equipment_type et ON et.code = b.eq_type_code
JOIN ref.monitoring_status ms ON ms.code = b.monitoring_code
WHERE NOT EXISTS (
  SELECT 1 FROM gis.equipment e WHERE e.location_desc = b.code
);

-- Actualiza geometria / estados se já existirem
UPDATE gis.equipment e
SET
  type_id = et.id,
  status_0 = b.status_0,
  status_1 = b.status_1,
  status_2 = b.status_2,
  status_3 = b.status_3,
  normal_status_0 = b.normal_0,
  normal_status_1 = b.normal_1,
  normal_status_2 = b.normal_2,
  normal_status_3 = b.normal_3,
  monitoring_status_id = ms.id,
  geom = ST_SetSRID(ST_MakePoint(b.lng, b.lat), 4326),
  utility_domain = 'electric'
FROM tmp_mv_backbone b
JOIN ref.equipment_type et ON et.code = b.eq_type_code
JOIN ref.monitoring_status ms ON ms.code = b.monitoring_code
WHERE e.location_desc = b.code;

-- Pais (2ª passagem — IDs já existem)
UPDATE gis.equipment child
SET parent_equipment_id = parent.id
FROM tmp_mv_backbone b
JOIN gis.equipment parent ON parent.location_desc = b.parent_code
WHERE child.location_desc = b.code
  AND b.parent_code IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 3) Ligar POC_DEMO existentes ao backbone (sem duplicar códigos)
-- ---------------------------------------------------------------------------
UPDATE gis.equipment e
SET parent_equipment_id = (
  SELECT p.id FROM gis.equipment p WHERE p.location_desc = 'MV_REAL_SE_CENTRO'
)
WHERE e.location_desc IN ('POC_DEMO_Alimentador Leste-01', 'POC_DEMO_Alimentador Oeste-02')
  AND e.parent_equipment_id IS DISTINCT FROM (
    SELECT p.id FROM gis.equipment p WHERE p.location_desc = 'MV_REAL_SE_CENTRO'
  );

UPDATE gis.equipment e
SET parent_equipment_id = (
  SELECT p.id FROM gis.equipment p WHERE p.location_desc = 'MV_REAL_RL_201'
)
WHERE e.location_desc = 'POC_DEMO_RL_Leste_201';

UPDATE gis.equipment e
SET parent_equipment_id = (
  SELECT p.id FROM gis.equipment p WHERE p.location_desc = 'MV_REAL_FU_211'
)
WHERE e.location_desc = 'POC_DEMO_TR_Leste_150kVA';

UPDATE gis.equipment e
SET parent_equipment_id = (
  SELECT p.id FROM gis.equipment p WHERE p.location_desc = 'MV_REAL_FU_310'
)
WHERE e.location_desc = 'POC_DEMO_TR_Oeste_300kVA';

UPDATE gis.equipment e
SET
  parent_equipment_id = (
    SELECT p.id FROM gis.equipment p WHERE p.location_desc = 'MV_REAL_RL_301'
  ),
  status_0 = 2, status_1 = 2, status_2 = 2, status_3 = 2,
  normal_status_0 = 1, normal_status_1 = 1, normal_status_2 = 1, normal_status_3 = 1,
  monitoring_status_id = (SELECT id FROM ref.monitoring_status WHERE code = 'hold_tag')
WHERE e.location_desc = 'POC_DEMO_CH_Oeste_305';

UPDATE gis.equipment e
SET parent_equipment_id = (
  SELECT p.id FROM gis.equipment p WHERE p.location_desc = 'MV_REAL_CH_240'
)
WHERE e.location_desc = 'POC_DEMO_CH_NA_Socorro_01';

-- ---------------------------------------------------------------------------
-- 4) TR-D* / TR-* órfãos → pai = chave/fusível/religador MV_REAL mais próximo
-- ---------------------------------------------------------------------------
WITH anchors AS (
  SELECT e.id, e.geom
  FROM gis.equipment e
  JOIN ref.equipment_type et ON et.id = e.type_id
  WHERE e.location_desc LIKE 'MV_REAL_%'
    AND et.code IN ('fuse', 'switch_nc', 'recloser', 'transformer')
),
assigned AS (
  SELECT
    tr.id AS tr_id,
    (
      SELECT a.id
      FROM anchors a
      ORDER BY a.geom <-> tr.geom
      LIMIT 1
    ) AS parent_id
  FROM gis.equipment tr
  WHERE tr.location_desc ~ '^TR-'
    AND tr.location_desc NOT LIKE 'MV_REAL_%'
)
UPDATE gis.equipment e
SET parent_equipment_id = a.parent_id
FROM assigned a
WHERE e.id = a.tr_id
  AND a.parent_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 5) Spans entre pares backbone (pai → filho) encaixados em vias
-- ---------------------------------------------------------------------------
CREATE TEMP TABLE tmp_mv_span_pairs (
  code VARCHAR(96) PRIMARY KEY,
  from_code VARCHAR(96) NOT NULL,
  to_code VARCHAR(96) NOT NULL,
  description TEXT
) ON COMMIT DROP;

INSERT INTO tmp_mv_span_pairs (code, from_code, to_code, description)
SELECT
  'NET_MV_' || b.code,
  b.parent_code,
  b.code,
  'Trecho MT ' || COALESCE(b.parent_code, '?') || ' → ' || b.code
FROM tmp_mv_backbone b
WHERE b.parent_code IS NOT NULL
  AND b.eq_type_code NOT IN ('tie_switch_no');  -- NA tratadas à parte

-- NA Leste↔Oeste e Leste↔Centro
INSERT INTO tmp_mv_span_pairs (code, from_code, to_code, description) VALUES
  ('NET_MV_TIE_LO', 'MV_REAL_CH_240', 'MV_REAL_CH_320', 'Socorro NA Leste↔Oeste (aberta)'),
  ('NET_MV_TIE_LC', 'MV_REAL_TR_L245', 'MV_REAL_CH_410', 'Socorro NA Leste↔Centro (aberta)');

INSERT INTO gis.network_span (
  code, description, utility_domain,
  equipment_from_id, equipment_to_id,
  span_geom, metadata
)
SELECT
  p.code,
  p.description,
  'electric',
  ef.id,
  eto.id,
  COALESCE(
    landbase.route_line_snapped_to_vias(ef.geom, eto.geom, 40),
    ST_MakeLine(ef.geom, eto.geom)
  ),
  jsonb_build_object(
    'source', '35_realistic_mv_network_mass',
    'from_code', p.from_code,
    'to_code', p.to_code,
    'feeder', COALESCE(bf.feeder_code, bt.feeder_code)
  )
FROM tmp_mv_span_pairs p
JOIN gis.equipment ef ON ef.location_desc = p.from_code
JOIN gis.equipment eto ON eto.location_desc = p.to_code
LEFT JOIN tmp_mv_backbone bf ON bf.code = p.from_code
LEFT JOIN tmp_mv_backbone bt ON bt.code = p.to_code
WHERE NOT EXISTS (
  SELECT 1 FROM gis.network_span ns WHERE ns.code = p.code
)
  AND ef.geom IS NOT NULL
  AND eto.geom IS NOT NULL;

UPDATE gis.network_span ns
SET
  description = p.description,
  equipment_from_id = ef.id,
  equipment_to_id = eto.id,
  span_geom = COALESCE(
    landbase.route_line_snapped_to_vias(ef.geom, eto.geom, 40),
    ST_MakeLine(ef.geom, eto.geom)
  ),
  metadata = jsonb_build_object(
    'source', '35_realistic_mv_network_mass',
    'from_code', p.from_code,
    'to_code', p.to_code
  ),
  updated_at = CURRENT_TIMESTAMP,
  topo_geom = NULL
FROM tmp_mv_span_pairs p
JOIN gis.equipment ef ON ef.location_desc = p.from_code
JOIN gis.equipment eto ON eto.location_desc = p.to_code
WHERE ns.code = p.code;

-- Rematerializa TopoGeometry dos novos spans (tolerante: falhas não abortam a massa)
DO $$
DECLARE
  lyr_id INT;
  prec DOUBLE PRECISION;
  r RECORD;
BEGIN
  SELECT l.layer_id, t.precision INTO lyr_id, prec
  FROM topology.layer l
  INNER JOIN topology.topology t ON t.id = l.topology_id
  WHERE t.name = 'tabgis_utilities_topo'
    AND l.schema_name = 'gis'
    AND l.table_name = 'network_span'
    AND l.feature_column = 'topo_geom';

  IF lyr_id IS NULL THEN
    RAISE NOTICE 'topology layer gis.network_span.topo_geom not found — skip topo';
    RETURN;
  END IF;

  FOR r IN
    SELECT id, code, span_geom
    FROM gis.network_span
    WHERE code LIKE 'NET_MV_%'
      AND span_geom IS NOT NULL
      AND NOT ST_IsEmpty(span_geom)
  LOOP
    BEGIN
      UPDATE gis.network_span
      SET topo_geom = topology.toTopoGeom(
        ST_SnapToGrid(ST_SimplifyPreserveTopology(r.span_geom, 0.00001), 0.00001),
        'tabgis_utilities_topo',
        lyr_id,
        GREATEST(prec, 0.00005)
      )
      WHERE id = r.id;
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE 'topo skip %: %', r.code, SQLERRM;
      UPDATE gis.network_span
      SET metadata = COALESCE(metadata, '{}'::jsonb) || jsonb_build_object('topo_error', SQLERRM)
      WHERE id = r.id;
    END;
  END LOOP;
END $$;

-- ---------------------------------------------------------------------------
-- 6) Consumidores nos novos trafos MV_REAL (3–8 por trafo)
-- ---------------------------------------------------------------------------
INSERT INTO gis.consumer (
  account_number, status_id, type_id, equipment_id,
  last_name, city, state, geom, location_desc, utility_domain
)
SELECT
  'POC-MV-' || t.location_desc || '-' || g.n::text,
  1,
  CASE WHEN g.n = 1 THEN 2 ELSE 1 END,
  t.id,
  CASE
    WHEN t.location_desc LIKE '%L241%' AND g.n = 1 THEN 'Hospital Santa Casa (crítico)'
    WHEN t.location_desc LIKE '%C411%' AND g.n = 1 THEN 'Centro Comercial Paulista'
    ELSE 'UC ' || t.location_desc || '-' || g.n::text
  END,
  'São Paulo',
  'SP',
  ST_Translate(t.geom, (g.n - 3) * 0.00018, ((g.n % 3) - 1) * 0.00014),
  'POC_MV_CONSUMER_' || t.location_desc || '_' || g.n::text,
  'electric'
FROM gis.equipment t
JOIN ref.equipment_type et ON et.id = t.type_id AND et.code = 'transformer'
CROSS JOIN generate_series(1, 5) AS g(n)
WHERE t.location_desc LIKE 'MV_REAL_TR_%'
  AND NOT EXISTS (
    SELECT 1 FROM gis.consumer c
    WHERE c.account_number = 'POC-MV-' || t.location_desc || '-' || g.n::text
  );

-- ---------------------------------------------------------------------------
-- 7) Vista esquemática didática (nós-chave, sem cada trecho)
-- ---------------------------------------------------------------------------
INSERT INTO schematic.network_view (code, name, view_kind, description, metadata)
VALUES (
  'mv_real_se_centro',
  'SE Centro — AL-Leste / Oeste / Centro (realista)',
  'unifilar',
  'Unifilar didático com sentido de fluxo e fases A–D. Só equipamentos-chave (SE, DJ, RL, CH, FU, TR, NA).',
  jsonb_build_object(
    'voltage_kv', 13.8,
    'feeder_codes', ARRAY['AL-Leste-01', 'AL-Oeste-02', 'AL-Centro-03'],
    'utility_domain', 'electric',
    'layout', 'clear_flow',
    'source', '35_realistic_mv_network_mass'
  )
)
ON CONFLICT (code) DO UPDATE
SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  metadata = EXCLUDED.metadata,
  view_kind = EXCLUDED.view_kind;

DO $$
DECLARE
  vid BIGINT;
  seq INT := 0;
  prev_id BIGINT;
  cur_id BIGINT;
  codes TEXT[] := ARRAY[
    'MV_REAL_SE_CENTRO',
    'MV_REAL_AL_LESTE_01',
    'MV_REAL_DJ_AL01',
    'MV_REAL_RL_201',
    'MV_REAL_CH_210',
    'MV_REAL_FU_211',
    'MV_REAL_TR_L211',
    'MV_REAL_RL_230',
    'MV_REAL_CH_240',
    'MV_REAL_TR_L241',
    'MV_REAL_CH_NA_L_O',
    'MV_REAL_AL_OESTE_02',
    'MV_REAL_RL_301',
    'MV_REAL_CH_305',
    'MV_REAL_TR_O310',
    'MV_REAL_AL_CENTRO_03',
    'MV_REAL_RL_401',
    'MV_REAL_TR_C411'
  ];
  node_code TEXT;
  eq_id BIGINT;
  sym TEXT;
  br TEXT;
  pwr NUMERIC;
BEGIN
  SELECT nv.id INTO vid FROM schematic.network_view nv WHERE nv.code = 'mv_real_se_centro';
  IF vid IS NULL THEN
    RAISE NOTICE 'mv_real_se_centro view missing';
    RETURN;
  END IF;

  DELETE FROM schematic.view_edge WHERE view_id = vid;
  DELETE FROM schematic.view_node WHERE view_id = vid;

  prev_id := NULL;
  FOREACH node_code IN ARRAY codes LOOP
    SELECT e.id INTO eq_id FROM gis.equipment e WHERE e.location_desc = node_code;
    IF eq_id IS NULL THEN
      CONTINUE;
    END IF;
    seq := seq + 1;
    SELECT et.code INTO sym
    FROM gis.equipment e
    JOIN ref.equipment_type et ON et.id = e.type_id
    WHERE e.id = eq_id;
    IF sym = 'transformer' THEN sym := 'trafo'; END IF;
    IF sym = 'tie_switch_no' THEN sym := 'tie_switch_no'; END IF;

    br := CASE
      WHEN node_code LIKE '%OESTE%' OR node_code LIKE '%_O%' OR node_code = 'MV_REAL_CH_305' OR node_code = 'MV_REAL_TR_O310'
        THEN 'west'
      WHEN node_code LIKE '%CENTRO%' OR node_code LIKE '%_C%' OR node_code = 'MV_REAL_TR_C411'
        THEN 'east'
      WHEN node_code LIKE '%NA%'
        THEN 'tie_east_west'
      ELSE 'east'
    END;

    INSERT INTO schematic.view_node (
      view_id, seq_no, label, symbol_code, equipment_id, focus_lat, focus_lng, props
    )
    SELECT
      vid,
      seq,
      COALESCE(b.label, e.location_desc),
      sym,
      e.id,
      ST_Y(e.geom),
      ST_X(e.geom),
      jsonb_build_object(
        'branch', br,
        'feeder_code', b.feeder_code,
        'kva', b.kva,
        'role', CASE
          WHEN sym = 'substation' THEN 'source'
          WHEN sym LIKE 'tie%' THEN 'tie'
          WHEN sym IN ('breaker','recloser','switch_nc','fuse') THEN 'switch'
          WHEN sym IN ('trafo','transformer') THEN 'load'
          WHEN sym = 'feeder' THEN 'feeder'
          ELSE 'other'
        END
      )
    FROM gis.equipment e
    LEFT JOIN tmp_mv_backbone b ON b.code = e.location_desc
    WHERE e.id = eq_id
    RETURNING id INTO cur_id;

    IF prev_id IS NOT NULL AND cur_id IS NOT NULL THEN
      pwr := 800 - (seq * 35);
      INSERT INTO schematic.view_edge (
        view_id, from_node_id, to_node_id, edge_kind, label,
        active_power_kw, reactive_power_kvar, props
      ) VALUES (
        vid, prev_id, cur_id,
        CASE WHEN node_code LIKE '%NA%' THEN 'tie_open' ELSE 'trunk' END,
        CASE WHEN node_code LIKE '%NA%' THEN 'NA socorro' ELSE 'Fluxo MT' END,
        GREATEST(pwr, 40),
        GREATEST(pwr * 0.25, 10),
        jsonb_build_object('flow', 'downstream')
      );
    END IF;
    prev_id := cur_id;
  END LOOP;
END $$;

-- ---------------------------------------------------------------------------
-- 8) Expansão leve Água / Gás / Telecom (mais válvulas e CTOs ao longo dos spans)
-- ---------------------------------------------------------------------------
CREATE TEMP TABLE tmp_mu_extra (
  code VARCHAR(96) PRIMARY KEY,
  eq_type_code VARCHAR(64) NOT NULL,
  domain VARCHAR(16) NOT NULL,
  span_code VARCHAR(96) NOT NULL,
  frac DOUBLE PRECISION NOT NULL,
  parent_code VARCHAR(96)
) ON COMMIT DROP;

INSERT INTO tmp_mu_extra (code, eq_type_code, domain, span_code, frac, parent_code) VALUES
  ('MV_REAL_WA_V10', 'water_valve_nc', 'water', 'NET_VIA_DEMO_WA_01', 0.35, NULL),
  ('MV_REAL_WA_V20', 'water_valve_nc', 'water', 'NET_VIA_DEMO_WA_02', 0.40, 'MV_REAL_WA_V10'),
  ('MV_REAL_WA_PRV2', 'water_prv', 'water', 'NET_VIA_DEMO_WA_03', 0.55, 'MV_REAL_WA_V20'),
  ('MV_REAL_GA_V10', 'gas_block_valve_nc', 'gas', 'NET_VIA_DEMO_GA_01', 0.30, NULL),
  ('MV_REAL_GA_ERP2', 'gas_erp_station', 'gas', 'NET_VIA_DEMO_GA_02', 0.60, 'MV_REAL_GA_V10'),
  ('MV_REAL_TC_SPL2', 'telecom_splice_closure', 'telecom', 'NET_VIA_DEMO_TC_01', 0.40, NULL),
  ('MV_REAL_TC_CTO2', 'telecom_cto', 'telecom', 'NET_VIA_DEMO_TC_01', 0.70, 'MV_REAL_TC_SPL2'),
  ('MV_REAL_TC_CTO3', 'telecom_cto', 'telecom', 'NET_VIA_DEMO_TC_02', 0.55, 'MV_REAL_TC_SPL2');

INSERT INTO gis.equipment (
  type_id, network_type_id, network_level_id,
  status_0, status_1, status_2, status_3,
  normal_status_0, normal_status_1, normal_status_2, normal_status_3,
  monitoring_status_id, location_desc, geom, utility_domain
)
SELECT
  et.id, 2, 2,
  1,1,1,1, 1,1,1,1,
  1,
  x.code,
  ST_LineInterpolatePoint(ns.span_geom, x.frac),
  x.domain
FROM tmp_mu_extra x
JOIN ref.equipment_type et ON et.code = x.eq_type_code
JOIN gis.network_span ns ON ns.code = x.span_code
WHERE ns.span_geom IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM gis.equipment e WHERE e.location_desc = x.code);

UPDATE gis.equipment child
SET parent_equipment_id = parent.id
FROM tmp_mu_extra x
JOIN gis.equipment parent ON parent.location_desc = x.parent_code
WHERE child.location_desc = x.code
  AND x.parent_code IS NOT NULL;

-- Spans multi-utility entre extras
INSERT INTO gis.network_span (
  code, description, utility_domain,
  equipment_from_id, equipment_to_id, span_geom, metadata
)
SELECT
  'NET_MU_' || x.code,
  'Trecho ' || x.domain || ' ' || x.parent_code || ' → ' || x.code,
  x.domain,
  ef.id,
  eto.id,
  COALESCE(
    landbase.route_line_snapped_to_vias(ef.geom, eto.geom, 45),
    ST_MakeLine(ef.geom, eto.geom)
  ),
  jsonb_build_object('source', '35_realistic_mv_network_mass', 'domain', x.domain)
FROM tmp_mu_extra x
JOIN gis.equipment ef ON ef.location_desc = x.parent_code
JOIN gis.equipment eto ON eto.location_desc = x.code
WHERE x.parent_code IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM gis.network_span s WHERE s.code = 'NET_MU_' || x.code);

DO $$
DECLARE
  lyr_id INT;
  prec DOUBLE PRECISION;
  r RECORD;
BEGIN
  SELECT l.layer_id, t.precision INTO lyr_id, prec
  FROM topology.layer l
  INNER JOIN topology.topology t ON t.id = l.topology_id
  WHERE t.name = 'tabgis_utilities_topo'
    AND l.schema_name = 'gis'
    AND l.table_name = 'network_span'
    AND l.feature_column = 'topo_geom';
  IF lyr_id IS NULL THEN RETURN; END IF;
  FOR r IN
    SELECT id, code, span_geom FROM gis.network_span
    WHERE code LIKE 'NET_MU_%' AND span_geom IS NOT NULL AND topo_geom IS NULL
  LOOP
    BEGIN
      UPDATE gis.network_span
      SET topo_geom = topology.toTopoGeom(
        ST_SnapToGrid(ST_SimplifyPreserveTopology(r.span_geom, 0.00001), 0.00001),
        'tabgis_utilities_topo', lyr_id, GREATEST(prec, 0.00005)
      )
      WHERE id = r.id;
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE 'topo skip %: %', r.code, SQLERRM;
    END;
  END LOOP;
END $$;

ANALYZE gis.equipment;
ANALYZE gis.network_span;
ANALYZE gis.consumer;
ANALYZE schematic.view_node;
ANALYZE schematic.view_edge;

COMMIT;
