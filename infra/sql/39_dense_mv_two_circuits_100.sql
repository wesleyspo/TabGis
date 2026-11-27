-- TabGis — Massa densa MT: 2 circuitos ~100 equipamentos cada + NA + spans em vias
-- Prefixo: MV_D_SE / MV_D1_* (Norte) / MV_D2_* (Sul) / MV_DNA_* (ties)
-- Idempotente. Não reinicia serviços. Não DROP CASCADE destrutivo.
-- Pré-requisitos: 25 (snap vias), 29 (tipos), 32/35 (corredores demo).
--
-- Entrega:
--   1) SE partilhada + 2 alimentadores densos (~100 eq cada) com derivações
--   2) 4 chaves NA de socorro entre circuitos
--   3) Spans gis.network_span encaixados em vias (route_line_snapped_to_vias)
--   4) Vistas schematic mv_dense_circuito_norte / _sul (todos os nós do circuito)
--   5) Religa operations.work_order ao longo dos trafos dos dois circuitos

BEGIN;

-- ---------------------------------------------------------------------------
-- 0) Troncos geométricos sobre vias (reutiliza NET_VIA_DEMO_EL_*)
-- ---------------------------------------------------------------------------
CREATE TEMP TABLE tmp_d_trunk (
  circuit SMALLINT PRIMARY KEY,
  feeder_code TEXT NOT NULL,
  geom geometry(LineString, 4326)
) ON COMMIT DROP;

INSERT INTO tmp_d_trunk (circuit, feeder_code, geom)
SELECT 1, 'AL-Norte-Dense', ST_LineMerge(ST_Collect(span_geom))
FROM (
  SELECT span_geom FROM gis.network_span
  WHERE code IN ('NET_VIA_DEMO_EL_01','NET_VIA_DEMO_EL_02','NET_VIA_DEMO_EL_03','NET_VIA_DEMO_EL_04')
    AND span_geom IS NOT NULL
  ORDER BY code
) s;

INSERT INTO tmp_d_trunk (circuit, feeder_code, geom)
SELECT 2, 'AL-Sul-Dense', ST_LineMerge(ST_Collect(span_geom))
FROM (
  SELECT span_geom FROM gis.network_span
  WHERE code IN ('NET_VIA_DEMO_EL_05','NET_VIA_DEMO_EL_06','NET_VIA_DEMO_EL_01')
    AND span_geom IS NOT NULL
  ORDER BY code
) s;

-- Fallback / normalizar MULTILINESTRING → maior LINESTRING
UPDATE tmp_d_trunk t
SET geom = ST_SetSRID(ST_MakeLine(
  ST_MakePoint(-46.63330, -23.55050),
  ST_MakePoint(-46.64800, -23.56800)
), 4326)
WHERE t.circuit = 1 AND (t.geom IS NULL OR ST_IsEmpty(t.geom));

UPDATE tmp_d_trunk t
SET geom = ST_SetSRID(ST_MakeLine(
  ST_MakePoint(-46.64200, -23.54350),
  ST_MakePoint(-46.63330, -23.55050)
), 4326)
WHERE t.circuit = 2 AND (t.geom IS NULL OR ST_IsEmpty(t.geom));

UPDATE tmp_d_trunk t
SET geom = (
  SELECT (d).geom FROM (SELECT ST_Dump(t.geom) AS d) x
  ORDER BY ST_Length((d).geom) DESC LIMIT 1
)
WHERE GeometryType(t.geom) = 'MULTILINESTRING';

-- ---------------------------------------------------------------------------
-- 1) Catálogo gerado: ~100 eq / circuito
--    Tronco: feeder + DJ + 14 nós (RL/CH alternados)
--    Por nó de tronco (a partir do 3º): 2 ramais (CH→FU→TR)
-- ---------------------------------------------------------------------------
CREATE TEMP TABLE tmp_d_eq (
  code            VARCHAR(96) PRIMARY KEY,
  eq_type_code    VARCHAR(64) NOT NULL,
  label           TEXT NOT NULL,
  parent_code     VARCHAR(96),
  feeder_code     TEXT,
  circuit         SMALLINT NOT NULL,
  frac            DOUBLE PRECISION NOT NULL DEFAULT 0,
  branch_idx      SMALLINT NOT NULL DEFAULT 0,  -- 0=tronco; 1..n=ramal
  lng             DOUBLE PRECISION,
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
  seq_global      INT
) ON COMMIT DROP;

DO $$
DECLARE
  c INT;
  feeder TEXT;
  prefix TEXT;
  se_code TEXT := 'MV_D_SE_CENTRO';
  feeder_code_eq TEXT;
  dj_code TEXT;
  trunk_codes TEXT[];
  i INT;
  j INT;
  tcode TEXT;
  pcode TEXT;
  ch_code TEXT;
  fu_code TEXT;
  tr_code TEXT;
  frac DOUBLE PRECISION;
  n_trunk CONSTANT INT := 14;
  seq INT := 0;
  kva_cycle INT[] := ARRAY[75, 112, 150, 225, 300, 500];
BEGIN
  -- SE partilhada
  seq := seq + 1;
  INSERT INTO tmp_d_eq (
    code, eq_type_code, label, parent_code, feeder_code, circuit, frac, branch_idx, seq_global
  ) VALUES (
    se_code, 'substation', 'SE Centro Densa (13,8 kV)', NULL, NULL, 0, 0.0, 0, seq
  );

  FOR c IN 1..2 LOOP
    SELECT t.feeder_code INTO feeder FROM tmp_d_trunk t WHERE t.circuit = c;
    prefix := CASE WHEN c = 1 THEN 'MV_D1_' ELSE 'MV_D2_' END;
    feeder_code_eq := prefix || 'AL';
    dj_code := prefix || 'DJ';

    seq := seq + 1;
    INSERT INTO tmp_d_eq (
      code, eq_type_code, label, parent_code, feeder_code, circuit, frac, branch_idx, seq_global
    ) VALUES (
      feeder_code_eq, 'feeder',
      CASE WHEN c = 1 THEN 'AL-Norte-Dense' ELSE 'AL-Sul-Dense' END,
      se_code, feeder, c, 0.02, 0, seq
    );

    seq := seq + 1;
    INSERT INTO tmp_d_eq (
      code, eq_type_code, label, parent_code, feeder_code, circuit, frac, branch_idx, seq_global
    ) VALUES (
      dj_code, 'breaker',
      CASE WHEN c = 1 THEN 'DJ-Norte (saída SE)' ELSE 'DJ-Sul (saída SE)' END,
      feeder_code_eq, feeder, c, 0.04, 0, seq
    );

    trunk_codes := ARRAY[]::TEXT[];
    pcode := dj_code;

    FOR i IN 1..n_trunk LOOP
      frac := 0.06 + (i - 1) * (0.88 / n_trunk);
      IF i % 3 = 1 THEN
        tcode := prefix || 'RL_' || lpad(i::text, 2, '0');
        seq := seq + 1;
        INSERT INTO tmp_d_eq (
          code, eq_type_code, label, parent_code, feeder_code, circuit, frac, branch_idx, seq_global
        ) VALUES (
          tcode, 'recloser',
          'RL-' || (c * 100 + i)::text || ' (NF)',
          pcode, feeder, c, frac, 0, seq
        );
      ELSE
        tcode := prefix || 'CHT_' || lpad(i::text, 2, '0');
        seq := seq + 1;
        INSERT INTO tmp_d_eq (
          code, eq_type_code, label, parent_code, feeder_code, circuit, frac, branch_idx, seq_global,
          status_0, status_1, status_2, status_3,
          normal_0, normal_1, normal_2, normal_3,
          monitoring_code
        ) VALUES (
          tcode, 'switch_nc',
          'CH-T' || (c * 100 + i)::text ||
            CASE WHEN c = 2 AND i = 8 THEN ' (ABERTA + LOTO)' ELSE ' (NF)' END,
          pcode, feeder, c, frac, 0, seq,
          CASE WHEN c = 2 AND i = 8 THEN 2 ELSE 1 END,
          CASE WHEN c = 2 AND i = 8 THEN 2 ELSE 1 END,
          CASE WHEN c = 2 AND i = 8 THEN 2 ELSE 1 END,
          CASE WHEN c = 2 AND i = 8 THEN 2 ELSE 1 END,
          1, 1, 1, 1,
          CASE WHEN c = 2 AND i = 8 THEN 'hold_tag' ELSE 'telemetered' END
        );
      END IF;
      trunk_codes := trunk_codes || tcode;
      pcode := tcode;

      -- 2 ramais por nó de tronco (inclui o 1º → ~100 eq/circuito)
      IF i >= 1 THEN
        FOR j IN 1..2 LOOP
          ch_code := prefix || 'CH_' || lpad(i::text, 2, '0') || '_' || j::text;
          fu_code := prefix || 'FU_' || lpad(i::text, 2, '0') || '_' || j::text;
          tr_code := prefix || 'TR_' || lpad(i::text, 2, '0') || '_' || j::text;

          seq := seq + 1;
          INSERT INTO tmp_d_eq (
            code, eq_type_code, label, parent_code, feeder_code, circuit, frac, branch_idx, seq_global
          ) VALUES (
            ch_code, 'switch_nc',
            'CH-' || (c * 1000 + i * 10 + j)::text || ' (NF)',
            tcode, feeder, c, frac + 0.008 * j, j, seq
          );

          seq := seq + 1;
          INSERT INTO tmp_d_eq (
            code, eq_type_code, label, parent_code, feeder_code, circuit, frac, branch_idx, seq_global
          ) VALUES (
            fu_code, 'fuse',
            'FU-' || (c * 1000 + i * 10 + j)::text,
            ch_code, feeder, c, frac + 0.010 * j, j, seq
          );

          seq := seq + 1;
          INSERT INTO tmp_d_eq (
            code, eq_type_code, label, parent_code, feeder_code, circuit, frac, branch_idx, seq_global, kva
          ) VALUES (
            tr_code, 'transformer',
            'TR-' || (c * 1000 + i * 10 + j)::text || ' ' ||
              kva_cycle[1 + ((i + j) % array_length(kva_cycle, 1))]::text || ' kVA',
            fu_code, feeder, c, frac + 0.012 * j, j, seq,
            kva_cycle[1 + ((i + j) % array_length(kva_cycle, 1))]
          );
        END LOOP;
      END IF;
    END LOOP;
  END LOOP;

  -- 4 chaves NA entre circuitos (RL em i%3=1 → 1,4,7,10,13; resto CHT)
  INSERT INTO tmp_d_eq (
    code, eq_type_code, label, parent_code, feeder_code, circuit, frac, branch_idx, seq_global,
    status_0, status_1, status_2, status_3, normal_0, normal_1, normal_2, normal_3, is_tie
  ) VALUES
    ('MV_DNA_01', 'tie_switch_no', 'CH-NA Norte↔Sul #1', 'MV_D1_RL_04', 'AL-Norte-Dense', 1, 0.30, 0, seq + 1,
      2,2,2,2, 2,2,2,2, true),
    ('MV_DNA_02', 'tie_switch_no', 'CH-NA Norte↔Sul #2', 'MV_D1_CHT_08', 'AL-Norte-Dense', 1, 0.50, 0, seq + 2,
      2,2,2,2, 2,2,2,2, true),
    ('MV_DNA_03', 'tie_switch_no', 'CH-NA Norte↔Sul #3', 'MV_D1_RL_10', 'AL-Norte-Dense', 1, 0.70, 0, seq + 3,
      2,2,2,2, 2,2,2,2, true),
    ('MV_DNA_04', 'tie_switch_no', 'CH-NA Norte↔Sul #4', 'MV_D1_CHT_14', 'AL-Norte-Dense', 1, 0.92, 0, seq + 4,
      2,2,2,2, 2,2,2,2, true);
END $$;

-- Coordenadas no tronco + offset lateral; snap à via (sem subquery aninhada)
UPDATE tmp_d_eq e
SET
  lng = ST_X(COALESCE(
    landbase.snap_point_to_nearest_via(
      ST_SetSRID(ST_MakePoint(
        ST_X(ST_LineInterpolatePoint(t.geom, LEAST(GREATEST(e.frac, 0), 0.999)))
          + CASE
              WHEN e.circuit = 2 AND e.branch_idx = 0 THEN -0.0012
              WHEN e.branch_idx = 1 THEN 0.00055
              WHEN e.branch_idx = 2 THEN -0.00055
              ELSE 0
            END,
        ST_Y(ST_LineInterpolatePoint(t.geom, LEAST(GREATEST(e.frac, 0), 0.999)))
          + CASE
              WHEN e.circuit = 2 AND e.branch_idx = 0 THEN 0.0009
              WHEN e.branch_idx = 1 THEN 0.00035
              WHEN e.branch_idx = 2 THEN -0.00035
              ELSE 0
            END
      ), 4326)
    ),
    ST_SetSRID(ST_MakePoint(
      ST_X(ST_LineInterpolatePoint(t.geom, LEAST(GREATEST(e.frac, 0), 0.999))),
      ST_Y(ST_LineInterpolatePoint(t.geom, LEAST(GREATEST(e.frac, 0), 0.999)))
    ), 4326)
  )),
  lat = ST_Y(COALESCE(
    landbase.snap_point_to_nearest_via(
      ST_SetSRID(ST_MakePoint(
        ST_X(ST_LineInterpolatePoint(t.geom, LEAST(GREATEST(e.frac, 0), 0.999)))
          + CASE
              WHEN e.circuit = 2 AND e.branch_idx = 0 THEN -0.0012
              WHEN e.branch_idx = 1 THEN 0.00055
              WHEN e.branch_idx = 2 THEN -0.00055
              ELSE 0
            END,
        ST_Y(ST_LineInterpolatePoint(t.geom, LEAST(GREATEST(e.frac, 0), 0.999)))
          + CASE
              WHEN e.circuit = 2 AND e.branch_idx = 0 THEN 0.0009
              WHEN e.branch_idx = 1 THEN 0.00035
              WHEN e.branch_idx = 2 THEN -0.00035
              ELSE 0
            END
      ), 4326)
    ),
    ST_SetSRID(ST_MakePoint(
      ST_X(ST_LineInterpolatePoint(t.geom, LEAST(GREATEST(e.frac, 0), 0.999))),
      ST_Y(ST_LineInterpolatePoint(t.geom, LEAST(GREATEST(e.frac, 0), 0.999)))
    ), 4326)
  ))
FROM tmp_d_trunk t
WHERE t.circuit = CASE WHEN e.circuit = 0 THEN 1 ELSE e.circuit END
  AND e.lng IS NULL;

UPDATE tmp_d_eq
SET lng = -46.633308, lat = -23.550510
WHERE code = 'MV_D_SE_CENTRO';

-- Ties: ponto médio entre âncoras dos dois circuitos
UPDATE tmp_d_eq na
SET
  lng = (a.lng + b.lng) / 2.0,
  lat = (a.lat + b.lat) / 2.0
FROM (VALUES
  ('MV_DNA_01', 'MV_D1_RL_04', 'MV_D2_RL_04'),
  ('MV_DNA_02', 'MV_D1_CHT_08', 'MV_D2_CHT_08'),
  ('MV_DNA_03', 'MV_D1_RL_10', 'MV_D2_RL_10'),
  ('MV_DNA_04', 'MV_D1_CHT_14', 'MV_D2_RL_13')
) AS m(na_code, a_code, b_code)
JOIN tmp_d_eq a ON a.code = m.a_code
JOIN tmp_d_eq b ON b.code = m.b_code
WHERE na.code = m.na_code;

-- ---------------------------------------------------------------------------
-- 2) Upsert equipamentos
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
    WHEN b.eq_type_code IN ('substation', 'feeder', 'breaker') THEN 1
    ELSE 2
  END,
  b.status_0, b.status_1, b.status_2, b.status_3,
  b.normal_0, b.normal_1, b.normal_2, b.normal_3,
  ms.id,
  NULL,
  b.code,
  ST_SetSRID(ST_MakePoint(b.lng, b.lat), 4326),
  'electric'
FROM tmp_d_eq b
JOIN ref.equipment_type et ON et.code = b.eq_type_code
JOIN ref.monitoring_status ms ON ms.code = b.monitoring_code
WHERE b.lng IS NOT NULL AND b.lat IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM gis.equipment e WHERE e.location_desc = b.code);

UPDATE gis.equipment e
SET
  type_id = et.id,
  status_0 = b.status_0, status_1 = b.status_1, status_2 = b.status_2, status_3 = b.status_3,
  normal_status_0 = b.normal_0, normal_status_1 = b.normal_1,
  normal_status_2 = b.normal_2, normal_status_3 = b.normal_3,
  monitoring_status_id = ms.id,
  geom = ST_SetSRID(ST_MakePoint(b.lng, b.lat), 4326),
  utility_domain = 'electric'
FROM tmp_d_eq b
JOIN ref.equipment_type et ON et.code = b.eq_type_code
JOIN ref.monitoring_status ms ON ms.code = b.monitoring_code
WHERE e.location_desc = b.code
  AND b.lng IS NOT NULL AND b.lat IS NOT NULL;

UPDATE gis.equipment child
SET parent_equipment_id = parent.id
FROM tmp_d_eq b
JOIN gis.equipment parent ON parent.location_desc = b.parent_code
WHERE child.location_desc = b.code
  AND b.parent_code IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 3) Spans pai→filho + ties NA (geometria em vias)
-- ---------------------------------------------------------------------------
CREATE TEMP TABLE tmp_d_span (
  code VARCHAR(96) PRIMARY KEY,
  from_code VARCHAR(96) NOT NULL,
  to_code VARCHAR(96) NOT NULL,
  description TEXT,
  is_tie BOOLEAN NOT NULL DEFAULT FALSE
) ON COMMIT DROP;

INSERT INTO tmp_d_span (code, from_code, to_code, description, is_tie)
SELECT
  'NET_MD_' || b.code,
  b.parent_code,
  b.code,
  'Trecho denso ' || b.parent_code || ' → ' || b.code,
  false
FROM tmp_d_eq b
WHERE b.parent_code IS NOT NULL
  AND b.eq_type_code <> 'tie_switch_no';

-- Ties: NA no meio; spans âncora_D1 → NA e NA → âncora_D2
INSERT INTO tmp_d_span (code, from_code, to_code, description, is_tie) VALUES
  ('NET_MD_TIE_01A', 'MV_D1_RL_04', 'MV_DNA_01', 'Socorro NA #1 (lado Norte)', true),
  ('NET_MD_TIE_01B', 'MV_DNA_01', 'MV_D2_RL_04', 'Socorro NA #1 (lado Sul)', true),
  ('NET_MD_TIE_02A', 'MV_D1_CHT_08', 'MV_DNA_02', 'Socorro NA #2 (lado Norte)', true),
  ('NET_MD_TIE_02B', 'MV_DNA_02', 'MV_D2_CHT_08', 'Socorro NA #2 (lado Sul)', true),
  ('NET_MD_TIE_03A', 'MV_D1_RL_10', 'MV_DNA_03', 'Socorro NA #3 (lado Norte)', true),
  ('NET_MD_TIE_03B', 'MV_DNA_03', 'MV_D2_RL_10', 'Socorro NA #3 (lado Sul)', true),
  ('NET_MD_TIE_04A', 'MV_D1_CHT_14', 'MV_DNA_04', 'Socorro NA #4 (lado Norte)', true),
  ('NET_MD_TIE_04B', 'MV_DNA_04', 'MV_D2_RL_13', 'Socorro NA #4 (lado Sul)', true);

-- Trechos curtos (ramais): linha entre pontos já snappados às vias.
-- Tronco / NA / longos: route_line_snapped_to_vias.
INSERT INTO gis.network_span (
  code, description, utility_domain,
  equipment_from_id, equipment_to_id, span_geom, metadata
)
SELECT
  p.code,
  p.description,
  'electric',
  ef.id,
  eto.id,
  CASE
    WHEN NOT p.is_tie
      AND ST_DistanceSphere(ef.geom, eto.geom) < 140
      THEN ST_MakeLine(ef.geom, eto.geom)
    ELSE COALESCE(
      landbase.route_line_snapped_to_vias(ef.geom, eto.geom, 70),
      ST_MakeLine(ef.geom, eto.geom)
    )
  END,
  jsonb_build_object(
    'source', '39_dense_mv_two_circuits_100',
    'from_code', p.from_code,
    'to_code', p.to_code,
    'is_tie', p.is_tie,
    'snapped_to', 'landbase.vias_alvo_sp'
  )
FROM tmp_d_span p
JOIN gis.equipment ef ON ef.location_desc = p.from_code
JOIN gis.equipment eto ON eto.location_desc = p.to_code
WHERE NOT EXISTS (SELECT 1 FROM gis.network_span ns WHERE ns.code = p.code)
  AND ef.geom IS NOT NULL AND eto.geom IS NOT NULL;

UPDATE gis.network_span ns
SET
  description = p.description,
  equipment_from_id = ef.id,
  equipment_to_id = eto.id,
  span_geom = CASE
    WHEN NOT p.is_tie
      AND ST_DistanceSphere(ef.geom, eto.geom) < 140
      THEN ST_MakeLine(ef.geom, eto.geom)
    ELSE COALESCE(
      landbase.route_line_snapped_to_vias(ef.geom, eto.geom, 70),
      ST_MakeLine(ef.geom, eto.geom)
    )
  END,
  metadata = jsonb_build_object(
    'source', '39_dense_mv_two_circuits_100',
    'from_code', p.from_code,
    'to_code', p.to_code,
    'is_tie', p.is_tie,
    'snapped_to', 'landbase.vias_alvo_sp'
  ),
  updated_at = CURRENT_TIMESTAMP
FROM tmp_d_span p
JOIN gis.equipment ef ON ef.location_desc = p.from_code
JOIN gis.equipment eto ON eto.location_desc = p.to_code
WHERE ns.code = p.code;

-- ---------------------------------------------------------------------------
-- 4) Consumidores nos trafos densos (3 por trafo)
-- ---------------------------------------------------------------------------
INSERT INTO gis.consumer (
  account_number, status_id, type_id, equipment_id,
  last_name, city, state, geom, location_desc, utility_domain
)
SELECT
  'POC-MD-' || t.location_desc || '-' || g.n::text,
  1,
  CASE WHEN g.n = 1 THEN 2 ELSE 1 END,
  t.id,
  'UC ' || t.location_desc || '-' || g.n::text,
  'São Paulo',
  'SP',
  ST_Translate(t.geom, (g.n - 2) * 0.00012, ((g.n % 2) - 0.5) * 0.00010),
  'POC_MD_CONSUMER_' || t.location_desc || '_' || g.n::text,
  'electric'
FROM gis.equipment t
JOIN ref.equipment_type et ON et.id = t.type_id AND et.code = 'transformer'
CROSS JOIN generate_series(1, 3) AS g(n)
WHERE (t.location_desc LIKE 'MV_D1_TR_%' OR t.location_desc LIKE 'MV_D2_TR_%')
  AND NOT EXISTS (
    SELECT 1 FROM gis.consumer c
    WHERE c.account_number = 'POC-MD-' || t.location_desc || '-' || g.n::text
  );

-- ---------------------------------------------------------------------------
-- 5) Vistas esquemáticas (todos os nós de cada circuito + NA)
-- ---------------------------------------------------------------------------
INSERT INTO schematic.network_view (code, name, view_kind, description, metadata)
VALUES
(
  'mv_dense_circuito_norte',
  'AL-Norte-Dense (~100 eq) — SE Centro',
  'unifilar',
  'Circuito denso Norte para stress do unifilar SLD. Inclui derivações e junções NA.',
  jsonb_build_object(
    'voltage_kv', 13.8,
    'feeder_codes', ARRAY['AL-Norte-Dense'],
    'utility_domain', 'electric',
    'layout', 'dense_sld',
    'source', '39_dense_mv_two_circuits_100',
    'target_equipment', 100
  )
),
(
  'mv_dense_circuito_sul',
  'AL-Sul-Dense (~100 eq) — SE Centro',
  'unifilar',
  'Circuito denso Sul para stress do unifilar SLD. Inclui derivações e junções NA.',
  jsonb_build_object(
    'voltage_kv', 13.8,
    'feeder_codes', ARRAY['AL-Sul-Dense'],
    'utility_domain', 'electric',
    'layout', 'dense_sld',
    'source', '39_dense_mv_two_circuits_100',
    'target_equipment', 100
  )
)
ON CONFLICT (code) DO UPDATE
SET name = EXCLUDED.name,
    description = EXCLUDED.description,
    metadata = EXCLUDED.metadata,
    view_kind = EXCLUDED.view_kind;

DO $$
DECLARE
  vid BIGINT;
  circ INT;
  vcode TEXT;
  r RECORD;
  seq INT;
  sym TEXT;
  prev_by_parent JSONB;
BEGIN
  FOR circ IN 1..2 LOOP
    vcode := CASE WHEN circ = 1 THEN 'mv_dense_circuito_norte' ELSE 'mv_dense_circuito_sul' END;
    SELECT nv.id INTO vid FROM schematic.network_view nv WHERE nv.code = vcode;
    IF vid IS NULL THEN CONTINUE; END IF;

    DELETE FROM schematic.view_edge WHERE view_id = vid;
    DELETE FROM schematic.view_node WHERE view_id = vid;

    seq := 0;
    FOR r IN
      SELECT b.*, e.id AS eq_id, e.geom,
             ST_Y(e.geom) AS flat, ST_X(e.geom) AS flng
      FROM tmp_d_eq b
      JOIN gis.equipment e ON e.location_desc = b.code
      WHERE b.circuit IN (0, circ)
         OR (b.is_tie AND circ = 1)  -- NA só na vista Norte (ligação cruzada)
         OR (b.is_tie AND circ = 2 AND b.code IN ('MV_DNA_01','MV_DNA_02','MV_DNA_03','MV_DNA_04'))
      ORDER BY
        CASE WHEN b.code = 'MV_D_SE_CENTRO' THEN 0 ELSE 1 END,
        b.circuit NULLS FIRST,
        b.frac,
        b.branch_idx,
        b.seq_global
    LOOP
      -- Vista Sul: SE + circuito 2 + NA; Vista Norte: SE + circuito 1 + NA
      IF circ = 1 AND r.circuit = 2 AND NOT r.is_tie THEN CONTINUE; END IF;
      IF circ = 2 AND r.circuit = 1 AND NOT r.is_tie THEN CONTINUE; END IF;

      seq := seq + 1;
      sym := r.eq_type_code;
      IF sym = 'transformer' THEN sym := 'trafo'; END IF;

      INSERT INTO schematic.view_node (
        view_id, seq_no, label, symbol_code, equipment_id, focus_lat, focus_lng, props
      ) VALUES (
        vid,
        seq,
        r.label,
        sym,
        r.eq_id,
        r.flat,
        r.flng,
        jsonb_build_object(
          'feeder', r.feeder_code,
          'circuit', r.circuit,
          'branch_idx', r.branch_idx,
          'kva', r.kva,
          'normal_state', CASE WHEN r.is_tie THEN 'NO' ELSE 'NC' END,
          'equipment_code', r.code
        )
      );
    END LOOP;

    -- Arestas a partir da hierarquia (parent_code → code) quando ambos na vista
    -- Hierarquia cadastral sempre trunk (inclui pai→NA). Socorro cruzado = tie_open abaixo.
    INSERT INTO schematic.view_edge (
      view_id, from_node_id, to_node_id, edge_kind, label, props
    )
    SELECT
      vid,
      fn.id,
      tn.id,
      'trunk',
      b.parent_code || '→' || b.code,
      jsonb_build_object('from_code', b.parent_code, 'to_code', b.code)
    FROM tmp_d_eq b
    JOIN schematic.view_node tn ON tn.view_id = vid AND tn.equipment_id = (
      SELECT e.id FROM gis.equipment e WHERE e.location_desc = b.code
    )
    JOIN schematic.view_node fn ON fn.view_id = vid AND fn.equipment_id = (
      SELECT e.id FROM gis.equipment e WHERE e.location_desc = b.parent_code
    )
    WHERE b.parent_code IS NOT NULL;

    -- Fecha socorro NA ↔ âncora do circuito oposto (quando ambos na vista)
    INSERT INTO schematic.view_edge (
      view_id, from_node_id, to_node_id, edge_kind, label, props
    )
    SELECT
      vid,
      na_n.id,
      other_n.id,
      'tie_open',
      m.na_code || '→' || m.other_code,
      jsonb_build_object('tie', true)
    FROM (VALUES
      ('MV_DNA_01', 'MV_D2_RL_04'),
      ('MV_DNA_02', 'MV_D2_CHT_08'),
      ('MV_DNA_03', 'MV_D2_RL_10'),
      ('MV_DNA_04', 'MV_D2_RL_13'),
      ('MV_DNA_01', 'MV_D1_RL_04'),
      ('MV_DNA_02', 'MV_D1_CHT_08'),
      ('MV_DNA_03', 'MV_D1_RL_10'),
      ('MV_DNA_04', 'MV_D1_CHT_14')
    ) AS m(na_code, other_code)
    JOIN gis.equipment na_e ON na_e.location_desc = m.na_code
    JOIN gis.equipment other_e ON other_e.location_desc = m.other_code
    JOIN schematic.view_node na_n ON na_n.view_id = vid AND na_n.equipment_id = na_e.id
    JOIN schematic.view_node other_n ON other_n.view_id = vid AND other_n.equipment_id = other_e.id
    WHERE NOT EXISTS (
      SELECT 1 FROM schematic.view_edge ve
      WHERE ve.view_id = vid AND ve.from_node_id = na_n.id AND ve.to_node_id = other_n.id
    );
  END LOOP;
END $$;

-- ---------------------------------------------------------------------------
-- 6) Religa TODAS as ordens de exemplo ao longo dos circuitos densos
-- ---------------------------------------------------------------------------
CREATE TEMP TABLE tmp_d_trafo_slots AS
SELECT
  e.location_desc AS equipment_code,
  CASE
    WHEN e.location_desc LIKE 'MV_D1_%' THEN 'AL-Norte-Dense'
    ELSE 'AL-Sul-Dense'
  END AS feeder_code,
  ST_Y(e.geom) AS focus_lat,
  ST_X(e.geom) AS focus_lng,
  row_number() OVER (ORDER BY e.location_desc) AS rn
FROM gis.equipment e
JOIN ref.equipment_type et ON et.id = e.type_id AND et.code = 'transformer'
WHERE e.location_desc LIKE 'MV_D1_TR_%' OR e.location_desc LIKE 'MV_D2_TR_%';

CREATE TEMP TABLE tmp_d_wo_slots AS
SELECT
  wo.id,
  row_number() OVER (ORDER BY wo.id) AS rn,
  count(*) OVER () AS total
FROM operations.work_order wo
WHERE COALESCE(wo.category, '') <> 'event';

UPDATE operations.work_order wo
SET
  equipment_code = t.equipment_code,
  feeder_code = t.feeder_code,
  focus_lat = t.focus_lat,
  focus_lng = t.focus_lng,
  municipality_name = COALESCE(wo.municipality_name, 'São Paulo'),
  neighborhood_name = CASE
    WHEN t.feeder_code = 'AL-Norte-Dense' THEN COALESCE(wo.neighborhood_name, 'Sé / República')
    ELSE COALESCE(wo.neighborhood_name, 'Liberdade / Bela Vista')
  END,
  organization_label = COALESCE(wo.organization_label, 'TabGis Demo MT Densa'),
  updated_at = CURRENT_TIMESTAMP
FROM tmp_d_wo_slots w
JOIN tmp_d_trafo_slots t
  ON t.rn = ((w.rn - 1) % (SELECT count(*) FROM tmp_d_trafo_slots)) + 1
WHERE wo.id = w.id;

-- Garante equipamentos TR-* legados apontam para pais densos próximos (opcional higiene)
UPDATE gis.equipment tr
SET parent_equipment_id = (
  SELECT a.id
  FROM gis.equipment a
  JOIN ref.equipment_type et ON et.id = a.type_id
  WHERE (a.location_desc LIKE 'MV_D1_%' OR a.location_desc LIKE 'MV_D2_%')
    AND et.code IN ('fuse', 'switch_nc', 'recloser')
  ORDER BY a.geom <-> tr.geom
  LIMIT 1
)
WHERE tr.location_desc ~ '^TR-'
  AND tr.location_desc NOT LIKE 'MV_D%'
  AND tr.location_desc NOT LIKE 'MV_REAL_%';

COMMIT;

-- Resumo
SELECT 'equip_d1' AS k, count(*) FROM gis.equipment WHERE location_desc LIKE 'MV_D1_%'
UNION ALL SELECT 'equip_d2', count(*) FROM gis.equipment WHERE location_desc LIKE 'MV_D2_%'
UNION ALL SELECT 'equip_se_na', count(*) FROM gis.equipment WHERE location_desc IN ('MV_D_SE_CENTRO') OR location_desc LIKE 'MV_DNA_%'
UNION ALL SELECT 'spans_md', count(*) FROM gis.network_span WHERE code LIKE 'NET_MD_%'
UNION ALL SELECT 'nodes_norte', count(*) FROM schematic.view_node n JOIN schematic.network_view v ON v.id=n.view_id WHERE v.code='mv_dense_circuito_norte'
UNION ALL SELECT 'nodes_sul', count(*) FROM schematic.view_node n JOIN schematic.network_view v ON v.id=n.view_id WHERE v.code='mv_dense_circuito_sul'
UNION ALL SELECT 'wo_norte', count(*) FROM operations.work_order WHERE feeder_code='AL-Norte-Dense'
UNION ALL SELECT 'wo_sul', count(*) FROM operations.work_order WHERE feeder_code='AL-Sul-Dense';
