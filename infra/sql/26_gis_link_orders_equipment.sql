-- ============================================================================
-- TabGis — Ligação E3: equipamentos GIS a partir de equipment_code das ordens
-- ============================================================================
-- Cria gis.equipment (location_desc = equipment_code) e um consumidor demo
-- por equipamento, usando o foco geográfico da primeira ordem com esse código.
-- Idempotente: não duplica location_desc já existente.
-- ============================================================================

INSERT INTO gis.equipment (
  type_id, network_type_id, network_level_id,
  status_0, status_1, status_2, status_3,
  location_desc, geom
)
SELECT
  1, 1, 1,
  1, 1, 1, 1,
  wo.equipment_code,
  ST_SetSRID(ST_MakePoint(avg_lng, avg_lat), 4326)
FROM (
  SELECT
    equipment_code,
    AVG(focus_lat) AS avg_lat,
    AVG(focus_lng) AS avg_lng
  FROM operations.work_order
  WHERE equipment_code IS NOT NULL
    AND btrim(equipment_code) <> ''
    AND focus_lat IS NOT NULL
    AND focus_lng IS NOT NULL
    AND COALESCE(category, '') <> 'event'
  GROUP BY equipment_code
) wo
WHERE NOT EXISTS (
  SELECT 1 FROM gis.equipment e WHERE e.location_desc = wo.equipment_code
);

-- Um consumidor demo por equipamento TR-* (conta POC-E3-<code>)
INSERT INTO gis.consumer (
  account_number, status_id, type_id, equipment_id,
  last_name, location_desc, geom, utility_domain
)
SELECT
  'POC-E3-' || e.location_desc,
  1,
  1,
  e.id,
  'Unidade ' || e.location_desc,
  'POC_E3_CONSUMER_' || e.location_desc,
  e.geom,
  'electric'
FROM gis.equipment e
WHERE e.location_desc LIKE 'TR-%'
  AND NOT EXISTS (
    SELECT 1 FROM gis.consumer c WHERE c.account_number = 'POC-E3-' || e.location_desc
  );

ANALYZE gis.equipment;
ANALYZE gis.consumer;
