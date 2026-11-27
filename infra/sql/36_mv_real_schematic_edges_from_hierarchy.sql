-- TabGis — Reconstrói schematic.view_edge de mv_real_se_centro pela hierarquia GIS
-- (corrige a cadeia linear errada do seed 35). Idempotente. Sem restart.
BEGIN;

DO $$
DECLARE
  vid BIGINT;
  r RECORD;
  from_nid BIGINT;
  to_nid BIGINT;
  anc_eq BIGINT;
  pwr NUMERIC;
  seq INT := 0;
BEGIN
  SELECT id INTO vid FROM schematic.network_view WHERE code = 'mv_real_se_centro';
  IF vid IS NULL THEN
    RAISE NOTICE 'mv_real_se_centro missing — skip';
    RETURN;
  END IF;

  -- Actualiza props.branch / role a partir do feeder_code do backbone
  UPDATE schematic.view_node n
  SET props = COALESCE(n.props, '{}'::jsonb) || jsonb_build_object(
    'branch', CASE
      WHEN e.location_desc LIKE '%OESTE%' OR e.location_desc LIKE '%_O%' OR e.location_desc LIKE '%CH_305%' OR e.location_desc LIKE '%TR_O%'
        THEN 'west'
      WHEN e.location_desc LIKE '%CENTRO%' OR e.location_desc LIKE '%_C%' OR e.location_desc LIKE '%TR_C%'
        THEN 'east'
      WHEN e.location_desc LIKE '%NA%'
        THEN 'tie_east_west'
      WHEN e.location_desc LIKE '%LESTE%' OR e.location_desc LIKE '%_L%' OR e.location_desc LIKE '%RL_2%' OR e.location_desc LIKE '%CH_2%' OR e.location_desc LIKE '%FU_2%' OR e.location_desc LIKE '%TR_L%' OR e.location_desc LIKE '%DJ_AL01%'
        THEN 'east'
      WHEN et.code = 'substation' THEN 'trunk'
      ELSE COALESCE(n.props->>'branch', 'trunk')
    END,
    'role', CASE
      WHEN et.code = 'substation' THEN 'source'
      WHEN et.code LIKE 'tie%' THEN 'tie'
      WHEN et.code IN ('breaker','recloser','switch_nc','fuse') THEN 'switch'
      WHEN et.code = 'transformer' THEN 'load'
      WHEN et.code = 'feeder' THEN 'feeder'
      ELSE COALESCE(n.props->>'role', 'other')
    END
  )
  FROM gis.equipment e
  JOIN ref.equipment_type et ON et.id = e.type_id
  WHERE n.view_id = vid
    AND n.equipment_id = e.id;

  DELETE FROM schematic.view_edge WHERE view_id = vid;

  -- Arestas tronco: cada nó → antecessor mais próximo que também está na vista
  FOR r IN
    SELECT n.id AS node_id, n.equipment_id, n.label, n.seq_no
    FROM schematic.view_node n
    WHERE n.view_id = vid
      AND n.equipment_id IS NOT NULL
    ORDER BY n.seq_no
  LOOP
    -- Sobe parent_equipment_id até achar equipamento presente na mesma vista
    anc_eq := NULL;
    SELECT e.parent_equipment_id INTO anc_eq
    FROM gis.equipment e WHERE e.id = r.equipment_id;

    from_nid := NULL;
    WHILE anc_eq IS NOT NULL AND from_nid IS NULL LOOP
      SELECT n.id INTO from_nid
      FROM schematic.view_node n
      WHERE n.view_id = vid AND n.equipment_id = anc_eq
      LIMIT 1;
      IF from_nid IS NULL THEN
        SELECT e.parent_equipment_id INTO anc_eq
        FROM gis.equipment e WHERE e.id = anc_eq;
      END IF;
    END LOOP;

    IF from_nid IS NULL THEN
      CONTINUE; -- raiz (SE) ou órfão
    END IF;

    to_nid := r.node_id;
    seq := seq + 1;
    pwr := GREATEST(40, 750 - seq * 28);

    INSERT INTO schematic.view_edge (
      view_id, from_node_id, to_node_id, edge_kind, label,
      active_power_kw, reactive_power_kvar, props
    ) VALUES (
      vid, from_nid, to_nid, 'trunk', 'Fluxo MT',
      pwr, ROUND(pwr * 0.22, 1),
      jsonb_build_object('flow', 'downstream', 'source', '36_hierarchy')
    );
  END LOOP;

  -- Arestas NA explícitas (socorro) entre fronteiras conhecidas
  INSERT INTO schematic.view_edge (
    view_id, from_node_id, to_node_id, edge_kind, label,
    active_power_kw, reactive_power_kvar, props
  )
  SELECT
    vid,
    n_from.id,
    n_to.id,
    'tie_open',
    'NA socorro',
    0, 0,
    jsonb_build_object('flow', 'tie', 'source', '36_hierarchy')
  FROM schematic.view_node n_from
  JOIN gis.equipment e_from ON e_from.id = n_from.equipment_id
  JOIN schematic.view_node n_to ON n_to.view_id = vid
  JOIN gis.equipment e_to ON e_to.id = n_to.equipment_id
  WHERE n_from.view_id = vid
    AND (
      (e_from.location_desc = 'MV_REAL_CH_NA_L_O' AND e_to.location_desc = 'MV_REAL_CH_320')
      OR (e_from.location_desc = 'MV_REAL_CH_NA_L_O' AND e_to.location_desc = 'MV_REAL_CH_305')
      OR (e_from.location_desc = 'MV_REAL_CH_NA_L_C' AND e_to.location_desc = 'MV_REAL_CH_410')
      OR (e_from.location_desc = 'MV_REAL_CH_240' AND e_to.location_desc = 'MV_REAL_CH_NA_L_O')
    )
  ON CONFLICT DO NOTHING;

  -- Se CH-320/410 não estão na vista, liga NA ao RL/CH visível do ramal oposto
  INSERT INTO schematic.view_edge (
    view_id, from_node_id, to_node_id, edge_kind, label,
    active_power_kw, reactive_power_kvar, props
  )
  SELECT vid, na.id, west.id, 'tie_open', 'NA Leste↔Oeste', 0, 0,
         jsonb_build_object('flow', 'tie', 'source', '36_hierarchy')
  FROM schematic.view_node na
  JOIN gis.equipment ea ON ea.id = na.equipment_id AND ea.location_desc = 'MV_REAL_CH_NA_L_O'
  JOIN schematic.view_node west ON west.view_id = vid
  JOIN gis.equipment ew ON ew.id = west.equipment_id AND ew.location_desc = 'MV_REAL_RL_301'
  WHERE na.view_id = vid
    AND NOT EXISTS (
      SELECT 1 FROM schematic.view_edge ve
      WHERE ve.view_id = vid AND ve.edge_kind = 'tie_open'
        AND ((ve.from_node_id = na.id AND ve.to_node_id = west.id)
          OR (ve.from_node_id = west.id AND ve.to_node_id = na.id))
    );

  INSERT INTO schematic.view_edge (
    view_id, from_node_id, to_node_id, edge_kind, label,
    active_power_kw, reactive_power_kvar, props
  )
  SELECT vid, east.id, centro.id, 'tie_open', 'NA Leste↔Centro', 0, 0,
         jsonb_build_object('flow', 'tie', 'source', '36_hierarchy')
  FROM schematic.view_node east
  JOIN gis.equipment ee ON ee.id = east.equipment_id AND ee.location_desc = 'MV_REAL_CH_240'
  JOIN schematic.view_node centro ON centro.view_id = vid
  JOIN gis.equipment ec ON ec.id = centro.equipment_id AND ec.location_desc = 'MV_REAL_RL_401'
  WHERE east.view_id = vid
    AND NOT EXISTS (
      SELECT 1 FROM schematic.view_edge ve
      WHERE ve.view_id = vid AND ve.edge_kind = 'tie_open'
        AND ((ve.from_node_id = east.id AND ve.to_node_id = centro.id)
          OR (ve.from_node_id = centro.id AND ve.to_node_id = east.id))
    );
END $$;

ANALYZE schematic.view_edge;
ANALYZE schematic.view_node;

COMMIT;
