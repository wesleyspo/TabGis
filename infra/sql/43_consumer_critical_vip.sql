-- TabGis — Consumidores críticos/VIP para rollup SLD (R9)
-- Idempotente. Sem restart. Marca amostra na massa densa MV_D*.

BEGIN;

ALTER TABLE gis.consumer
  ADD COLUMN IF NOT EXISTS is_critical BOOLEAN NOT NULL DEFAULT false;

INSERT INTO ref.consumer_type (id, code, label_en, label_pt) VALUES
  (3, 'critical', 'Critical / VIP', 'Crítico / VIP'),
  (4, 'hospital', 'Hospital / Life support', 'Hospital / Suporte à vida')
ON CONFLICT (id) DO UPDATE
  SET code = EXCLUDED.code,
      label_en = EXCLUDED.label_en,
      label_pt = EXCLUDED.label_pt;

-- Amostra densa: primeiros trafos Norte/Sul com consumidor → críticos
UPDATE gis.consumer c
SET is_critical = true,
    type_id = COALESCE(c.type_id, 3),
    first_name = CASE
      WHEN c.first_name IS NULL OR c.first_name = '' THEN 'Hospital'
      ELSE c.first_name
    END,
    last_name = CASE
      WHEN c.last_name IS NULL OR c.last_name = '' THEN 'POC-VIP'
      ELSE c.last_name
    END
WHERE c.account_number LIKE 'POC-MD-%'
  AND c.equipment_id IN (
    SELECT e.id
    FROM gis.equipment e
    WHERE e.location_desc ~ '^MV_D[12]_TR_(01|02|03|04|05)_'
    ORDER BY e.location_desc
    LIMIT 12
  );

CREATE INDEX IF NOT EXISTS idx_gis_consumer_critical
  ON gis.consumer (equipment_id)
  WHERE is_critical = true;

INSERT INTO config.translation (object_id, language_id, translated_text) VALUES
  ('UI_PNG_VIP', 1, 'VIP'),
  ('UI_PNG_VIP', 2, 'VIP'),
  ('UI_PNG_VIP', 3, 'VIP'),
  ('UI_PNG_VIP', 4, 'VIP'),
  ('UI_PNG_SHOW_BAY', 1, 'SE bay strip'),
  ('UI_PNG_SHOW_BAY', 2, 'Faixa bay da SE'),
  ('UI_PNG_SHOW_BAY', 3, 'Franja bay de SE'),
  ('UI_PNG_SHOW_BAY', 4, 'Fascia bay SE')
ON CONFLICT (object_id, language_id) DO UPDATE
  SET translated_text = EXCLUDED.translated_text;

COMMIT;

SELECT COUNT(*) FILTER (WHERE is_critical) AS critical_n,
       COUNT(*) AS total_n
FROM gis.consumer
WHERE account_number LIKE 'POC-MD-%';
