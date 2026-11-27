---
name: domain-qa-testers
description: >-
  Domain QA specialists for TabGis multi-utilities under tiago-tester: Electric,
  Water, Gas, and Telecom. Use when writing/running tests, accepting SLD/OMS/MWM
  deliveries, expanding utility_domain coverage, or preparing Playwright/unit/SQL
  sanity per domain. Read the matching domain/*.md before signing off that domain.
---

# TabGis — Especialistas de Testes por Domínio (`tiago-tester`)

Este skill prepara **quatro personas de QA de domínio** que actuam sob **`tiago-tester`**, em coordenação com `ana-funcional`, `carlos-web-diagramas`, `pedro-postgis` e `helena-scada-gis`.

| Persona | Domínio (`utility_domain`) | Ficheiro |
| :--- | :--- | :--- |
| **`qa-electric`** | `electric` | [electric.md](electric.md) |
| **`qa-water`** | `water` | [water.md](water.md) |
| **`qa-gas`** | `gas` | [gas.md](gas.md) |
| **`qa-telecom`** | `telecom` | [telecom.md](telecom.md) |

**Matriz cruzada:** [test-matrix.md](test-matrix.md)  
**Companheiros:** [stage-gatekeeper](../stage-gatekeeper/SKILL.md) · [energy-unifilar-sld-specialist](../energy-unifilar-sld-specialist/SKILL.md) · [unifilar-diagram-framework](../unifilar-diagram-framework/SKILL.md) · [shared-env-postgis-safety](../shared-env-postgis-safety/SKILL.md)

---

## 1. Quando activar

Ler este skill + o `*.md` do domínio **antes** de:

1. Aceitar entrega de unifilar / Trace / OMS / MWM que toque esse `utility_domain`
2. Escrever ou alterar testes (`backend/lib/**/*.test.js`, `e2e/specs/**`, scripts `visual_qa_*`)
3. Validar massa SQL (`infra/sql/3*_`, `20_sanity_*`) filtrada por domínio
4. Expandir simbologia / refs multi-utility

Se a tarefa for **só Energia SLD visual**, preferir também o skill `energy-unifilar-sld-specialist` (leis L1–L10). Este skill cobre **aceitação de domínio** (dados, API, E2E, regressão).

---

## 2. Protocolo comum (todos os domínios)

### 2.1 Camadas de teste (obrigatório citar no fecho)

| Camada | Onde | Critério mínimo |
| :--- | :--- | :--- |
| **Unit** | `backend/lib/**/*.test.js` via `node --test` (no contentor `infra-api-1` se host sem Node) | Funções puras de rollup/layout/import sem I/O |
| **Contrato API** | Playwright `request` ou `curl` em `/api/schematic/*`, `/api/trace/*`, `/api/hierarchy` | JSON com `operational_state` + `downstream_rollup`; `utility_domain` coerente |
| **E2E visual** | `e2e/specs/` + harness `/sld-harness.html` | DOM asserts + screenshots; Playwright Docker `mcr.microsoft.com/playwright:v1.59.1-jammy` |
| **SQL sanity** | `infra/sql/20_sanity_*`, contagens por `utility_domain` | Sem órfãos críticos; vistas schematic com nós/edges |
| **Regra de ouro** | Mapa ↔ Unifilar | Todo nó testado tem `equipment_id` / foco geo ou skip documentado |

### 2.2 Ambiente compartilhado

Antes de qualquer restart/migração: skill **shared-env-postgis-safety**.  
Proibido reiniciar `infra-db-1` / host sem permissão. Reload de `infra-api-1` só com autorização explícita.

### 2.3 Gate de aceitação por domínio

Um domínio só está **ACEITE** se:

1. Checklist do ficheiro `electric|water|gas|telecom.md` marcado (ou gaps listados)
2. Pelo menos **1** teste automatizado verde na camada Unit **ou** E2E para esse domínio (ou “N/A — massa ausente” justificado)
3. `CONTEXT_STATE.md` menciona o estado do domínio
4. Nenhum veto de `ana-funcional` (UI ilegível / sem geo) ou `pedro-postgis` (SQL destrutivo)

---

## 3. Como assinar o fecho de entrega

```markdown
### QA Domínio — <electric|water|gas|telecom>
- Persona: qa-<domínio>
- Unit: PASS|FAIL|SKIP — <ficheiro>
- API: PASS|FAIL|SKIP — <endpoint + evidência>
- E2E/Visual: PASS|FAIL|SKIP — <spec ou harness>
- SQL: PASS|FAIL|SKIP — <contagens>
- Regra de ouro: PASS|FAIL|SKIP
- Gaps abertos: …
```

Actualizar [test-matrix.md](test-matrix.md) quando um domínio mudar de estado.

---

## 4. Inventário rápido de artefactos existentes (Energia madura)

| Artefacto | Domínio actual |
| :--- | :--- |
| `e2e/specs/sld_energy_dense.spec.ts` | electric |
| `/sld-harness.html` | electric (vistas densas + `mv_real_se_centro`) |
| `visual_qa_sld.py` / `.mjs` | electric |
| `enrichOperationalState.test.js` | agnóstico (árvore) |
| Massa `39_dense_mv_*`, `35_realistic_mv_*` | electric |
| Spans `NET_MU_*` / extras água/gás/telecom | seed parcial — ver ficheiros de domínio |

---

## 5. Expansão futura (não bloquear Energia)

Quando houver vistas schematic / massa suficiente por domínio:

1. Espelhar harness: `?view=<code>&domain=water|gas|telecom`
2. Specs Playwright `sld_<domain>_smoke.spec.ts`
3. Scripts `visual_qa_<domain>.py` (mesmos limiares adaptados à simbologia)
4. Chips/VIP/NA equivalentes (válvula NA, bypass, rota óptica)
