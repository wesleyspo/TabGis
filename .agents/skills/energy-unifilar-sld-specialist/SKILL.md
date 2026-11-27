---
name: energy-unifilar-sld-specialist
description: >-
  Specialist skill for TabGis Energy single-line (unifilar) diagrams: IEC-inspired
  symbology, primary/secondary progressive disclosure, clean orthogonal routing,
  visual QA tests, and mandatory improvement recommendations after every delivery.
  Use when editing primary-network-graph, ESQ unifilar/ladder, SLD layout/render,
  classify.js, symbols.js, dense MV views, or when the user complains the diagram
  is cluttered, polluted, or hard to read.
---

# TabGis — Especialista Unifilar de Energia (SLD)

Actua como **`carlos-web-diagramas` + `ana-funcional` + `helena-scada-gis`** focados **só em Energia Elétrica** (MT/BT distribuição).  
Lê este skill **antes** de alterar `frontend/modules/primary-network-graph/**` ou o unifilar OMS/ESQ.

**Companheiro:** [unifilar-diagram-framework](../unifilar-diagram-framework/SKILL.md) (multi-utility genérico).  
**QA de aceitação Energia:** [domain-qa-testers/electric.md](../domain-qa-testers/electric.md) (`qa-electric` sob `tiago-tester`).  
**Detalhe de domínio:** [reference-energy-sld.md](reference-energy-sld.md) · **QA visual:** [visual-qa-checklist.md](visual-qa-checklist.md) · **Backlog longo:** [recommendations-backlog.md](recommendations-backlog.md)

---

## 1. Missão e critério de sucesso

Operador COI deve, em **≤ 3 segundos**, responder:

1. De onde vem a energia? (SE / fonte)
2. Qual é o tronco do alimentador? (DJ → RL → CH tronco)
3. Onde está o foco / anomalia / LOTO?
4. Quantos ramais/secundários existem sem abrir tudo?

Se o ecrã parecer «parede de ícones» ou «esparguete de setas», a entrega **falhou**.

---

## 2. Leis invioláveis (Energia)

| # | Lei | Implicação no código |
|---|-----|----------------------|
| L1 | **Fluxo unidireccional** Fonte→Carga (topo→baixo) | Spine vertical; sem inverter sentido |
| L2 | **Primário ≠ secundário** | `classify.js`: backbone vs CH→FU→TR |
| L3 | **Progressive disclosure** | Secundários recolhidos; chip `▸ N ramais` |
| L4 | **Zero setas decorativas** | `route.js`: `marker: "none"` sempre no tronco |
| L5 | **Zero diagonais NA no tronco** | Ties só com flag `showTies`; coluna lateral |
| L6 | **Ortogonalidade** | Verticais no tronco; stubs horizontais curtos |
| L7 | **Cruzamento ≠ junção** | Não cruzar condutores; rearranjar ou ocultar |
| L8 | **IEC-inspired, OSS** | `symbols.js` TabGis; sem runtime PowSyBl/ELK obrigatório |
| L9 | **Regra de ouro geo** | Todo nó: mapa ↔ unifilar |
| L10 | **Estado operacional** | NF/NA, aberto gap, LOTO, fases A–D no primário |

---

## 3. Classificação de equipamento (Energia)

**Primário (sempre no tronco quando possível):**  
`substation/source`, `feeder`, `breaker`, `recloser`, seccionador de tronco (`props.branch_idx === 0` / `CHT_*`), `tie_switch_no` (fora do tronco visual por defeito).

**Secundário (ramal recolhível):**  
`props.branch_idx > 0`, cadeias `CH → FU → TR`, `fuse`, `transformer`, `load`.

**Proibido no default view:** desenhar todos os trafos/fusíveis de um circuito denso (~100 eq) ao mesmo tempo.

---

## 4. Workflow obrigatório de cada entrega

Copiar e marcar:

```
SLD Energy Delivery:
- [ ] 1. Ler este SKILL + reference-energy-sld.md (secções relevantes)
- [ ] 2. Confirmar vista alvo (ex. mv_dense_circuito_norte) e contagens API
- [ ] 3. Alterar só o necessário em primary-network-graph / CSS / i18n
- [ ] 4. Correr testes de visualização (secção 5)
- [ ] 5. Screenshot + inspecção humana das leis L1–L10
- [ ] 6. Actualizar CONTEXT_STATE + ROADMAP + MODULE_PRIMARY_NETWORK_GRAPH
- [ ] 7. Fechar com «Recomendações de melhoria» (secção 6) — OBRIGATÓRIO
```

---

## 5. Testes de visualização (próprios)

### 5.1 Script automatizado

```bash
# Preferir Node se disponível; no homeserver usar Python:
python3 .agents/skills/energy-unifilar-sld-specialist/scripts/visual_qa_sld.py
# ou:
node .agents/skills/energy-unifilar-sld-specialist/scripts/visual_qa_sld.mjs
VIEW_CODE=mv_dense_circuito_sul python3 .../visual_qa_sld.py
```

O script falha (exit ≠ 0) se violar limiares: primários em excesso no default, secundários visíveis sem expand, markers de seta, spine demasiado curta, etc.

### 5.2 Checklist manual / browser

Seguir [visual-qa-checklist.md](visual-qa-checklist.md). Mínimo por entrega:

1. Default collapsed: só tronco + chips; **sem** parede de TR/FU.
2. Expandir **um** chip: ramal local CH→FU→TR à direita; resto fechado.
3. «Expandir todos os ramais»: utilizável com scroll; ainda ortogonal.
4. «Mostrar chaves NA»: **não** desenha diagonais sobre o tronco.
5. Foco num trafo secundário: auto-expande o ramal do foco.
6. Hard-refresh após mudar JS em `modules/primary-network-graph/`.

### 5.3 Evidência

Guardar ou descrever screenshot (viewport tronco + 1 ramal expandido). Contadores da toolbar devem bater com a realidade (`N primários · M secundários ocultos`).

---

## 6. Fecho obrigatório — Recomendações especialistas (longas)

**Toda** resposta de conclusão deste skill termina com recomendações **especialistas e longas** (não telegráficas).  
Formato mínimo: **3 a 6 itens**; cada item com **título + 1 parágrafo (4–8 linhas)** cobrindo: problema observado no unifilar, fundamento (IEC / COI / topologia), ganho para o operador, e pista de implementação em `primary-network-graph/*`.

```markdown
### Recomendações de melhoria (próxima iteração)

1. **[P1] Título operacional claro**  
   Parágrafo especialista: o que falha na leitura em ≤3s; porquê (lei Lx / prática SLD);
   o que mudar visualmente; onde no código (`layout.js` / `render.js` / …); critério de aceite visual.

2. **[P1] …**  
   …

Consultar também [recommendations-backlog.md](recommendations-backlog.md) e actualizar esse ficheiro se surgir item novo duradouro.
```

Prioridades:

- **P0** — ilegível / errado electricamente / quebra L1–L10  
- **P1** — atrito COI (densidade, labels, expand UX, estado operacional)  
- **P2** — polish (bay SE, Playwright visual, bi-temporal watermark)

Proibido: listas de uma linha genéricas («melhorar UX», «polir CSS»).  
Obrigatório: ancorar em evidência do QA / vista densa / screenshot mental do tronco.

---

## 7. Mapa de código (Energia SLD)

| Peça | Caminho |
|------|---------|
| Glyphs | `frontend/modules/primary-network-graph/symbols.js` |
| Primário/secundário | `…/classify.js` |
| Layout tronco+chips | `…/layout.js` |
| Condutores | `…/route.js` |
| SVG/toolbar | `…/render.js`, `…/index.js` |
| Glue OMS/ESQ | `frontend/main.js` (`renderPrimaryNetworkSvgGraph`, `bindPrimaryGraphToolbar`) |
| Doc módulo | `docs/mds/MODULE_PRIMARY_NETWORK_GRAPH.md` |
| Vistas densas | `mv_dense_circuito_norte` / `_sul` (`infra/sql/39_*.sql`) |

Ordem scripts: `symbols → classify → layout → route → render → index`.

---

## 8. Anti-padrões (rejeitar na review)

- Desenhar 100+ símbolos no default  
- `marker-end` / setas em todas as arestas  
- Diagonais NA a atravessar o alimentador  
- Labels A–D + clientes em **cada** secundário (poluição)  
- Preferir `mv_real_se_centro` curto quando o activo é `MV_D*`  
- Layout force-directed ou Bézier cruzadas no unifilar OMS  

---

## 9. Quando NÃO usar este skill

- Só PostGIS/spans sem UI → `shared-env-postgis-safety`  
- Água/Gás/Telecom simbologia → `unifilar-diagram-framework` + matrix multi-utility  
- Gate de etapas → `stage-gatekeeper`
