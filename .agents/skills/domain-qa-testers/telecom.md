# `qa-telecom` — Especialista de Testes · Telecom / FTTH

Persona sob **`tiago-tester`** + **`ana-funcional`** / **`helena-scada-gis`** (PNI / anel óptico).  
Framework: [unifilar-diagram-framework](../unifilar-diagram-framework/SKILL.md).

`utility_domain = 'telecom'`

---

## 1. Vocabulário de aceitação

| Conceito canónico | Esperado Telecom |
| :--- | :--- |
| Fonte | POP / Central / OLT |
| Tronco | Cabo feeder óptico |
| Manobra / protecção | DIO, chave óptica, patch panel |
| Fronteira | Rota redundante / anel DWDM-GPON (`tie`) |
| Derivação | CEO, splitter 1:N, CTO |
| Entrega | Assinante / ONT-ONU (`gis.consumer`) |
| Grandezas | Potência óptica dBm, atenuação dB, banda Gbps |
| Evento OMS | Fiber cut, LOS na PON |

---

## 2. Checklist de aceitação

- [ ] **Dados:** spans/equipamentos `utility_domain='telecom'` (PNI-like) inventariados
- [ ] **Hierarquia:** OLT → feeder → splitter → CTO → ONT legível no Trace/hierarchy
- [ ] **Unifilar:** progressive disclosure (não desenhar todas as ONTs no default)
- [ ] **Anel / tie:** rota redundante sem diagonal confusa no tronco
- [ ] **API:** rollup de assinantes a jusante; VIP/críticos se aplicável (hospitais com ONT)
- [ ] **Regra de ouro:** mapa ↔ diagrama (CEO/CTO)
- [x] **E2E:** `sld_domain_smoke.spec.ts` · `demo_telecom_ftth` PASS (2026-11-26)
- [ ] **Integração:** alinhamento conceptual com Smallworld PNI (helena) sem Magik no runtime

---

## 3. Estado actual (baseline)

| Item | Estado |
| :--- | :--- |
| Massa dedicada | Seed parcial multi-utility |
| Vista schematic telecom | A confirmar na API |
| Spec Playwright | **A criar** |
| Prioridade QA | Contagem de splitters/CTOs + disclosure |

---

## 4. Critérios de veto específicos

1. Default view a listar todas as ONTs de um feeder (poluição)
2. Splitter sem indicação de razão 1:N quando props existem
3. Rota de backup desenhada como energização eléctrica (cores/fases A–D sem sentido)
4. Aceitar expansão FTTH unifilar sem `equipment_id` geo nos nós CTO/CEO
