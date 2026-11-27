-- TabGis — i18n célula bay SE (v3.10)
BEGIN;

INSERT INTO config.translation (object_id, language_id, translated_text) VALUES
  ('UI_PNG_BAY_KV_DEFAULT', 1, '13.8 kV'),
  ('UI_PNG_BAY_KV_DEFAULT', 2, '13,8 kV'),
  ('UI_PNG_BAY_KV_DEFAULT', 3, '13,8 kV'),
  ('UI_PNG_BAY_KV_DEFAULT', 4, '13,8 kV')
ON CONFLICT (object_id, language_id) DO UPDATE
  SET translated_text = EXCLUDED.translated_text;

COMMIT;
