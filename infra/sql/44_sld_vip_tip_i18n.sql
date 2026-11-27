-- TabGis — i18n tooltip VIP / críticos no SLD (v3.9)
-- Idempotente. Sem restart de serviços.

BEGIN;

INSERT INTO config.translation (object_id, language_id, translated_text) VALUES
  ('UI_PNG_TIP_VIP', 1, 'Critical'),
  ('UI_PNG_TIP_VIP', 2, 'Críticos'),
  ('UI_PNG_TIP_VIP', 3, 'Críticos'),
  ('UI_PNG_TIP_VIP', 4, 'Critici')
ON CONFLICT (object_id, language_id) DO UPDATE
  SET translated_text = EXCLUDED.translated_text;

COMMIT;
