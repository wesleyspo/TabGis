-- TabGis — Malha de segmentos de rede encaixados nas vias (multi-domínio)
-- Idempotente. Prefixo NET_VIA_DEMO_* (não altera TOPO_DEMO_SEG_*).
-- Pré-requisitos: 21/22 (gis.network_span + topo), 25 (landbase.route_line_snapped_to_vias),
--                 landbase.vias_alvo_sp populada.
-- Documentação: docs/mds/TOPOLOGY_NATIVE_POSTGIS.md

BEGIN;

CREATE TEMP TABLE tmp_net_via_corridor (
  code VARCHAR(96) PRIMARY KEY,
  description TEXT,
  utility_domain VARCHAR(16) NOT NULL,
  origin_lng DOUBLE PRECISION NOT NULL,
  origin_lat DOUBLE PRECISION NOT NULL,
  dest_lng DOUBLE PRECISION NOT NULL,
  dest_lat DOUBLE PRECISION NOT NULL,
  step_m DOUBLE PRECISION NOT NULL DEFAULT 45
) ON COMMIT DROP;

INSERT INTO tmp_net_via_corridor (
  code, description, utility_domain,
  origin_lng, origin_lat, dest_lng, dest_lat, step_m
) VALUES
  -- Energia (tronco Sé → República → Consolação → Paulista → Brigadeiro)
  (
    'NET_VIA_DEMO_EL_01',
    'Alimentador demo MT: Sé → República (encaixado em vias OSM).',
    'electric', -46.63330, -23.55050, -46.64200, -23.54350, 40
  ),
  (
    'NET_VIA_DEMO_EL_02',
    'Alimentador demo MT: República → Consolação.',
    'electric', -46.64200, -23.54350, -46.65200, -23.55000, 40
  ),
  (
    'NET_VIA_DEMO_EL_03',
    'Alimentador demo MT: Consolação → Paulista.',
    'electric', -46.65200, -23.55000, -46.65500, -23.56150, 40
  ),
  (
    'NET_VIA_DEMO_EL_04',
    'Alimentador demo MT: Paulista → Brigadeiro.',
    'electric', -46.65500, -23.56150, -46.64800, -23.56800, 40
  ),
  (
    'NET_VIA_DEMO_EL_05',
    'Ramal demo MT: República → Liberdade → Sé (anel).',
    'electric', -46.64200, -23.54350, -46.63500, -23.55800, 40
  ),
  (
    'NET_VIA_DEMO_EL_06',
    'Ramal demo MT: Liberdade → Sé.',
    'electric', -46.63500, -23.55800, -46.63330, -23.55050, 40
  ),
  -- Água (adutora / DMC — trajecto distinto)
  (
    'NET_VIA_DEMO_WA_01',
    'Adutora demo: Sé → Liberdade.',
    'water', -46.63330, -23.55050, -46.63500, -23.55800, 50
  ),
  (
    'NET_VIA_DEMO_WA_02',
    'Adutora demo: Liberdade → Brigadeiro.',
    'water', -46.63500, -23.55800, -46.64800, -23.56800, 50
  ),
  (
    'NET_VIA_DEMO_WA_03',
    'Adutora demo: Brigadeiro → Paulista.',
    'water', -46.64800, -23.56800, -46.65500, -23.56150, 50
  ),
  -- Gás
  (
    'NET_VIA_DEMO_GA_01',
    'Coletor demo gás: Consolação → República.',
    'gas', -46.65200, -23.55000, -46.64200, -23.54350, 55
  ),
  (
    'NET_VIA_DEMO_GA_02',
    'Coletor demo gás: República → Liberdade.',
    'gas', -46.64200, -23.54350, -46.63500, -23.55800, 55
  ),
  -- Telecom / FTTH
  (
    'NET_VIA_DEMO_TC_01',
    'Feeder óptico demo: Paulista → Consolação.',
    'telecom', -46.65500, -23.56150, -46.65200, -23.55000, 45
  ),
  (
    'NET_VIA_DEMO_TC_02',
    'Feeder óptico demo: Consolação → Sé.',
    'telecom', -46.65200, -23.55000, -46.63330, -23.55050, 45
  );

WITH built AS (
  SELECT
    c.code,
    c.description,
    c.utility_domain,
    landbase.route_line_snapped_to_vias(
      ST_SetSRID(ST_MakePoint(c.origin_lng, c.origin_lat), 4326),
      ST_SetSRID(ST_MakePoint(c.dest_lng, c.dest_lat), 4326),
      c.step_m
    ) AS geom
  FROM tmp_net_via_corridor c
)
INSERT INTO gis.network_span (code, description, utility_domain, span_geom, metadata)
SELECT
  b.code,
  b.description,
  b.utility_domain,
  b.geom,
  jsonb_build_object(
    'source', '32_network_spans_on_vias_multi_domain',
    'snapped_to', 'landbase.vias_alvo_sp'
  )
FROM built b
WHERE b.geom IS NOT NULL
  AND NOT ST_IsEmpty(b.geom)
  AND ST_NPoints(b.geom) >= 2
ON CONFLICT (code) DO UPDATE
SET
  description = EXCLUDED.description,
  utility_domain = EXCLUDED.utility_domain,
  span_geom = EXCLUDED.span_geom,
  metadata = EXCLUDED.metadata,
  updated_at = CURRENT_TIMESTAMP,
  topo_geom = NULL;

-- Rematerializa TopoGeometry (inclui refresh após UPDATE)
UPDATE gis.network_span ns
SET topo_geom = topology.toTopoGeom(
  ns.span_geom,
  'tabgis_utilities_topo',
  lyr.layer_id,
  lyr.precision
)
FROM (
  SELECT l.layer_id, t.precision
  FROM topology.layer l
  INNER JOIN topology.topology t ON t.id = l.topology_id
  WHERE t.name = 'tabgis_utilities_topo'
    AND l.schema_name = 'gis'
    AND l.table_name = 'network_span'
    AND l.feature_column = 'topo_geom'
) lyr
WHERE ns.code LIKE 'NET_VIA_DEMO_%'
  AND ns.span_geom IS NOT NULL
  AND (ns.topo_geom IS NULL OR ns.updated_at IS NOT NULL);

ANALYZE gis.network_span;

COMMIT;
