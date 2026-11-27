# Módulo — Diagrama Unifilar SLD (Primary Network Graph)

> Unifilar em **camadas** (progressive disclosure): tronco primário limpo + ramais secundários recolhíveis.  
> Especialistas: **`carlos-web-diagramas`**, **`ana-funcional`**.

**Versão:** 3.12.1

---

## 1. Referências

- **Skill especialista (obrigatório em entregas Energia):** [`.agents/skills/energy-unifilar-sld-specialist/SKILL.md`](../../.agents/skills/energy-unifilar-sld-specialist/SKILL.md) — leis L1–L10, QA `scripts/visual_qa_sld.py`, checklist visual, recomendações no fecho
- Hierarchy-focused SLD (camadas / backbone antes do detalhe)
- Progressive disclosure em interfaces COI
- IEC 60617 glyphs (biblioteca OSS TabGis)
- PowSyBl / bay layout (inspiração, sem runtime)

---

## 2. Comportamento

1. **Primários (sempre visíveis):** SE, alimentador, DJ, RL, chaves de tronco (`branch_idx=0`), NA (opcional).
2. **Secundários (recolhidos):** ramais CH→FU→TR — chip `▸ N ramais · M eq`; clique para expandir aquele nó; «Expandir todos os ramais» na toolbar.
3. **Sem setas / sem diagonais NA** no tronco; ties só com «Mostrar chaves NA» (coluna lateral).
4. Tooltip: Nome, Tipo, Código, Estado, Clientes, Fases.
5. Contador: `N primários · M secundários ocultos`.
6. **v3.4 visual:** spine escolhe maior profundidade eléctrica em bifurcações; trilho do tronco; labels densos só em foco/anomalia/LOTO/SE/DJ; expand empurra o tronco (sem overlap); forks laterais anotados.
7. **v3.5 visual:** degraus `bayGapY` + markers `Ramal N`; halo/badge LOTO·ABERTO; chips com risco (`🔒`/`A`/`!`); painel fronteira NA; semantic zoom da spine (`pathGapY` ↓ se >12 / >18 nós).
8. **v3.6 visual:** painel NA com `tie_local_feeder`↔`tie_peer_feeder` (SQL `41_`); mini-spine de bifurcação (`fork-spine`, até 3 hops); `scrollToFocusOrAlert` (foco/LOTO/aberto); E2E `e2e/specs/sld_energy_dense.spec.ts`.
9. **v3.7 visual:** «Usar como tronco» (`preferredSpineNodeId` + `buildPrimarySpine(preferId)`); restaurar tronco automático; chips VIP/OS; i18n `42_`; E2E reforçado.
10. **v3.8 visual:** faixa bay SE (`showBay` / `bayBus`); VIP cadastral (`gis.consumer.is_critical` + rollup `total_critical_consumers_downstream`, SQL `43_`); harness `/sld-harness.html` + E2E screenshots default/expand/NA.
11. **v3.8.2:** bay multi-feeder com marcador da saída no tronco + promote desde bay; harness com `preferredSpine` / `data-png-preferred`; VIP rollup confirmado na API (36 em Norte denso).
12. **v3.9:** bay chain feeder→DJ/RL (`collectBayExitChain` / `bay-hop`); promote em overlay HTML `.png-bay-actions`; tooltip VIP (`data-tip-vip` + amostras `critical_sample_names`); i18n `44_`.
13. **v3.9.1:** bay hops restritos a DJ/RL (CH/LOTO fora); VIP samples live na API.
14. **v3.10:** células de bay (painel por saída AL+kV); smoke E2E water/gas/telecom; VIP canónico Hospital POC-VIP (`45_`).
15. **v3.11:** regra de ouro geo (`bindGeoGoldenRule`); kinds valve/regulator/cto/splitter/splice + glyph válvula; `voltage_kv` bay (`47_`); CI Playwright.
16. **v3.12:** glyphs dedicados OLT / ERP / CTO + fontes ETA/City Gate; `TabGisActivateOperacaoTab` + tab-bar scroll; E2E OMS ESQ estável; i18n `49_`; compose `node --watch` + `reload-api-light.sh`.
17. **v3.12.1:** legenda SLD por `utility_domain`; bridge Leaflet offline (`vendor/leaflet-offline-bridge.js`); script `vendor-leaflet.sh`; asserts glyphs no domain smoke.

---

## 3. Ficheiros

| Ficheiro | Papel |
|----------|-------|
| `symbols.js` | Glyphs IEC |
| `classify.js` | Primário / secundário / spine |
| `layout.js` | Tronco + chips + coluna de ramais |
| `route.js` | Condutores verticais limpos (sem markers) |
| `render.js` / `index.js` | UI, toolbar, expand |

Ordem em `index.html`: symbols → classify → layout → route → render → index.

---

## 4. Opções (`viewOpts`)

```js
{
  highlight: true,
  showSecondaries: false,  // expandir todos os ramais
  showTies: false,         // coluna NA
  showBay: true,           // faixa bay SE (multi-feeder)
  preferredSpineNodeId: null, // «Usar como tronco» (bay/fork)
  expandedIds: [123, 456], // primários com ramais abertos
}
```

i18n: `40_` / `42_` / `43_` (`UI_PNG_PROMOTE_SPINE`, `UI_PNG_SHOW_BAY`, `UI_PNG_VIP`)
