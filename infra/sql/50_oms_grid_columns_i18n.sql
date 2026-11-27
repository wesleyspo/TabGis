-- ============================================================================
-- TabGis — i18n grelha OMS v2 (colunas configuráveis + ícones)
-- ============================================================================
-- Idempotente. Ver frontend/omsGridColumns.js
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
    ('UI_OP_COL_MAP_SHORT', en_id, 'Map'),
    ('UI_OP_COL_MAP_SHORT', pt_id, 'Mapa'),
    ('UI_OP_COL_MAP_SHORT', es_id, 'Mapa'),
    ('UI_OP_COL_MAP_SHORT', it_id, 'Mappa'),
    ('UI_OP_OMS_GRID_HINT', en_id, 'Right-click a column header to reorder or hide columns. On narrow screens only higher-priority columns fit.'),
    ('UI_OP_OMS_GRID_HINT', pt_id, 'Botão direito no cabeçalho: ordem e visibilidade das colunas. Em ecrã estreito só cabem as de maior prioridade.'),
    ('UI_OP_OMS_GRID_HINT', es_id, 'Clic derecho en el encabezado: orden y visibilidad. En pantalla estrecha solo caben las de mayor prioridad.'),
    ('UI_OP_OMS_GRID_HINT', it_id, 'Clic destro sull''intestazione: ordine e visibilità. Su schermi stretti solo le colonne a priorità più alta.'),
    ('UI_OP_OMS_COL_MOVE_UP', en_id, 'Raise priority'),
    ('UI_OP_OMS_COL_MOVE_UP', pt_id, 'Subir prioridade'),
    ('UI_OP_OMS_COL_MOVE_UP', es_id, 'Subir prioridad'),
    ('UI_OP_OMS_COL_MOVE_UP', it_id, 'Alza priorità'),
    ('UI_OP_OMS_COL_MOVE_DOWN', en_id, 'Lower priority'),
    ('UI_OP_OMS_COL_MOVE_DOWN', pt_id, 'Descer prioridade'),
    ('UI_OP_OMS_COL_MOVE_DOWN', es_id, 'Bajar prioridad'),
    ('UI_OP_OMS_COL_MOVE_DOWN', it_id, 'Abbassa priorità'),
    ('UI_OP_OMS_COL_SHOW', en_id, 'Show column'),
    ('UI_OP_OMS_COL_SHOW', pt_id, 'Mostrar coluna'),
    ('UI_OP_OMS_COL_SHOW', es_id, 'Mostrar columna'),
    ('UI_OP_OMS_COL_SHOW', it_id, 'Mostra colonna'),
    ('UI_OP_OMS_COL_HIDE', en_id, 'Hide column'),
    ('UI_OP_OMS_COL_HIDE', pt_id, 'Ocultar coluna'),
    ('UI_OP_OMS_COL_HIDE', es_id, 'Ocultar columna'),
    ('UI_OP_OMS_COL_HIDE', it_id, 'Nascondi colonna'),
    ('UI_OP_OMS_COL_PINNED', en_id, 'Pinned column (always visible)'),
    ('UI_OP_OMS_COL_PINNED', pt_id, 'Coluna fixa (sempre visível)'),
    ('UI_OP_OMS_COL_PINNED', es_id, 'Columna fija (siempre visible)'),
    ('UI_OP_OMS_COL_PINNED', it_id, 'Colonna fissa (sempre visibile)'),
    ('UI_OP_OMS_COL_TOGGLE_LIST', en_id, 'Visibility'),
    ('UI_OP_OMS_COL_TOGGLE_LIST', pt_id, 'Visibilidade'),
    ('UI_OP_OMS_COL_TOGGLE_LIST', es_id, 'Visibilidad'),
    ('UI_OP_OMS_COL_TOGGLE_LIST', it_id, 'Visibilità'),
    ('UI_OP_OMS_COL_RESET', en_id, 'Reset defaults'),
    ('UI_OP_OMS_COL_RESET', pt_id, 'Repor padrão'),
    ('UI_OP_OMS_COL_RESET', es_id, 'Restablecer'),
    ('UI_OP_OMS_COL_RESET', it_id, 'Ripristina predefinite'),
    ('UI_TT_CALLBACK_HUM', en_id, 'Human callback (operator / headset)'),
    ('UI_TT_CALLBACK_HUM', pt_id, 'Callback humano (telefonista)'),
    ('UI_TT_CALLBACK_HUM', es_id, 'Callback humano (telefonista)'),
    ('UI_TT_CALLBACK_HUM', it_id, 'Callback umano (operatore)'),
    ('UI_TT_CALLBACK_HUM_OFF', en_id, 'No human callback'),
    ('UI_TT_CALLBACK_HUM_OFF', pt_id, 'Sem callback humano'),
    ('UI_TT_CALLBACK_HUM_OFF', es_id, 'Sin callback humano'),
    ('UI_TT_CALLBACK_HUM_OFF', it_id, 'Nessun callback umano'),
    ('UI_TT_COMPLAINTS', en_id, 'Linked complaints / calls (red phone)'),
    ('UI_TT_COMPLAINTS', pt_id, 'Reclamações / chamadas ligadas (telefone vermelho)'),
    ('UI_TT_COMPLAINTS', es_id, 'Reclamaciones / llamadas vinculadas (teléfono rojo)'),
    ('UI_TT_COMPLAINTS', it_id, 'Reclami / chiamate collegate (telefono rosso)')
    ON CONFLICT (object_id, language_id) DO UPDATE SET translated_text = EXCLUDED.translated_text;
END $$;
