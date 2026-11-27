# `qa-electric` — Especialista de Testes · Energia Elétrica

Persona sob **`tiago-tester`** + espelho funcional de **`ana-funcional`** / **`helena-scada-gis`** (MT/BT distribuição).  
Companheiro visual: [energy-unifilar-sld-specialist](../energy-unifilar-sld-specialist/SKILL.md).

`utility_domain = 'electric'`

---

## 1. Vocabulário de aceitação

| Conceito | Esperado no TabGis |
| :--- | :--- |
| Fonte | SE / subestação (`source`) |
| Tronco | Alimentador MT (`feeder`) |
| Proteção | DJ (`breaker`), RL (`recloser`), FU (`fuse`), CH (`disconnector`/`switch`) |
| Fronteira | Chave NA / tie (`tie`, `tie_open`, props `tie_*_feeder`) |
| Carga | Trafo MT/BT + `gis.consumer` |
| Críticos | `is_critical` + rollup `total_critical_consumers_downstream` + `critical_sample_names` |
| Estados | `status_0..3` vs `normal_status_0..3`; LOTO / aberto / anormal |

---

## 2. Checklist de aceitação (marcar por entrega)

- [x] **Unit:** `enrichOperationalState.test.js` (rollup + críticos) PASS no `infra-api-1` — 2026-11-26
- [x] **API:** vista `mv_dense_circuito_norte` ≥80 nós; SE VIP 36 + `critical_sample_names` live — 2026-11-26
- [x] **API:** NA com `tie_local_feeder` / `tie_peer_feeder` (SQL `41_`)
- [x] **E2E:** `e2e/specs/sld_energy_dense.spec.ts` 3/3 PASS (Playwright Docker 1.59.1) — 2026-11-26
- [x] **Visual:** harness default = tronco limpo; expand; ties — coberto pelo E2E
- [x] **Bay:** `mv_real_se_centro` `bay-hop` só DJ/RL (v3.9.1); promote altera tronco
- [x] **Regra de ouro:** harness geo + «Ir para o Mapa» + API `by-equipment` — E2E `sld_golden_rule` 2026-11-26; OMS UI completa ainda a endurecer
- [x] **Leis L1–L10:** sem setas; sem diagonais NA no tronco (skill Energia)

---

## 3. Comandos de referência

```bash
# Unit (contentor API)
docker exec -w /usr/src/app infra-api-1 node --test lib/schematic/enrichOperationalState.test.js

# E2E
docker run --rm --network host -v "$PWD":/work -w /work/e2e \
  mcr.microsoft.com/playwright:v1.59.1-jammy \
  npx playwright test specs/sld_energy_dense.spec.ts --reporter=list

# Harness
# http://<host>:8088/sld-harness.html?view=mv_dense_circuito_norte
# http://<host>:8088/sld-harness.html?view=mv_real_se_centro

# QA estático (se disponível)
python3 .agents/skills/energy-unifilar-sld-specialist/scripts/visual_qa_sld.py
```

---

## 4. Vistas e massas canónicas

| Código | Uso |
| :--- | :--- |
| `mv_dense_circuito_norte` / `_sul` | Stress SLD (~105 nós), NA, VIP |
| `mv_real_se_centro` | Bay multi-feeder (3 AL) |
| SQL `35_`, `39_`, `41_`, `43_`, `44_` | Massa + i18n + VIP |

---

## 5. Critérios de veto específicos

1. Unifilar default com dezenas de trafos/fusíveis visíveis (quebra progressive disclosure)
2. VIP count na API mas tooltip sem `data-tip-vip` quando crit > 0
3. Promote bay sem mudar `preferredSpine` / tronco
4. Diagonais NA a cruzar o tronco com `showTies`
