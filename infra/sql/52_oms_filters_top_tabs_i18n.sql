-- ============================================================================
-- TabGis — i18n: tabs curtas na topbar + filtros OMS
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
    ('UI_OP_TAB_OMS_SHORT', en_id, 'OMS'),
    ('UI_OP_TAB_OMS_SHORT', pt_id, 'OMS'),
    ('UI_OP_TAB_OMS_SHORT', es_id, 'OMS'),
    ('UI_OP_TAB_OMS_SHORT', it_id, 'OMS'),
    ('UI_OP_TAB_MWM_SHORT', en_id, 'MWM'),
    ('UI_OP_TAB_MWM_SHORT', pt_id, 'MWM'),
    ('UI_OP_TAB_MWM_SHORT', es_id, 'MWM'),
    ('UI_OP_TAB_MWM_SHORT', it_id, 'MWM'),
    ('UI_OP_TAB_DMS_SHORT', en_id, 'DMS'),
    ('UI_OP_TAB_DMS_SHORT', pt_id, 'DMS'),
    ('UI_OP_TAB_DMS_SHORT', es_id, 'DMS'),
    ('UI_OP_TAB_DMS_SHORT', it_id, 'DMS'),
    ('UI_OP_TAB_IND_SHORT', en_id, 'IND'),
    ('UI_OP_TAB_IND_SHORT', pt_id, 'IND'),
    ('UI_OP_TAB_IND_SHORT', es_id, 'IND'),
    ('UI_OP_TAB_IND_SHORT', it_id, 'IND'),
    ('UI_OP_TAB_SMT_SHORT', en_id, 'SMT'),
    ('UI_OP_TAB_SMT_SHORT', pt_id, 'SMT'),
    ('UI_OP_TAB_SMT_SHORT', es_id, 'SMT'),
    ('UI_OP_TAB_SMT_SHORT', it_id, 'SMT'),
    ('UI_OP_TAB_TOP_SHORT', en_id, 'TOP'),
    ('UI_OP_TAB_TOP_SHORT', pt_id, 'TOP'),
    ('UI_OP_TAB_TOP_SHORT', es_id, 'TOP'),
    ('UI_OP_TAB_TOP_SHORT', it_id, 'TOP'),
    ('UI_OP_TAB_ESQ_SHORT', en_id, 'ESQ'),
    ('UI_OP_TAB_ESQ_SHORT', pt_id, 'ESQ'),
    ('UI_OP_TAB_ESQ_SHORT', es_id, 'ESQ'),
    ('UI_OP_TAB_ESQ_SHORT', it_id, 'ESQ'),
    ('UI_OP_TAB_TMP_SHORT', en_id, 'TMP'),
    ('UI_OP_TAB_TMP_SHORT', pt_id, 'TMP'),
    ('UI_OP_TAB_TMP_SHORT', es_id, 'TMP'),
    ('UI_OP_TAB_TMP_SHORT', it_id, 'TMP'),
    ('UI_OP_TAB_AUD_SHORT', en_id, 'AUD'),
    ('UI_OP_TAB_AUD_SHORT', pt_id, 'AUD'),
    ('UI_OP_TAB_AUD_SHORT', es_id, 'AUD'),
    ('UI_OP_TAB_AUD_SHORT', it_id, 'AUD'),
    ('UI_OP_FILTER_ORG', en_id, 'Org'),
    ('UI_OP_FILTER_ORG', pt_id, 'Org'),
    ('UI_OP_FILTER_ORG', es_id, 'Org'),
    ('UI_OP_FILTER_ORG', it_id, 'Org'),
    ('UI_OP_FILTER_START_GT', en_id, 'Start ≥'),
    ('UI_OP_FILTER_START_GT', pt_id, 'Início ≥'),
    ('UI_OP_FILTER_START_GT', es_id, 'Inicio ≥'),
    ('UI_OP_FILTER_START_GT', it_id, 'Inizio ≥'),
    ('UI_OP_FILTER_PRIORITY', en_id, 'Priority'),
    ('UI_OP_FILTER_PRIORITY', pt_id, 'Prioridade'),
    ('UI_OP_FILTER_PRIORITY', es_id, 'Prioridad'),
    ('UI_OP_FILTER_PRIORITY', it_id, 'Priorità'),
    ('UI_OP_FILTER_BASE', en_id, 'Base'),
    ('UI_OP_FILTER_BASE', pt_id, 'Base'),
    ('UI_OP_FILTER_BASE', es_id, 'Base'),
    ('UI_OP_FILTER_BASE', it_id, 'Base'),
    ('UI_OP_FILTER_STATUS', en_id, 'Status'),
    ('UI_OP_FILTER_STATUS', pt_id, 'Estado'),
    ('UI_OP_FILTER_STATUS', es_id, 'Estado'),
    ('UI_OP_FILTER_STATUS', it_id, 'Stato'),
    ('UI_OP_FILTER_TYPE', en_id, 'Type'),
    ('UI_OP_FILTER_TYPE', pt_id, 'Tipo'),
    ('UI_OP_FILTER_TYPE', es_id, 'Tipo'),
    ('UI_OP_FILTER_TYPE', it_id, 'Tipo'),
    ('UI_OP_FILTER_CLEAR', en_id, 'Clear'),
    ('UI_OP_FILTER_CLEAR', pt_id, 'Limpar'),
    ('UI_OP_FILTER_CLEAR', es_id, 'Limpiar'),
    ('UI_OP_FILTER_CLEAR', it_id, 'Pulisci'),
    ('UI_OP_FILTER_COUNT', en_id, '{n} of {total} orders'),
    ('UI_OP_FILTER_COUNT', pt_id, '{n} de {total} ordens'),
    ('UI_OP_FILTER_COUNT', es_id, '{n} de {total} órdenes'),
    ('UI_OP_FILTER_COUNT', it_id, '{n} di {total} ordini'),
    ('UI_OP_FILTER_COUNT_TEAMS', en_id, '{n} of {total} teams'),
    ('UI_OP_FILTER_COUNT_TEAMS', pt_id, '{n} de {total} equipas'),
    ('UI_OP_FILTER_COUNT_TEAMS', es_id, '{n} de {total} equipos'),
    ('UI_OP_FILTER_COUNT_TEAMS', it_id, '{n} di {total} squadre')
    ON CONFLICT (object_id, language_id) DO UPDATE SET translated_text = EXCLUDED.translated_text;
END $$;
