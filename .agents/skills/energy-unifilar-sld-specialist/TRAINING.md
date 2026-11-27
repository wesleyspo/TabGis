# Treino exaustivo — Especialista Unifilar Energia

Usar este guião para **treinar** (ou auto-avaliar) o agente/`carlos-web-diagramas` antes de fechar entregas SLD.

Tempo estimado: 25–40 min. Não reiniciar Docker/DB.

---

## T0 — Ler (10 min)

1. [SKILL.md](SKILL.md) completo  
2. [reference-energy-sld.md](reference-energy-sld.md) secções A–D  
3. `docs/mds/MODULE_PRIMARY_NETWORK_GRAPH.md` (versão actual)  
4. Código: `classify.js` → `layout.js` → `route.js` (só cabeçalhos + exports)

**Quiz mental (responder em voz alta):**

- Qual a diferença entre nó primário e secundário?  
- Porque é que NA não deve diagonalizar o tronco?  
- O que o chip `▸ N ramais` substitui no default?

---

## T1 — Teste automático (5 min)

```bash
cd /home/wesley/projects/TabGis
python3 .agents/skills/energy-unifilar-sld-specialist/scripts/visual_qa_sld.py
VIEW_CODE=mv_dense_circuito_sul python3 .agents/skills/energy-unifilar-sld-specialist/scripts/visual_qa_sld.py
```

Esperado: **PASS** em ambas; spine ≥ 6; secondary ≫ primary em vistas densas.

Se FAIL: corrigir código/dados **antes** de UI polish.

---

## T2 — Visualização browser (10 min)

URL típica: `http://127.0.0.1:8088` → Operação → ordem com `MV_D1_*` / circuito denso.

Checklist mínimo ([visual-qa-checklist.md](visual-qa-checklist.md) §1–5):

| # | Acção | Pass |
|---|-------|------|
| 1 | Default: tronco + chips, sem parede TR | |
| 2 | Expand 1 chip → CH→FU→TR local | |
| 3 | Expand todos → scroll, ortogonal | |
| 4 | Toggle NA → sem diagonal no tronco | |
| 5 | Hard-refresh após editar JS módulos | |

---

## T3 — Anti-padrões (5 min)

Abrir `route.js` / `render.js` e confirmar **ausência** de:

- `marker-end` / SVG arrow markers no tronco  
- loops que desenham todos os `topo.nodes` no default  
- force-directed / Bézier cruzadas no path OMS SLD  

---

## T4 — Fecho com recomendações especialistas longas (obrigatório)

Escrever **3–6 itens** P0/P1/P2 com **parágrafo completo cada** (problema → fundamento COI/IEC → direcção de código → aceite visual).  
Base: [recommendations-backlog.md](recommendations-backlog.md) + evidência T1–T3. Proibido one-liners.

---

## Critérios de «treinados»

- [ ] Consegue explicar L1–L10 sem abrir o ficheiro  
- [ ] `visual_qa_sld.mjs` PASS em norte e sul  
- [ ] Completou checklist browser §1–5  
- [ ] Entrega anterior terminou com recomendações concretas  

Se algum item falhar → **não** declarar o unifilar «bom»; iterar.
