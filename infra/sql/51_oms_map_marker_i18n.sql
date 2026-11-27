-- ============================================================================
-- TabGis — i18n marcadores OMS (interrupção / com energia)
-- ============================================================================
DO $$
DECLARE
    en_id INTEGER;
    pt_id INTEGER;
    es_id INTEGER;
    it_id INTEGER;
BEGIN
    SELECT id INTO en_id FROM config.language WHERE code = 'en';
    SELECT id INTO pt_id FROM config.language WHERE code = 'pt';
    SELECT id INTO es_id FROM config.language WHERE code = 'es';
    SELECT id INTO it_id FROM config.language WHERE code = 'it';

    INSERT INTO config.translation (object_id, language_id, translated_text) VALUES
    ('UI_OP_MAP_WO_OUTAGE', en_id, 'Outage'),
    ('UI_OP_MAP_WO_OUTAGE', pt_id, 'Interrupção'),
    ('UI_OP_MAP_WO_OUTAGE', es_id, 'Interrupción'),
    ('UI_OP_MAP_WO_OUTAGE', it_id, 'Interruzione'),
    ('UI_OP_MAP_WO_ENERGIZED', en_id, 'Energized'),
    ('UI_OP_MAP_WO_ENERGIZED', pt_id, 'Com energia'),
    ('UI_OP_MAP_WO_ENERGIZED', es_id, 'Con energía'),
    ('UI_OP_MAP_WO_ENERGIZED', it_id, 'Con energia')
    ON CONFLICT (object_id, language_id) DO UPDATE SET translated_text = EXCLUDED.translated_text;
END $$;
