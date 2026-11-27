-- TabGis — i18n unifilar claro (fluxo + canais A B C D)
-- Idempotente: ON CONFLICT (object_id, language_id) DO UPDATE
BEGIN;

INSERT INTO config.translation (object_id, language_id, translated_text) VALUES
  ('UI_OP_ESQ_LADDER_HINT', 1, 'Didactic diagram: key equipment only. A–D tracks = phases (power) or pipes/channels (water/gas/telecom).'),
  ('UI_OP_ESQ_LADDER_HINT', 2, 'Diagrama didático: equipamentos-chave apenas. Faixas A–D = fases (energia) ou tubulações/canais (água/gás/telecom).'),
  ('UI_OP_ESQ_LADDER_HINT', 3, 'Diagrama didáctico: solo equipos clave. Franjas A–D = fases (energía) o tuberías/canales (agua/gas/telecom).'),
  ('UI_OP_ESQ_LADDER_HINT', 4, 'Diagramma didattico: solo apparecchi chiave. Fasce A–D = fasi (energia) o tubazioni/canali (acqua/gas/telecom).'),
  ('UI_OP_ESQ_FLOW_DIR', 1, 'Flow'),
  ('UI_OP_ESQ_FLOW_DIR', 2, 'Fluxo'),
  ('UI_OP_ESQ_FLOW_DIR', 3, 'Flujo'),
  ('UI_OP_ESQ_FLOW_DIR', 4, 'Flusso'),
  ('UI_OP_ESQ_FLOW_DIR_HINT', 1, 'Flow direction: Source → Switching → Load'),
  ('UI_OP_ESQ_FLOW_DIR_HINT', 2, 'Sentido do fluxo: Fonte → Manobra → Carga'),
  ('UI_OP_ESQ_FLOW_DIR_HINT', 3, 'Sentido del flujo: Fuente → Maniobra → Carga'),
  ('UI_OP_ESQ_FLOW_DIR_HINT', 4, 'Senso del flusso: Fonte → Manovra → Carico'),
  ('UI_OP_ESQ_FLOW_ARIA', 1, 'Network diagram with flow direction and A B C D channels'),
  ('UI_OP_ESQ_FLOW_ARIA', 2, 'Diagrama de rede com sentido de fluxo e canais A B C D'),
  ('UI_OP_ESQ_FLOW_ARIA', 3, 'Diagrama de red con sentido de flujo y canales A B C D'),
  ('UI_OP_ESQ_FLOW_ARIA', 4, 'Diagramma di rete con senso di flusso e canali A B C D'),
  ('UI_OP_ESQ_FLOW_SKIP', 1, 'Intermediate spans omitted'),
  ('UI_OP_ESQ_FLOW_SKIP', 2, 'Trechos intermédios omitidos'),
  ('UI_OP_ESQ_FLOW_SKIP', 3, 'Tramos intermedios omitidos'),
  ('UI_OP_ESQ_FLOW_SKIP', 4, 'Tratti intermedi omessi'),
  ('UI_OP_ESQ_ABCD_PHASES', 1, 'Phases A B C D'),
  ('UI_OP_ESQ_ABCD_PHASES', 2, 'Fases A B C D'),
  ('UI_OP_ESQ_ABCD_PHASES', 3, 'Fases A B C D'),
  ('UI_OP_ESQ_ABCD_PHASES', 4, 'Fasi A B C D'),
  ('UI_OP_ESQ_ABCD_PIPES', 1, 'Pipes A B C D'),
  ('UI_OP_ESQ_ABCD_PIPES', 2, 'Tubulações A B C D'),
  ('UI_OP_ESQ_ABCD_PIPES', 3, 'Tuberías A B C D'),
  ('UI_OP_ESQ_ABCD_PIPES', 4, 'Tubazioni A B C D'),
  ('UI_OP_ESQ_ABCD_FIBERS', 1, 'Channels / fibers A B C D'),
  ('UI_OP_ESQ_ABCD_FIBERS', 2, 'Canais / fibras A B C D'),
  ('UI_OP_ESQ_ABCD_FIBERS', 3, 'Canales / fibras A B C D'),
  ('UI_OP_ESQ_ABCD_FIBERS', 4, 'Canali / fibre A B C D'),
  ('UI_OP_DETAIL_NETWORK_HINT', 1, 'Flow Source → Upstream → Order equipment → Downstream. A–D tracks = phases/pipes. Click a hop; open ESQ for the full diagram.'),
  ('UI_OP_DETAIL_NETWORK_HINT', 2, 'Fluxo Fonte → Montante → Equipamento da ordem → Jusante. Faixas A–D = fases/tubulações. Clique num hop; abra o ESQ para o diagrama completo.'),
  ('UI_OP_DETAIL_NETWORK_HINT', 3, 'Flujo Fuente → Montante → Equipo de la orden → Jusante. Franjas A–D = fases/tuberías. Clic en un hop; abra ESQ para el diagrama completo.'),
  ('UI_OP_DETAIL_NETWORK_HINT', 4, 'Flusso Fonte → Monte → Apparecchio ordine → Valle. Fasce A–D = fasi/tubazioni. Clic su un hop; apri ESQ per il diagramma completo.')
ON CONFLICT (object_id, language_id) DO UPDATE
SET translated_text = EXCLUDED.translated_text;

COMMIT;
