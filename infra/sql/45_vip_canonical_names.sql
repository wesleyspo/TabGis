-- TabGis — Nomes canónicos VIP no tip SLD (Hospital POC-VIP)
-- Idempotente. Sem restart (API lê first_name/last_name a cada request).

BEGIN;

UPDATE gis.consumer c
SET first_name = 'Hospital',
    last_name = 'POC-VIP',
    type_id = COALESCE(c.type_id, 3)
WHERE COALESCE(c.is_critical, false) = true
  AND c.account_number LIKE 'POC-MD-%';

COMMIT;

SELECT first_name, last_name, COUNT(*) AS n
FROM gis.consumer
WHERE COALESCE(is_critical, false) = true
GROUP BY 1, 2
ORDER BY n DESC;
