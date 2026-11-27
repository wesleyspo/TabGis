-- TabGis — i18n promover tronco / restaurar spine (SLD v3.7)
-- Idiomas: 1=en 2=pt 3=es 4=it. Idempotente.

BEGIN;

INSERT INTO config.translation (object_id, language_id, translated_text) VALUES
  ('UI_PNG_PROMOTE_SPINE', 1, 'Use as trunk'),
  ('UI_PNG_PROMOTE_SPINE', 2, 'Usar como tronco'),
  ('UI_PNG_PROMOTE_SPINE', 3, 'Usar como tronco'),
  ('UI_PNG_PROMOTE_SPINE', 4, 'Usa come tronco'),
  ('UI_PNG_CLEAR_SPINE', 1, 'Restore automatic trunk'),
  ('UI_PNG_CLEAR_SPINE', 2, 'Restaurar tronco automático'),
  ('UI_PNG_CLEAR_SPINE', 3, 'Restaurar tronco automático'),
  ('UI_PNG_CLEAR_SPINE', 4, 'Ripristina tronco automatico')
ON CONFLICT (object_id, language_id) DO UPDATE
  SET translated_text = EXCLUDED.translated_text;

COMMIT;
