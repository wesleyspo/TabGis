# `qa-water` — Especialista de Testes · Água e Saneamento

Persona sob **`tiago-tester`** + **`ana-funcional`**.  
Framework: [unifilar-diagram-framework](../unifilar-diagram-framework/SKILL.md) · matriz em [FRAMEWORK_DIAGRAMAS_UNIFILARES.md](../../../docs/mds/FRAMEWORK_DIAGRAMAS_UNIFILARES.md).

`utility_domain = 'water'`

---

## 1. Vocabulário de aceitação

| Conceito canónico | Esperado Água |
| :--- | :--- |
| Fonte | ETA / Reservatório / Booster (`source`) |
| Tronco | Adutora / rede mestre (`feeder`/`trunk`) |
| Manobra | Válvula gaveta/borboleta, VRP (`switch`/`valve`) |
| Fronteira | Válvula de interligação entre setores / DMC (`tie`) |
| Derivação | Ventosa, descarga, hidrante, nó DMC |
| Entrega | Ligação predial / hidrômetro (`gis.consumer`) |
| Grandezas | Vazão (L/s), pressão (mca) em `view_edge` / props |
| Evento OMS | Falta d'água, vazamento, baixa pressão |

---

## 2. Checklist de aceitação

- [ ] **Dados:** existem `gis.equipment` / `gis.network_span` com `utility_domain='water'` (ou skip: massa só seed `NET_MU_*`)
- [ ] **SQL:** contagem por domínio sem órfãos de span↔equipment críticos
- [ ] **API:** hierarchy/trace não rebenta com ativos water; rollup consumidores coerente
- [ ] **Simbologia:** símbolos de válvula/reservatório distintos de DJ/RL eléctricos (quando vista water existir)
- [ ] **Unifilar:** progressive disclosure (tronco adutora ≠ todas as ligações prediais)
- [ ] **Regra de ouro:** mapa ↔ diagrama para válvula/reservatório
- [x] **E2E:** `sld_domain_smoke.spec.ts` · `demo_water_adutora` PASS (2026-11-26)
- [ ] **OMS:** ordem de vazamento/falta d'água localiza equipamento water

---

## 3. Estado actual (baseline)

| Item | Estado |
| :--- | :--- |
| Massa dedicada densa | Parcial / seed multi-utility |
| Vista schematic water | Verificar `schematic.network_view` / API views |
| Spec Playwright | **A criar** quando houver vista estável |
| Harness | Reutilizar `/sld-harness.html?view=<water_view>` |

---

## 4. Critérios de veto específicos

1. Mostrar simbologia eléctrica (DJ ×, RL) em nós tipados como válvula/água
2. Unifilar water a listar todas as ligações prediais no default
3. Pressão/vazão omitidas quando `view_edge` as traz e o domínio é water
4. Aceitar etapa futura de “manobra water” sem fechar conectividade nó-trecho water
