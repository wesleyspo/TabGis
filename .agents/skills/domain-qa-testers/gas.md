# `qa-gas` — Especialista de Testes · Gás Canalizado

Persona sob **`tiago-tester`** + **`ana-funcional`** / **`helena-scada-gis`** (segurança de manobra).  
Framework: [unifilar-diagram-framework](../unifilar-diagram-framework/SKILL.md).

`utility_domain = 'gas'`

---

## 1. Vocabulário de aceitação

| Conceito canónico | Esperado Gás |
| :--- | :--- |
| Fonte | City Gate / ERP (`source`) |
| Tronco | Gasoduto distribuição / ramal aço-PEAD |
| Manobra | Válvula de bloqueio, regulador |
| Fronteira | Bypass / anel de pressão (`tie`) |
| Derivação | CRM (conjunto regulagem/medição) |
| Entrega | Ponto de consumo / medidor |
| Grandezas | Vazão Nm³/h, pressão bar |
| Evento OMS | Odoração, vazamento, queda de pressão |
| Segurança | LOTO / hold tag **crítico** — veto se omitido em manobra |

---

## 2. Checklist de aceitação

- [ ] **Dados:** equipamentos/spans `utility_domain='gas'` inventariados
- [ ] **Estados:** aberto/fechado + anormal vs normal explícitos no diagrama
- [ ] **LOTO:** halo/badge quando `has_hold_tag` (partilhar motor com Energia)
- [ ] **API:** rollup consumidores + ordens em cadeia gas
- [ ] **Unifilar:** tronco de pressão sem “parede” de CRMs no default
- [ ] **Regra de ouro:** foco mapa em válvula/ERP
- [x] **E2E:** `sld_domain_smoke.spec.ts` · `demo_gas_citygate` PASS (2026-11-26)
- [ ] **Integração:** evento SCADA/OMS de vazamento associa `equipment` gas

---

## 3. Estado actual (baseline)

| Item | Estado |
| :--- | :--- |
| Massa dedicada | Seed parcial multi-utility |
| Vista schematic gas | A confirmar na API `/api/schematic/views` |
| Spec Playwright | **A criar** |
| Prioridade QA | Segurança visual (LOTO, bypass) > densidade |

---

## 4. Critérios de veto específicos

1. Diagrama gas sem distinção visual de válvula fechada vs bypass NA
2. Omissão de hold/LOTO em trecho com ordem de segurança aberta
3. Aceitar “manobra gas” sem modelo conectivo estável
4. Confundir simbologia eléctrica com válvulas de gás na mesma vista
