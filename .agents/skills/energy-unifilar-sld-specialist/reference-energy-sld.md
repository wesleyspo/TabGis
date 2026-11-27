# Referência — Unifilar de Energia (pesquisa + regras TabGis)

Fonte de princípios: práticas de **Single-Line Diagram (SLD)** em distribuição MT, IEC 60617 (simbologia), leitura humana sob stress (COI), e literatura de diagramas de rede (fluxo top-down, progressive disclosure, layout hierárquico tipo Sugiyama / layered). Stack TabGis permanece **100% OSS** — inspiração IEC, implementação própria em SVG.

---

## A. O que a literatura e a prática pedem

### A.1 Função do unifilar (não é mapa)

| Mapa GIS | Unifilar (SLD) |
|----------|----------------|
| Geografia, vias, spans | Topologia eléctrica + estado |
| Escala métrica | Hierarquia Fonte→Carga |
| Densidade espacial | Densidade lógica controlada |

O unifilar **não** deve espelhar a geometria das vias. Spans no mapa validam cadastro; no SLD importam **ordem eléctrica** e **estado** (NF/NA, aberto, LOTO).

### A.2 Princípios de clareza (síntese)

1. **Uma coluna de tronco** (alimentador) — olhos seguem uma linha vertical.  
2. **Ramais laterais** — só quando o operador pede (chip / expand).  
3. **Poucos tipos de símbolo** no tronco (DJ, RL, CH, NA) — resto em secundário.  
4. **Estado > decoração** — gap aberto, cor NA, cadeado LOTO > setas e sombras.  
5. **Cruzamentos evitados** — cruzamento visual ≠ conexão; preferir ocultar ou lateralizar.  
6. **Progressive disclosure** — default mínimo; detalhe sob demanda (igual dashboards SCADA maduros).  
7. **Labels só no primário** — fases A–D e clientes no tronco; chips resumem ramais.

### A.3 IEC 60617 (inspiração, não cópia bitmap)

| Equipamento | Ideia visual TabGis (`symbols.js`) |
|-------------|-------------------------------------|
| Disjuntor | Retângulo / célula com contacto |
| Seccionador NF | Contactos alinhados, linha contínua |
| Seccionador NA | Contactos abertos / cor distinta |
| Religador | DJ + marca de religamento |
| Fusível | Símbolo compacto no ramal |
| Transformador | Dois círculos / bobinas |
| Fonte / SE | Bloco fonte no topo |

Evitar inventar “ícones flat” genéricos que não se distinguem sob zoom 70%.

### A.4 Layout hierárquico (Sugiyama-like)

- Camadas por **profundidade eléctrica** (fonte = 0).  
- Ordem no tronco: filhos **primários** primeiro; secundários agrupados por `branch_idx`.  
- Arestas preferencialmente **ortogonais** (H/V).  
- Ties NA: aresta lógica `tie_open` **fora** do tronco (coluna ou painel), nunca diagonal sobre o spine.

### A.5 Multi-circuito denso (POC TabGis)

Vistas `mv_dense_circuito_norte` / `_sul` (~100 eq cada + NA + WO):

- Default: ~15–25 nós **primários** + chips.  
- Secundários: dezenas ocultas até expand.  
- Contador toolbar: `N primários · M secundários ocultos` deve ser verdade.

---

## B. Contratos de dados (Energia)

### B.1 Props úteis no nó

- `branch_idx` — `0` tronco; `>0` ramal.  
- `equipment_role` / `kind` — breaker, recloser, switch, fuse, transformer, …  
- `normal_status_*` / `status_*` — NF vs estado actual.  
- `is_no` / tie — chave normalmente aberta.  
- `loto` / tag — bloqueio.  
- Geo: `lon`/`lat` ou `geom` para «Ir para o Mapa».

### B.2 Classificação (`classify.js`)

- **primary:** backbone + equipamentos de tronco.  
- **secondary:** ramais CH→FU→TR e cargas.  
- **tie:** NA; parent→NA pode ser `trunk` para não orphanar; aresta entre alimentadores = `tie_open`.

### B.3 Layout (`layout.js`)

- Spine: percorrer só filhos primários (excluir ties do “próximo no tronco”).  
- Iterações suficientes para alimentadores longos (ex. ≥ 48).  
- Chips: um por grupo de ramal; clique expande stub lateral.

### B.4 Route (`route.js`)

- Sem markers de seta no tronco.  
- Sem diagonais longas para NA no default.  
- Condutores curtos e ortogonais para chips/stubs.

---

## C. Toolbar esperada (UX COI)

| Controlo | Comportamento |
|----------|----------------|
| Expandir / recolher ramais | Global secondary visibility |
| Mostrar chaves NA | Toggle ties sem poluir tronco |
| Chips por ramal | Expand local |
| Contadores | Primários vs secundários ocultos |

i18n: `frontend` + SQL `38_`/`40_` conforme projeto.

---

## D. Critérios de rejeição (gate visual)

Falhou se:

- [ ] Default mostra parede de transformadores  
- [ ] Há setas em todas as arestas  
- [ ] NA corta o tronco em diagonal  
- [ ] Spine para a meio (só até 1º RL)  
- [ ] Foco secundário não abre o ramal  
- [ ] Contadores ≠ realidade  
- [ ] Sem ligação mapa↔diagrama  

---

## E. Evoluções recomendadas (backlog de visualização)

1. Expand denso: **degraus** CH→FU→TR com gap claro entre ramais (evitar coluna única interminável).  
2. Halo + badge curto para **LOTO / aberto** no tronco (detalhe continua no tooltip).  
3. Colunas de **bay** para SE (barra + saídas) quando o foco for a subestação.  
4. Highlight de clientes críticos a jusante só no ramal expandido.  
5. Playwright screenshots (default / 1 chip / NA) para regressão visual.  
6. Modo estudo vs real (bi-temporal) com watermark — sem poluir o SLD real.
