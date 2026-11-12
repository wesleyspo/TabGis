-- ============================================================================
-- TabGis — i18n módulo Trace (Trilha) para ESQ
-- ============================================================================
-- Idempotente. Aplicar em bases já provisionadas (02 já inclui as mesmas chaves
-- em instalações novas). Ver docs/mds/MODULE_TRACE.md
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
    ('UI_OP_ESQ_MODE_TRACE', en_id, 'Trace'),
    ('UI_OP_ESQ_MODE_TRACE', pt_id, 'Trilha'),
    ('UI_OP_ESQ_MODE_TRACE', es_id, 'Huella'),
    ('UI_OP_ESQ_MODE_TRACE', it_id, 'Traccia'),
    ('UI_OP_ESQ_HINT', en_id, 'Static single-line and Trace path (origin→destination) with geographic focus for «Go to map».'),
    ('UI_OP_ESQ_HINT', pt_id, 'Unifilar estático e Trilha de dependência (origem→destino). Cada elemento dispõe de coordenadas de foco para «Ir para o mapa».'),
    ('UI_OP_ESQ_HINT', es_id, 'Unifilar estático y Huella de dependencia (origen→destino). Cada elemento tiene enfoque geográfico para «Ir al mapa».'),
    ('UI_OP_ESQ_HINT', it_id, 'Unifilare statico e Traccia di dipendenza (origine→destinazione); ogni elemento ha un punto per «Vai alla mappa».'),
    ('UI_OP_ESQ_FROM', en_id, 'Origin'),
    ('UI_OP_ESQ_FROM', pt_id, 'Origem'),
    ('UI_OP_ESQ_FROM', es_id, 'Origen'),
    ('UI_OP_ESQ_FROM', it_id, 'Origine'),
    ('UI_OP_ESQ_TO', en_id, 'Destination'),
    ('UI_OP_ESQ_TO', pt_id, 'Destino'),
    ('UI_OP_ESQ_TO', es_id, 'Destino'),
    ('UI_OP_ESQ_TO', it_id, 'Destinazione'),
    ('UI_OP_ESQ_TRACE_HINT', en_id, 'Pick origin and destination: the trace lists every key on the path with parent, child and precedence.'),
    ('UI_OP_ESQ_TRACE_HINT', pt_id, 'Escolha origem e destino: a trilha mostra todas as chaves no caminho, com pai, filho e precedência.'),
    ('UI_OP_ESQ_TRACE_HINT', es_id, 'Elija origen y destino: la huella muestra todas las claves del camino, con padre, hijo y precedencia.'),
    ('UI_OP_ESQ_TRACE_HINT', it_id, 'Scegliere origine e destinazione: la traccia elenca ogni chiave del percorso con padre, figlio e precedenza.'),
    ('UI_OP_ESQ_TRACE_KEYS_TITLE', en_id, 'Keys on path'),
    ('UI_OP_ESQ_TRACE_KEYS_TITLE', pt_id, 'Chaves no caminho'),
    ('UI_OP_ESQ_TRACE_KEYS_TITLE', es_id, 'Claves en el camino'),
    ('UI_OP_ESQ_TRACE_KEYS_TITLE', it_id, 'Chiavi sul percorso'),
    ('UI_OP_ESQ_TRACE_PRECEDENCE', en_id, 'Precedence'),
    ('UI_OP_ESQ_TRACE_PRECEDENCE', pt_id, 'Precedência'),
    ('UI_OP_ESQ_TRACE_PRECEDENCE', es_id, 'Precedencia'),
    ('UI_OP_ESQ_TRACE_PRECEDENCE', it_id, 'Precedenza'),
    ('UI_OP_ESQ_TRACE_KEY', en_id, 'key'),
    ('UI_OP_ESQ_TRACE_KEY', pt_id, 'chave'),
    ('UI_OP_ESQ_TRACE_KEY', es_id, 'clave'),
    ('UI_OP_ESQ_TRACE_KEY', it_id, 'chiave'),
    ('UI_OP_ESQ_TRACE_PARENT', en_id, 'parent'),
    ('UI_OP_ESQ_TRACE_PARENT', pt_id, 'pai'),
    ('UI_OP_ESQ_TRACE_PARENT', es_id, 'padre'),
    ('UI_OP_ESQ_TRACE_PARENT', it_id, 'padre'),
    ('UI_OP_ESQ_TRACE_CHILD', en_id, 'child'),
    ('UI_OP_ESQ_TRACE_CHILD', pt_id, 'filho'),
    ('UI_OP_ESQ_TRACE_CHILD', es_id, 'hijo'),
    ('UI_OP_ESQ_TRACE_CHILD', it_id, 'figlio'),
    ('UI_OP_ESQ_TRACE_NONE', en_id, '—'),
    ('UI_OP_ESQ_TRACE_NONE', pt_id, '—'),
    ('UI_OP_ESQ_TRACE_NONE', es_id, '—'),
    ('UI_OP_ESQ_TRACE_NONE', it_id, '—'),
    ('UI_OP_ESQ_TRACE_DEPENDS', en_id, 'depends ↓'),
    ('UI_OP_ESQ_TRACE_DEPENDS', pt_id, 'depende ↓'),
    ('UI_OP_ESQ_TRACE_DEPENDS', es_id, 'depende ↓'),
    ('UI_OP_ESQ_TRACE_DEPENDS', it_id, 'dipende ↓'),
    ('UI_OP_ESQ_TRACE_UNREACHABLE', en_id, 'Path not reachable between origin and destination.'),
    ('UI_OP_ESQ_TRACE_UNREACHABLE', pt_id, 'Caminho não alcançável entre origem e destino.'),
    ('UI_OP_ESQ_TRACE_UNREACHABLE', es_id, 'Camino no alcanzable entre origen y destino.'),
    ('UI_OP_ESQ_TRACE_UNREACHABLE', it_id, 'Percorso non raggiungibile tra origine e destinazione.'),
    ('UI_OP_ESQ_TRACE_ROLE_ORIGIN', en_id, 'Origin'),
    ('UI_OP_ESQ_TRACE_ROLE_ORIGIN', pt_id, 'Origem'),
    ('UI_OP_ESQ_TRACE_ROLE_ORIGIN', es_id, 'Origen'),
    ('UI_OP_ESQ_TRACE_ROLE_ORIGIN', it_id, 'Origine'),
    ('UI_OP_ESQ_TRACE_ROLE_DEST', en_id, 'Destination'),
    ('UI_OP_ESQ_TRACE_ROLE_DEST', pt_id, 'Destino'),
    ('UI_OP_ESQ_TRACE_ROLE_DEST', es_id, 'Destino'),
    ('UI_OP_ESQ_TRACE_ROLE_DEST', it_id, 'Destinazione'),
    ('UI_OP_ESQ_TRACE_ROLE_TRANSIT', en_id, 'Transit'),
    ('UI_OP_ESQ_TRACE_ROLE_TRANSIT', pt_id, 'Trânsito'),
    ('UI_OP_ESQ_TRACE_ROLE_TRANSIT', es_id, 'Tránsito'),
    ('UI_OP_ESQ_TRACE_ROLE_TRANSIT', it_id, 'Transito'),
    ('UI_OP_ESQ_TRACE_ROLE_LCA', en_id, 'Common ancestor'),
    ('UI_OP_ESQ_TRACE_ROLE_LCA', pt_id, 'Ancestral comum'),
    ('UI_OP_ESQ_TRACE_ROLE_LCA', es_id, 'Ancestro común'),
    ('UI_OP_ESQ_TRACE_ROLE_LCA', it_id, 'Antenato comune'),
    ('UI_OP_ESQ_TRACE_ROLE_BOTH', en_id, 'Origin = destination'),
    ('UI_OP_ESQ_TRACE_ROLE_BOTH', pt_id, 'Origem = destino'),
    ('UI_OP_ESQ_TRACE_ROLE_BOTH', es_id, 'Origen = destino'),
    ('UI_OP_ESQ_TRACE_ROLE_BOTH', it_id, 'Origine = destinazione')
    ON CONFLICT (object_id, language_id) DO UPDATE SET translated_text = EXCLUDED.translated_text;
END $$;
