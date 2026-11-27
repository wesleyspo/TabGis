# Matriz de QA multi-domínio — TabGis

Actualizar após cada entrega que toque um domínio.  
Legenda: ✅ aceíte · 🟡 parcial · ⬜ não iniciado · ⏸ N/A (massa/vista ausente)

| Domínio | Persona | Unit | API contrato | E2E / harness | SQL sanity | Regra de ouro | Notas |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **electric** | `qa-electric` | ✅ | ✅ | ✅ | ✅ | ✅ | v3.11; bay+VIP+geo harness; by-equipment API |
| **water** | `qa-water` | ⬜ | ✅ | ✅ | 🟡 | 🟡 | Smoke + kind `valve`; sem Disjuntor |
| **gas** | `qa-gas` | ⬜ | ✅ | ✅ | 🟡 | 🟡 | Smoke + `valve`/`regulator` |
| **telecom** | `qa-telecom` | ⬜ | ✅ | ✅ | 🟡 | 🟡 | Smoke + `cto`/`splitter`/`splice` |

## Specs (CI job `sld-e2e`)

1. `e2e/specs/sld_energy_dense.spec.ts`
2. `e2e/specs/sld_domain_smoke.spec.ts`
3. `e2e/specs/sld_golden_rule.spec.ts`

```bash
docker run --rm --network host -v "$PWD":/work -w /work/e2e \
  mcr.microsoft.com/playwright:v1.59.1-jammy \
  npx playwright test specs/sld_energy_dense.spec.ts specs/sld_domain_smoke.spec.ts specs/sld_golden_rule.spec.ts --reporter=list
```

## Assinatura da última actualização

- **Data:** 2026-11-26
- **E2E local:** 9/9 PASS
- **electric:** ACEITE v3.11 (geo harness + bay kV)
- **water/gas/telecom:** smoke + asserts de kind PASS; glyphs ainda reutilizam símbolos eléctricos base
