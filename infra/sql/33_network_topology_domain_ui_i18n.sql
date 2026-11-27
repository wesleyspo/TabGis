-- TabGis — i18n da guia Rede & Topologia + filtro de domínio (Camadas)
-- Idempotente. Aplicar após 02_populate_translations.sql.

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
    ('UI_OP_TAB_TOP', en_id, 'Network & Topology'),
    ('UI_OP_TAB_TOP', pt_id, 'Rede & Topologia'),
    ('UI_OP_TAB_TOP', es_id, 'Red & Topología'),
    ('UI_OP_TAB_TOP', it_id, 'Rete e Topologia'),

    ('UI_OP_TOP_TITLE', en_id, 'Network & Topology'),
    ('UI_OP_TOP_TITLE', pt_id, 'Rede & Topologia'),
    ('UI_OP_TOP_TITLE', es_id, 'Red & Topología'),
    ('UI_OP_TOP_TITLE', it_id, 'Rete e Topologia'),

    ('UI_OP_TOP_HINT', en_id, 'Dedicated domain for the technical mesh over streets: gis.network_span with native PostGIS Topology, utility_domain filter and span drawing.'),
    ('UI_OP_TOP_HINT', pt_id, 'Domínio próprio da malha técnica sobre as vias: segmentos em gis.network_span com topologia nativa PostGIS, filtro por utility_domain e desenho de trechos.'),
    ('UI_OP_TOP_HINT', es_id, 'Dominio propio de la malla técnica sobre vías: segmentos en gis.network_span con topología nativa PostGIS, filtro por utility_domain y dibujo de tramos.'),
    ('UI_OP_TOP_HINT', it_id, 'Dominio dedicato della maglia tecnica sulle strade: segmenti in gis.network_span con topologia nativa PostGIS, filtro utility_domain e disegno tratti.'),

    ('UI_OP_TOP_REFRESH', en_id, 'Refresh mesh'),
    ('UI_OP_TOP_REFRESH', pt_id, 'Actualizar malha'),
    ('UI_OP_TOP_REFRESH', es_id, 'Actualizar malla'),
    ('UI_OP_TOP_REFRESH', it_id, 'Aggiorna maglia'),

    ('UI_OP_TOP_FOCUS_MAP', en_id, 'Show network on map'),
    ('UI_OP_TOP_FOCUS_MAP', pt_id, 'Ver rede no mapa'),
    ('UI_OP_TOP_FOCUS_MAP', es_id, 'Ver red en el mapa'),
    ('UI_OP_TOP_FOCUS_MAP', it_id, 'Vedi rete sulla mappa'),

    ('UI_OP_TOP_LOADING', en_id, 'Loading mesh and topology…'),
    ('UI_OP_TOP_LOADING', pt_id, 'A carregar malha e topologia…'),
    ('UI_OP_TOP_LOADING', es_id, 'Cargando malla y topología…'),
    ('UI_OP_TOP_LOADING', it_id, 'Caricamento maglia e topologia…'),

    ('UI_OP_TOP_META', en_id, 'Topology {name}: {edges} edges · {nodes} nodes · {faces} faces'),
    ('UI_OP_TOP_META', pt_id, 'Topologia {name}: {edges} arestas · {nodes} nós · {faces} faces'),
    ('UI_OP_TOP_META', es_id, 'Topología {name}: {edges} aristas · {nodes} nodos · {faces} caras'),
    ('UI_OP_TOP_META', it_id, 'Topologia {name}: {edges} archi · {nodes} nodi · {faces} facce'),

    ('UI_OP_TOP_META_MISSING', en_id, 'Native topology not installed or unavailable.'),
    ('UI_OP_TOP_META_MISSING', pt_id, 'Topologia nativa não instalada ou indisponível.'),
    ('UI_OP_TOP_META_MISSING', es_id, 'Topología nativa no instalada o no disponible.'),
    ('UI_OP_TOP_META_MISSING', it_id, 'Topologia nativa non installata o non disponibile.'),

    ('UI_OP_TOP_COL_CODE', en_id, 'Code'),
    ('UI_OP_TOP_COL_CODE', pt_id, 'Código'),
    ('UI_OP_TOP_COL_CODE', es_id, 'Código'),
    ('UI_OP_TOP_COL_CODE', it_id, 'Codice'),

    ('UI_OP_TOP_COL_LENGTH', en_id, 'Length (m)'),
    ('UI_OP_TOP_COL_LENGTH', pt_id, 'Comp. (m)'),
    ('UI_OP_TOP_COL_LENGTH', es_id, 'Long. (m)'),
    ('UI_OP_TOP_COL_LENGTH', it_id, 'Lung. (m)'),

    ('UI_OP_TOP_COL_TOPO', en_id, 'Topo'),
    ('UI_OP_TOP_COL_TOPO', pt_id, 'Topo'),
    ('UI_OP_TOP_COL_TOPO', es_id, 'Topo'),
    ('UI_OP_TOP_COL_TOPO', it_id, 'Topo'),

    ('UI_OP_TOP_SPANS_COUNT', en_id, 'spans'),
    ('UI_OP_TOP_SPANS_COUNT', pt_id, 'segmentos'),
    ('UI_OP_TOP_SPANS_COUNT', es_id, 'segmentos'),
    ('UI_OP_TOP_SPANS_COUNT', it_id, 'segmenti'),

    ('UI_OP_TOP_SPANS_EMPTY', en_id, 'No spans for this domain.'),
    ('UI_OP_TOP_SPANS_EMPTY', pt_id, 'Sem segmentos para este domínio.'),
    ('UI_OP_TOP_SPANS_EMPTY', es_id, 'Sin segmentos para este dominio.'),
    ('UI_OP_TOP_SPANS_EMPTY', it_id, 'Nessun segmento per questo dominio.'),

    ('UI_OP_DETAIL_EMPTY_TOP', en_id, 'Select a span in the grid or use «Show network on map». Filterable by utility_domain.'),
    ('UI_OP_DETAIL_EMPTY_TOP', pt_id, 'Seleccione um segmento na grelha ou use «Ver rede no mapa». Domínio filtrável por utility_domain.'),
    ('UI_OP_DETAIL_EMPTY_TOP', es_id, 'Seleccione un segmento en la cuadrícula o use «Ver red en el mapa». Filtrable por utility_domain.'),
    ('UI_OP_DETAIL_EMPTY_TOP', it_id, 'Selezionare un segmento nella griglia o usare «Vedi rete sulla mappa». Filtrabile per utility_domain.'),

    ('UI_LAYER_NETWORK_DOMAIN', en_id, 'Domain'),
    ('UI_LAYER_NETWORK_DOMAIN', pt_id, 'Domínio'),
    ('UI_LAYER_NETWORK_DOMAIN', es_id, 'Dominio'),
    ('UI_LAYER_NETWORK_DOMAIN', it_id, 'Dominio'),

    ('UI_LAYER_NETWORK_DOMAIN_ALL', en_id, 'All (Electric, Water, Gas, Telecom)'),
    ('UI_LAYER_NETWORK_DOMAIN_ALL', pt_id, 'Todos (Energia, Água, Gás, Telecom)'),
    ('UI_LAYER_NETWORK_DOMAIN_ALL', es_id, 'Todos (Energía, Agua, Gas, Telecom)'),
    ('UI_LAYER_NETWORK_DOMAIN_ALL', it_id, 'Tutti (Energia, Acqua, Gas, Telecom)'),

    ('UI_LAYER_NETWORK_DOMAIN_ELECTRIC', en_id, 'Electric'),
    ('UI_LAYER_NETWORK_DOMAIN_ELECTRIC', pt_id, 'Energia eléctrica'),
    ('UI_LAYER_NETWORK_DOMAIN_ELECTRIC', es_id, 'Energía eléctrica'),
    ('UI_LAYER_NETWORK_DOMAIN_ELECTRIC', it_id, 'Energia elettrica'),

    ('UI_LAYER_NETWORK_DOMAIN_WATER', en_id, 'Water'),
    ('UI_LAYER_NETWORK_DOMAIN_WATER', pt_id, 'Água'),
    ('UI_LAYER_NETWORK_DOMAIN_WATER', es_id, 'Agua'),
    ('UI_LAYER_NETWORK_DOMAIN_WATER', it_id, 'Acqua'),

    ('UI_LAYER_NETWORK_DOMAIN_GAS', en_id, 'Gas'),
    ('UI_LAYER_NETWORK_DOMAIN_GAS', pt_id, 'Gás'),
    ('UI_LAYER_NETWORK_DOMAIN_GAS', es_id, 'Gas'),
    ('UI_LAYER_NETWORK_DOMAIN_GAS', it_id, 'Gas'),

    ('UI_LAYER_NETWORK_DOMAIN_TELECOM', en_id, 'Telecom / FTTH'),
    ('UI_LAYER_NETWORK_DOMAIN_TELECOM', pt_id, 'Telecom / FTTH'),
    ('UI_LAYER_NETWORK_DOMAIN_TELECOM', es_id, 'Telecom / FTTH'),
    ('UI_LAYER_NETWORK_DOMAIN_TELECOM', it_id, 'Telecom / FTTH')

    ON CONFLICT (object_id, language_id) DO UPDATE SET translated_text = EXCLUDED.translated_text;
END $$;
