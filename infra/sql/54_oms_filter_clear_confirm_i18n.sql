-- ============================================================================
-- TabGis — i18n: confirmação ao limpar filtros OMS/MWM
-- Idempotente (ON CONFLICT DO UPDATE)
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
    ('UI_OP_FILTER_CLEAR_CONFIRM', en_id, 'Clear all applied filters? This action cannot be undone.'),
    ('UI_OP_FILTER_CLEAR_CONFIRM', pt_id, 'Limpar todos os filtros aplicados? Esta acção não pode ser anulada.'),
    ('UI_OP_FILTER_CLEAR_CONFIRM', es_id, '¿Borrar todos los filtros aplicados? Esta acción no se puede deshacer.'),
    ('UI_OP_FILTER_CLEAR_CONFIRM', it_id, 'Cancellare tutti i filtri applicati? Questa azione non può essere annullata.')
    ON CONFLICT (object_id, language_id) DO UPDATE
      SET translated_text = EXCLUDED.translated_text;
END $$;
