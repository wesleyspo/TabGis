# Backlog especialista — Visualização Unifilar Energia (TabGis)

Catálogo vivo para fechos de entrega do skill `energy-unifilar-sld-specialist`.  
Estado de referência: módulo **Primary Network Graph v3.9.0** + vistas `mv_dense_circuito_norte/sul` (~105 nós) + `mv_real_se_centro` (3 AL com bay chain).

Usar estes textos como **base longa**; adaptar à evidência da iteração (não copiar cegamente itens já resolvidos).

**Resolvido em v3.5:** R1 degraus/`bayGapY`; R2 halo LOTO·ABERTO; R3 chips risco; R4 painel NA (MVP); R6 semantic zoom.  
**Resolvido em v3.6:** R4 canónico (`41_` `tie_*_feeder`); R5 mini-spine forks; âncora `scrollToFocusOrAlert`; R7 E2E leve.
**Resolvido em v3.7:** R5 promover tronco (`preferredSpineNodeId`); R9 parcial (OS/★ no chip + badge OS expand); R7 contrato código reforçado.
**Resolvido em v3.8:** R8 faixa bay SE; R9 `gis.consumer.is_critical` + rollup; R7 harness `/sld-harness.html` + E2E 3 screenshots.
**Resolvido em v3.8.2:** R8 promote bay→tronco + marcador seleccionado; R9 VIP live na API (36); R7 E2E 3/3 via Playwright Docker 1.59.1.
**Resolvido em v3.9:** R8 bay chain DJ/RL; R9 tooltip VIP + samples (API); hit-test promote via overlay HTML.
**Resolvido em v3.9.1:** bay hops só DJ/RL; VIP samples live; skill `domain-qa-testers` (4 personas).
**Resolvido em v3.10:** células bay; smoke water/gas/telecom; VIP canónico Hospital POC-VIP.
**Resolvido em v3.11:** geo golden rule; kinds multi-utility; voltage_kv; CI sld-e2e; compose volumes API.
**Resolvido em v3.12 / v3.12.1:** glyphs OLT/ERP/CTO/ETA/CityGate; OMS ESQ E2E; legenda por domínio; bridge Leaflet offline.

---

## P1 — Leitura do tronco sob stress (COI)

### R1. Degraus de ramal (ladder lateral) em vez de coluna monolítica · *feito v3.5*

**Problema.** Com `showSecondaries` ou um chip expandido que tenha vários grupos CH→FU→TR, o v3.4 empilha membros numa **única coluna vertical** (`lateralColX`, `lateralGapY` fixos). Em alimentadores densos isso vira uma “escada infinita” à direita do tronco: o olho perde a fronteira entre um ramal e o seguinte, e o scroll vertical compete com a leitura do backbone.

**Fundamento.** Unifilares de distribuição e diagramas tipo *ladder* separam derivações com **intervalo de bay** ou faixa neutra; progressive disclosure não basta se o expand reintroduzir densidade homogénea. Lei L3 + L7: disclosure progressivo e cruzamento/confusão visual evitados.

**Direcção.** Em `layout.js`, após cada `groups[gi]`, inserir `bayGapY` (ex. 18–24px) e opcionalmente um separador SVG em `render.js` (`png-lateral-bay` com label curto `Ramal N` / `branch_idx`). Aceite: com 3+ ramais expandidos num nó, o operador identifica em ≤2s onde começa cada cadeia CH→FU→TR sem contar símbolos.

### R2. Estado crítico no glyph (LOTO / aberto / anormal) sem reabrir parede de texto · *feito v3.5*

**Problema.** O v3.4 compactou labels (fases/clientes só em SE/DJ/foco/anomalia). Isso limpa o tronco, mas o **CH-T208 (ABERTA + LOTO)** no circuito sul depende de o operador notar o cadeado IEC + ponto de estado — em zoom de painel OMS (~520–580px) o LOTO pode passar despercebido ao lado de dezenas de CH de tronco visualmente semelhantes.

**Fundamento.** Em COI, *hold tag* e seccionamento anormal são eventos de segurança: a simbologia IEC (gap + cadeado) deve ser reforçada por **halo/badge de atenção** sem voltar a imprimir “Clientes + A B C D” em todos os nós (anti-padrão do skill). Lei L10.

**Direcção.** Em `symbols.js` / `render.js`: anel `stroke` âmbar/vermelho de 3–4px em nós `has_hold_tag` ou `is_fully_open` no tronco; badge textual mínimo `LOTO` / `ABERTO` (fonte 8–9, uma palavra) ancorado ao glyph, não à coluna de metadados. Aceite: screenshot do sul com CH-T208 identificável em ≤1s no viewport do tronco sem hover.

### R3. Chips como “resumo eléctrico”, não só contagem · *feito v3.5*

**Problema.** O chip `▸ N ramais · M eq` comunica cardinalidade, não **risco**. O operador não vê se atrás do chip há LOTO, chave aberta, ou clientes críticos — tem de expandir às cegas.

**Fundamento.** Progressive disclosure em DMS/OMS maduros resume o *estado agregado* do ramo oculto (ex.: “1 LOTO · 2 abertos · 40 cl.”). Alinhado a `downstream_rollup` já enriquecido na API.

**Direcção.** Estender `coords.chip` em `layout.js` com agregados derivados dos `members` (`hold`, `abnormal`, `open`, `clients`); `renderChip` mostra ícone/ponto se `hold>0` e texto `▸ 3 ramais · 🔒1`. Aceite: chip com LOTO jusante difere visualmente de chip “limpo” sem expandir.

### R4. NA / socorro como painel de fronteira, não só coluna de símbolos · *feito v3.5 MVP + v3.6 canónico*

**Problema.** Toggle «Mostrar chaves NA» coloca ties à esquerda do tronco. Funcionalmente evita diagonais (L5), mas a **história eléctrica** (qual alimentador vizinho, normal aberto, manobra de socorro) continua pobre: o operador vê um símbolo NA sem o circuito de destino.

**Fundamento.** Tie-switches em SLD de distribuição marcam *fronteira entre alimentadores*; o valor operacional é “para onde posso transferir carga”, não só “existe uma NA”.

**Direcção.** Com `showTies`, renderizar painel `png-tie-panel` (lista curta: código NA · circuito A ↔ circuito B · estado) ligado por stub ortogonal ao ponto de parent no tronco; manter símbolos. Aceite: com NA on, lê-se a intenção de socorro sem abrir o mapa.

---

## P1 — Topologia visual e escala

### R5. Bifurcações primárias: tronco principal + tronco candidato · *feito v3.6 (mini-spine; promover = backlog)*

**Problema.** Forks antigos (stub + Bifurcação) pareciam órfãos, não alternativa de caminho.

**Fundamento.** Hierarchy-focused SLD: coluna paralela com trilho mais fino.

**Direcção (v3.6):** `collectForkSpine` + `tier: fork-spine` (≤3 hops) + trilho violeta. **Feito v3.7:** promover/restaurar tronco. **Aberto:** bay SE (R8).

### R6. Escala tipográfica e ritmo vertical do tronco · *feito v3.5 (pathGapY dinâmico)*

**Problema.** `pathGapY: 78` + symbols ~56px funciona até ~17 nós de spine, mas o SVG alonga (~17×78 ≈ 1,3k px) e o wrap `max-height: 70vh` obriga scroll. No COI, scroll no unifilar **parte** a leitura Fonte→Carga em 3s.

**Fundamento.** Zoom lógico / *semantic zoom*: reduzir gap e tamanho de glyph em spines longas (>12), ou modo “compact trunk” com RL/CH intercalados mais apertados e expand on hover.

**Direcção.** Em `layout.js`, `pathGapY = f(spine.length)` (ex. 78 se ≤12, 64 se ≤18, 56 se >18) e `symbolSlot` correlacionado; em `render.js`, omitir kind-label mesmo em SE se `compactTrunk`. Aceite: spine de 17 nós cabe em viewport 720px de altura do card sem scroll, ou com no máximo um gesto curto, mantendo glyphs distinguíveis.

---

## P2 — Regressão e evolução

### R7. Trilho de evidência visual (Playwright) · *parcial v3.9*

Harness + E2E bay chain/promote/VIP tip. **Aberto:** job CI estável; storageState operador no OMS; artefactos de screenshot no pipeline.

### R8. Modo bay de SE · *feito v3.9 (cadeia leve)*

Faixa + saídas + cadeia DJ/RL/CH + promote overlay HTML. **Aberto (P2):** simbologia de bay “célula” (retângulo de painel) e labels de tensão por saída.

### R9. Clientes críticos só no ramal expandido · *parcial v3.9*

Tooltip VIP com contagem; samples `critical_sample_names` no código API. **Aberto:** reload `infra-api-1` para nomes live; VIP amostral em `mv_real_*` se demo SE Centro precisar.
---

## Como citar no fecho de entrega

Copiar 3–6 itens relevantes, **expandir o parágrafo** com o que a iteração actual observou (números do `visual_qa_sld.py`, labels da spine, bugs de overlap), e marcar prioridade. Actualizar “Resolvido em vX.Y” aqui quando um item for entregue.
