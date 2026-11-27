-- TabGis — i18n kinds dedicados OLT / ETA / City Gate (SLD v3.12)
-- Idempotente. Idiomas: 1=EN 2=PT 3=ES 4=IT
BEGIN;

INSERT INTO config.translation (object_id, language_id, translated_text) VALUES
  ('UI_PNG_KIND_OLT', 1, 'OLT / POP'),
  ('UI_PNG_KIND_OLT', 2, 'OLT / POP'),
  ('UI_PNG_KIND_OLT', 3, 'OLT / POP'),
  ('UI_PNG_KIND_OLT', 4, 'OLT / POP'),
  ('UI_PNG_KIND_ETA', 1, 'WTP / Reservoir'),
  ('UI_PNG_KIND_ETA', 2, 'ETA / Reservatório'),
  ('UI_PNG_KIND_ETA', 3, 'ETA / Reservorio'),
  ('UI_PNG_KIND_ETA', 4, 'ETA / Serbatoio'),
  ('UI_PNG_KIND_CITYGATE', 1, 'City Gate'),
  ('UI_PNG_KIND_CITYGATE', 2, 'City Gate'),
  ('UI_PNG_KIND_CITYGATE', 3, 'City Gate'),
  ('UI_PNG_KIND_CITYGATE', 4, 'City Gate')
ON CONFLICT (object_id, language_id) DO UPDATE
  SET translated_text = EXCLUDED.translated_text;

COMMIT;
