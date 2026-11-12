-- =============================================================================
-- 31_caminho_de_rede_and_detail_i18n.sql
-- TabGis — Renomeia "Árvore" para "Caminho de rede", vincula painel Caminho de
-- rede ao seletor de Circuito e ajusta os textos do painel de detalhes (#oper-detail-pane)
-- para refletir a Hierarquia de Equipamentos Primários em Grafo, Montante/Jusante
-- no Trecho do Circuito e Árvore Completa do Circuito com Chaves NA de Fronteira.
-- Idempotente: Seguro para execução em ambiente compartilhado (sem restart).
-- =============================================================================

BEGIN;

-- 1. Atualizar nomes das vistas esquemáticas (Circuitos) para remover "Árvore" e destacar "Caminho de Rede / Circuito"
UPDATE schematic.network_view
SET name = '⚡ Caminho de Rede — Circuito SE Centro (Tronco, Galhos & Socorro NA)',
    description = 'Circuito primário completo com tronco SE Centro, Ramal Leste, Ramal Oeste e Chave NA de Fronteira/Socorro (EQ-TIE-NA-300).'
WHERE code = 'demo_tree_se';

UPDATE schematic.network_view
SET name = '⚡ Circuito Alimentador Central (SE Centro → Carga)',
    description = 'Circuito radial SE Centro → Religador Tronco → Chave Seccionadora → Transformador MT/BT → Carga.'
WHERE code = 'demo_feeder_central';

-- 2. Atualizar traduções PT / EN / ES / IT em config.translation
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
      ('UI_OP_ESQ_SELECT_VIEW', pt_id, 'Circuito'),
      ('UI_OP_ESQ_SELECT_VIEW', en_id, 'Circuit'),
      ('UI_OP_ESQ_SELECT_VIEW', es_id, 'Circuito'),
      ('UI_OP_ESQ_SELECT_VIEW', it_id, 'Circuito'),

      ('UI_OP_ESQ_MODE_TRACE', pt_id, 'Caminho de rede'),
      ('UI_OP_ESQ_MODE_TRACE', en_id, 'Network path'),
      ('UI_OP_ESQ_MODE_TRACE', es_id, 'Camino de red'),
      ('UI_OP_ESQ_MODE_TRACE', it_id, 'Percorso di rete'),

      ('UI_OP_ESQ_MODE_TREE', pt_id, 'Caminho de rede'),
      ('UI_OP_ESQ_MODE_TREE', en_id, 'Network path'),
      ('UI_OP_ESQ_MODE_TREE', es_id, 'Camino de red'),
      ('UI_OP_ESQ_MODE_TREE', it_id, 'Percorso di rete'),

      ('UI_OP_ESQ_TREE_TITLE', pt_id, 'Caminho de rede e Grafo do Circuito (Pais, Filhos e Chaves NA)'),
      ('UI_OP_ESQ_TREE_TITLE', en_id, 'Network path & Circuit Graph (Parents, Children & NO Switches)'),
      ('UI_OP_ESQ_TREE_TITLE', es_id, 'Camino de red y Grafo del Circuito'),
      ('UI_OP_ESQ_TREE_TITLE', it_id, 'Percorso di rete e Grafo del Circuito'),

      ('UI_OP_ESQ_TRACE_HINT', pt_id, 'Circuito vinculado ao Caminho de rede: selecione um ativo no Grafo ou defina Origem e Destino para ver equipamentos a montante (pais), a jusante (filhos) no trecho e chaves NA de fronteira.'),
      ('UI_OP_ESQ_TRACE_HINT', en_id, 'Circuit linked to Network path: select an asset in the Graph or set Origin and Destination to inspect upstream (parents), downstream (children) in the segment, and boundary NO switches.'),

      ('UI_OP_DETAIL_TITLE', pt_id, 'Circuito, Grafo da Rede Primária & Árvore (Montante / Jusante / NA)'),
      ('UI_OP_DETAIL_TITLE', en_id, 'Circuit, Primary Network Graph & Tree (Upstream / Downstream / NO)'),
      ('UI_OP_DETAIL_TITLE', es_id, 'Circuito, Grafo de Red Primaria y Árbol'),
      ('UI_OP_DETAIL_TITLE', it_id, 'Circuito, Grafo di Rete Primaria e Albero'),

      ('UI_OP_DETAIL_EMPTY', pt_id, 'Selecione um equipamento no grafo, um circuito em Caminho de rede (ESQ), uma ordem OMS ou uma feição no mapa para inspecionar o grafo da rede primária, equipamentos a montante/jusante no trecho e toda a árvore do circuito com chaves NA de fronteira.'),
      ('UI_OP_DETAIL_EMPTY', en_id, 'Select an equipment in the graph, a circuit in Network path (ESQ), an OMS order, or a map feature to inspect the primary network graph, upstream/downstream segment equipment, and full circuit tree with boundary NO switches.')
    ON CONFLICT (object_id, language_id) DO UPDATE SET translated_text = EXCLUDED.translated_text;
END $$;

COMMIT;
