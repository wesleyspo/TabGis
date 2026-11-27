# Checklist de QA visual — Unifilar Energia (TabGis)

Usar em **cada** entrega que toque `primary-network-graph`, unifilar OMS/ESQ Energia, ou vistas densas MT.

Marcar `[x]` só com evidência (API + screenshot ou script).

---

## 0. Pré-voo

- [ ] Hard-refresh da UI (JS dos módulos em `/modules/primary-network-graph/`).
- [ ] Vista correcta (preferir `mv_dense_circuito_norte` ou `_sul` se o activo for `MV_D*`).
- [ ] Script: `python3 .agents/skills/energy-unifilar-sld-specialist/scripts/visual_qa_sld.py` → exit 0.

---

## 1. Leitura em 3 segundos (L1–L3)

- [ ] Fonte / SE no topo.
- [ ] Tronco vertical contínuo (DJ → RL → CH tronco…).
- [ ] Secundários **não** formam parede no default.
- [ ] Chips `▸ N ramais` (ou equivalente i18n) visíveis onde há laterais.

## 2. Simbologia e estado (L8, L10)

- [ ] DJ / RL / CH distinguíveis a olho.
- [ ] Aberto = gap ou contacto aberto (não só cor).
- [ ] NA com tratamento visual distinto de NF.
- [ ] LOTO/tag legível no primário quando existir.

## 3. Condutores (L4–L7)

- [ ] Sem setas decorativas no tronco.
- [ ] Sem diagonais NA sobre o alimentador (default).
- [ ] Condutores ortogonais (H/V).
- [ ] Cruzamentos acidentais evitados ou ocultos.

## 4. Progressive disclosure

- [ ] Contador «secundários ocultos» > 0 em vista densa com ramais.
- [ ] Expandir **um** chip: só esse ramal CH→FU→TR.
- [ ] «Expandir todos»: scroll ok; layout ainda hierárquico.
- [ ] Recolher restaura default limpo.
- [ ] Foco num nó secundário auto-expande o ramal.

## 5. Ties NA

- [ ] Toggle «Mostrar chaves NA» off → sem poluição.
- [ ] Toggle on → NA lateral / painel; tronco intacto.
- [ ] Parent→NA não orphan (classificação trunk onde aplicável).

## 6. Regra de ouro geo (L9)

- [ ] Nó no unifilar → «Ir para o Mapa» foca activo.
- [ ] Activo no mapa → «Ver no Unifilar» abre diagrama coerente.

## 7. Densidade (~100 eq)

- [ ] Default ≤ ~30 nós desenhados (tronco + chips), não ~100 glyphs.
- [ ] Spine não corta cedo (ex. não para só no 1º religador).
- [ ] WO/ordens no circuito não destroem o tronco.

## 8. Regressão i18n / toolbar

- [ ] Labels PT (e EN se activo) da toolbar correctos.
- [ ] Versão módulo / doc alinhada se mudou contrato visual.

---

## Resultado

| Campo | Valor |
|-------|--------|
| Data | |
| Vista | |
| Script exit | |
| Screenshot | (descrição ou path) |
| Veredicto | PASS / FAIL |
| Notas | |

**Se FAIL:** não fechar etapa; listar leis violadas e corrigir antes do fecho com recomendações.
