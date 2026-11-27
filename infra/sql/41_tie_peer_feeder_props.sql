-- TabGis — Metadados de fronteira NA (alimentador local ↔ peer) para painel SLD
-- Idempotente. Actualiza schematic.view_node.props (gis.equipment não tem props).
-- Prefixo: MV_DNA_* · feeders AL-Norte-Dense / AL-Sul-Dense

BEGIN;

UPDATE schematic.view_node n
SET props = COALESCE(n.props, '{}'::jsonb) || jsonb_build_object(
  'tie_local_feeder', v.local_feeder,
  'tie_peer_feeder', v.peer_feeder,
  'tie_peer_anchor', v.peer_anchor,
  'tie_local_anchor', v.local_anchor,
  'is_tie', true
)
FROM gis.equipment e,
     schematic.network_view nv,
     (VALUES
       ('MV_DNA_01', 'AL-Norte-Dense', 'AL-Sul-Dense', 'MV_D1_RL_04', 'MV_D2_RL_04'),
       ('MV_DNA_02', 'AL-Norte-Dense', 'AL-Sul-Dense', 'MV_D1_CHT_08', 'MV_D2_CHT_08'),
       ('MV_DNA_03', 'AL-Norte-Dense', 'AL-Sul-Dense', 'MV_D1_RL_10', 'MV_D2_RL_10'),
       ('MV_DNA_04', 'AL-Norte-Dense', 'AL-Sul-Dense', 'MV_D1_CHT_14', 'MV_D2_RL_13')
     ) AS v(eq_code, local_feeder, peer_feeder, local_anchor, peer_anchor)
WHERE n.equipment_id = e.id
  AND n.view_id = nv.id
  AND e.location_desc = v.eq_code
  AND nv.code IN ('mv_dense_circuito_norte', 'mv_dense_circuito_sul');

INSERT INTO config.translation (object_id, language_id, translated_text) VALUES
  ('UI_PNG_TIE_PANEL', 1, 'NO tie / Mutual aid'),
  ('UI_PNG_TIE_PANEL', 2, 'Fronteira NA / Socorro'),
  ('UI_PNG_TIE_PANEL', 3, 'Frontera NA / Socorro'),
  ('UI_PNG_TIE_PANEL', 4, 'Frontiera NA / Soccorso'),
  ('UI_PNG_FORK_SPINE', 1, 'Alternate trunk'),
  ('UI_PNG_FORK_SPINE', 2, 'Tronco alternativo'),
  ('UI_PNG_FORK_SPINE', 3, 'Tronco alternativo'),
  ('UI_PNG_FORK_SPINE', 4, 'Tronco alternativo')
ON CONFLICT (object_id, language_id) DO UPDATE
  SET translated_text = EXCLUDED.translated_text;

COMMIT;

SELECT nv.code AS view_code,
       e.location_desc AS eq,
       n.props->>'tie_local_feeder' AS local_feeder,
       n.props->>'tie_peer_feeder' AS peer_feeder
FROM schematic.view_node n
JOIN schematic.network_view nv ON nv.id = n.view_id
JOIN gis.equipment e ON e.id = n.equipment_id
WHERE e.location_desc LIKE 'MV_DNA_%'
  AND nv.code LIKE 'mv_dense%'
ORDER BY nv.code, e.location_desc;
