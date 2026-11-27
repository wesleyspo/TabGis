-- TabGis — i18n kinds multi-utility no SLD (v3.11)
BEGIN;

INSERT INTO config.translation (object_id, language_id, translated_text) VALUES
  ('UI_PNG_KIND_VALVE', 1, 'Valve'),
  ('UI_PNG_KIND_VALVE', 2, 'Válvula'),
  ('UI_PNG_KIND_VALVE', 3, 'Válvula'),
  ('UI_PNG_KIND_VALVE', 4, 'Valvola'),
  ('UI_PNG_KIND_REGULATOR', 1, 'Regulator / ERP'),
  ('UI_PNG_KIND_REGULATOR', 2, 'Regulador / ERP'),
  ('UI_PNG_KIND_REGULATOR', 3, 'Regulador / ERP'),
  ('UI_PNG_KIND_REGULATOR', 4, 'Regolatore / ERP'),
  ('UI_PNG_KIND_SPLICE', 1, 'Splice / CEO'),
  ('UI_PNG_KIND_SPLICE', 2, 'Emenda / CEO'),
  ('UI_PNG_KIND_SPLICE', 3, 'Empalme / CEO'),
  ('UI_PNG_KIND_SPLICE', 4, 'Giunto / CEO'),
  ('UI_PNG_KIND_SPLITTER', 1, 'Splitter'),
  ('UI_PNG_KIND_SPLITTER', 2, 'Splitter'),
  ('UI_PNG_KIND_SPLITTER', 3, 'Splitter'),
  ('UI_PNG_KIND_SPLITTER', 4, 'Splitter'),
  ('UI_PNG_KIND_CTO', 1, 'CTO / Subscribers'),
  ('UI_PNG_KIND_CTO', 2, 'CTO / Assinantes'),
  ('UI_PNG_KIND_CTO', 3, 'CTO / Abonados'),
  ('UI_PNG_KIND_CTO', 4, 'CTO / Abbonati'),
  ('UI_OP_GO_MAP', 1, 'Go to Map'),
  ('UI_OP_GO_MAP', 2, 'Ir para o Mapa'),
  ('UI_OP_GO_MAP', 3, 'Ir al Mapa'),
  ('UI_OP_GO_MAP', 4, 'Vai alla Mappa')
ON CONFLICT (object_id, language_id) DO UPDATE
  SET translated_text = EXCLUDED.translated_text;

COMMIT;
