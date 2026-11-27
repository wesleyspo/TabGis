-- TabGis — voltage_kv nos feeders das vistas bay (células SE)
-- Idempotente. Sem restart.

BEGIN;

UPDATE schematic.view_node n
SET props = COALESCE(n.props, '{}'::jsonb) || jsonb_build_object('voltage_kv', 13.8)
FROM schematic.network_view v
WHERE n.view_id = v.id
  AND v.code IN ('mv_real_se_centro', 'mv_dense_circuito_norte', 'mv_dense_circuito_sul')
  AND (
    COALESCE(n.props->>'role', '') = 'feeder'
    OR n.label ~* '^AL-'
    OR COALESCE(n.symbol_code, '') ILIKE '%feeder%'
  );

COMMIT;

SELECT v.code, n.label, n.props->>'voltage_kv' AS kv
FROM schematic.view_node n
JOIN schematic.network_view v ON v.id = n.view_id
WHERE v.code = 'mv_real_se_centro'
  AND COALESCE(n.props->>'role', '') = 'feeder'
ORDER BY n.id;
