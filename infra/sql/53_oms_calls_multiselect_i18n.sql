-- ============================================================================
-- TabGis — i18n: multi-selecção de filtros OMS/MWM + subnav Chamadas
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
    ('UI_OP_OMS_VIEW_ORDERS', en_id, 'Orders'),
    ('UI_OP_OMS_VIEW_ORDERS', pt_id, 'Ordens'),
    ('UI_OP_OMS_VIEW_ORDERS', es_id, 'Órdenes'),
    ('UI_OP_OMS_VIEW_ORDERS', it_id, 'Ordini'),
    ('UI_OP_OMS_VIEW_CALLS', en_id, 'Calls'),
    ('UI_OP_OMS_VIEW_CALLS', pt_id, 'Chamadas'),
    ('UI_OP_OMS_VIEW_CALLS', es_id, 'Llamadas'),
    ('UI_OP_OMS_VIEW_CALLS', it_id, 'Chiamate'),
    ('UI_OP_OMS_CALLS_HINT', en_id, 'Call/complaint management linked to orders (operations.work_order_complaint). Canonical oms.call is prepared in the schema.'),
    ('UI_OP_OMS_CALLS_HINT', pt_id, 'Gestão de chamadas/reclamações ligadas a ordens (operations.work_order_complaint). O modelo canónico oms.call está preparado no schema.'),
    ('UI_OP_OMS_CALLS_HINT', es_id, 'Gestión de llamadas/reclamaciones ligadas a órdenes (operations.work_order_complaint). El modelo canónico oms.call está preparado en el esquema.'),
    ('UI_OP_OMS_CALLS_HINT', it_id, 'Gestione chiamate/reclami collegati agli ordini (operations.work_order_complaint). Il modello canonico oms.call è predisposto nello schema.'),
    ('UI_OP_OMS_CALLS_LOADING', en_id, 'Loading calls…'),
    ('UI_OP_OMS_CALLS_LOADING', pt_id, 'A carregar chamadas…'),
    ('UI_OP_OMS_CALLS_LOADING', es_id, 'Cargando llamadas…'),
    ('UI_OP_OMS_CALLS_LOADING', it_id, 'Caricamento chiamate…'),
    ('UI_OP_OMS_CALLS_COUNT', en_id, '{n} call(s)'),
    ('UI_OP_OMS_CALLS_COUNT', pt_id, '{n} chamada(s)'),
    ('UI_OP_OMS_CALLS_COUNT', es_id, '{n} llamada(s)'),
    ('UI_OP_OMS_CALLS_COUNT', it_id, '{n} chiamata/e'),
    ('UI_OP_OMS_CALLS_EMPTY', en_id, 'No calls/complaints recorded.'),
    ('UI_OP_OMS_CALLS_EMPTY', pt_id, 'Sem chamadas/reclamações registadas.'),
    ('UI_OP_OMS_CALLS_EMPTY', es_id, 'Sin llamadas/reclamaciones registradas.'),
    ('UI_OP_OMS_CALLS_EMPTY', it_id, 'Nessuna chiamata/reclamo registrata.'),
    ('UI_OP_OMS_CALLS_FAIL', en_id, 'Failed to load calls.'),
    ('UI_OP_OMS_CALLS_FAIL', pt_id, 'Falha ao carregar chamadas.'),
    ('UI_OP_OMS_CALLS_FAIL', es_id, 'Error al cargar llamadas.'),
    ('UI_OP_OMS_CALLS_FAIL', it_id, 'Errore nel caricamento delle chiamate.'),
    ('UI_OP_FILTER_N_SELECTED', en_id, '{n} sel.'),
    ('UI_OP_FILTER_N_SELECTED', pt_id, '{n} sel.'),
    ('UI_OP_FILTER_N_SELECTED', es_id, '{n} sel.'),
    ('UI_OP_FILTER_N_SELECTED', it_id, '{n} sel.'),
    ('UI_OP_FILTER_EMPTY', en_id, 'No values'),
    ('UI_OP_FILTER_EMPTY', pt_id, 'Sem valores'),
    ('UI_OP_FILTER_EMPTY', es_id, 'Sin valores'),
    ('UI_OP_FILTER_EMPTY', it_id, 'Nessun valore'),
    ('UI_OP_COL_COMPLAINT_REF', en_id, 'Ref.'),
    ('UI_OP_COL_COMPLAINT_REF', pt_id, 'Ref.'),
    ('UI_OP_COL_COMPLAINT_REF', es_id, 'Ref.'),
    ('UI_OP_COL_COMPLAINT_REF', it_id, 'Rif.'),
    ('UI_OP_COL_CHANNEL', en_id, 'Channel'),
    ('UI_OP_COL_CHANNEL', pt_id, 'Canal'),
    ('UI_OP_COL_CHANNEL', es_id, 'Canal'),
    ('UI_OP_COL_CHANNEL', it_id, 'Canale'),
    ('UI_OP_COL_CALLER', en_id, 'Caller'),
    ('UI_OP_COL_CALLER', pt_id, 'Interlocutor'),
    ('UI_OP_COL_CALLER', es_id, 'Interlocutor'),
    ('UI_OP_COL_CALLER', it_id, 'Interlocutore'),
    ('UI_OP_COL_RECEIVED', en_id, 'Received'),
    ('UI_OP_COL_RECEIVED', pt_id, 'Recebida'),
    ('UI_OP_COL_RECEIVED', es_id, 'Recibida'),
    ('UI_OP_COL_RECEIVED', it_id, 'Ricevuta')
    ON CONFLICT (object_id, language_id) DO UPDATE
      SET translated_text = EXCLUDED.translated_text;
END $$;
