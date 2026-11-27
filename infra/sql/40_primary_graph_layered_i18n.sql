-- TabGis — i18n unifilar em camadas (primário / secundário / NA)
-- Idiomas: 1=en 2=pt 3=es 4=it. Idempotente.
BEGIN;

INSERT INTO config.translation (object_id, language_id, translated_text) VALUES
  ('UI_PNG_SHOW_SEC', 1, 'Expand all laterals'),
  ('UI_PNG_SHOW_SEC', 2, 'Expandir todos os ramais'),
  ('UI_PNG_SHOW_SEC', 3, 'Expandir todos los ramales'),
  ('UI_PNG_SHOW_SEC', 4, 'Espandi tutti i rami'),
  ('UI_PNG_SHOW_TIES', 1, 'Show NO tie switches'),
  ('UI_PNG_SHOW_TIES', 2, 'Mostrar chaves NA'),
  ('UI_PNG_SHOW_TIES', 3, 'Mostrar llaves NA'),
  ('UI_PNG_SHOW_TIES', 4, 'Mostra interruttori NA'),
  ('UI_PNG_LATERALS', 1, 'laterals'),
  ('UI_PNG_LATERALS', 2, 'ramais'),
  ('UI_PNG_LATERALS', 3, 'ramales'),
  ('UI_PNG_LATERALS', 4, 'rami'),
  ('UI_PNG_PRIMARY', 1, 'primary'),
  ('UI_PNG_PRIMARY', 2, 'primários'),
  ('UI_PNG_PRIMARY', 3, 'primarios'),
  ('UI_PNG_PRIMARY', 4, 'primari'),
  ('UI_PNG_SEC_HIDDEN', 1, 'secondaries hidden'),
  ('UI_PNG_SEC_HIDDEN', 2, 'secundários ocultos'),
  ('UI_PNG_SEC_HIDDEN', 3, 'secundarios ocultos'),
  ('UI_PNG_SEC_HIDDEN', 4, 'secondari nascosti'),
  ('UI_PNG_MODEL_HINT', 1, 'Clean trunk · click ▸ laterals to expand'),
  ('UI_PNG_MODEL_HINT', 2, 'Tronco limpo · clique ▸ ramais para expandir'),
  ('UI_PNG_MODEL_HINT', 3, 'Tronco limpio · clic ▸ ramales para expandir'),
  ('UI_PNG_MODEL_HINT', 4, 'Tronco pulito · clic ▸ rami per espandere')
ON CONFLICT (object_id, language_id) DO UPDATE
  SET translated_text = EXCLUDED.translated_text;

COMMIT;
