# TabGis — Manual de Utilização (POC)

Manual orientado ao **operador / analista** na interface web.  
URL da POC (a partir do notebook na LAN): **`http://192.168.0.100:8088/`**  
(Não use `localhost` do portátil se o Docker corre no `homeserver`.)

Capturas de apoio: [`docs/assets/portfolio/`](../assets/portfolio/) · Arranque técnico: [`GETTING_STARTED.md`](./GETTING_STARTED.md)

---

## 1. Visão geral do ecrã

| Zona | Função |
| :--- | :--- |
| **Topbar** | Marca TabGis, **Início**, **Operação**, clima, **Busca**, **Camadas**, idioma, engrenagem (config) |
| **Mapa** | Leaflet — landbase RMSP, satélite, vias, rede, marcadores OMS/MWM |
| **Painel Operação** (após clicar Operação) | Guias OMS · MWM · DMS · IND · SMT · TOP · ESQ · TMP · AUD + detalhe CCC |

![Mapa inicial](../assets/portfolio/01-inicio-mapa.png)

---

## 2. Preparar a sessão (POC)

A POC não tem login real — usa **sessão simulada**:

1. Clique na **engrenagem** (canto superior direito).  
2. **Gerenciar utilizadores**.  
3. Em **Sessão simulada**, escolha um utilizador com privilégios OMS/MWM/ESQ (ex. administrador ou operador).  
4. Feche o diálogo e volte a **Operação** se necessário.

Sem sessão adequada, a grelha OMS pode aparecer vazia ou com mensagem de privilégio.

---

## 3. Mapa e Camadas

### 3.1 Abrir Camadas

1. Na topbar, abra **Camadas**.  
2. Active as camadas desejadas (interruptores).

### 3.2 Camadas recomendadas para demonstração

| Camada | Quando usar |
| :--- | :--- |
| **Satélite local (MBTiles)** | Fundo visual offline estável na POC |
| **Satélite online (Esri)** | Alternativa com Internet |
| **Vias** | Contexto viário OSM / landbase |
| **Segmentos lineares da rede** | Malha técnica `gis.network_span` |
| **Domínio** (Energia / Água / Gás / Telecom) | Filtrar a rede multi-utility |
| **Mapa de calor OMS** | Agregação de ordens com zoom afastado |
| **Municípios / Bairros** | Limites administrativos |

![Camadas abertas](../assets/portfolio/12-camadas-mapa.png)

![Satélite + rede](../assets/portfolio/13-mapa-camadas-satelite-rede.png)

![Zoom vias/rede](../assets/portfolio/14-mapa-zoom-rede-vias.png)

### 3.3 Busca

- **Município / bairro** nos selects da Busca.  
- **Endereço**: Nominatim (Internet) ou **Busca local** (PostGIS, sem Internet).

### 3.4 Início

O botão **casa / Início** recentra a vista capital / estado inicial do mapa.

---

## 4. Operação — abrir o Centro de Controlo

1. Clique **Operação** na topbar.  
2. O layout passa a **split**: painel esquerdo (guias) + mapa.  
3. Use o interruptor **«Foco no centro de controlo (~75%)»** para dar mais área à grelha.  
4. As guias (**OMS**, **MWM**, …) aparecem na topbar só com Operação aberta.

![Operação OMS](../assets/portfolio/02-operacao-oms.png)

---

## 5. OMS — Ordens de serviço

### 5.1 Grelha

- Subnav **Ordens** (activo por defeito).  
- Colunas: Mapa, Nº, Estado, Equipa, Alimentador, Início, Responsável, Resumo, ícones (reclamações / callback / prioridade), etc.  
- **Botão direito no cabeçalho** → mostrar/ocultar e priorizar colunas (gravado no browser).  
- Em ecrã estreito, só cabem as colunas de maior prioridade.

![Grelha de ordens](../assets/portfolio/15-oms-grelha-ordens-detalhe.png)

### 5.2 Filtros (multi-selecção)

| Filtro | Comportamento |
| :--- | :--- |
| **Org / Base / Estado / Tipo** | Dropdown com checkboxes — pode marcar vários |
| **Início ≥** | Data mínima do início da ordem |
| **Prioridade** | Intervalo numérico (de–até) |
| **Limpar** | Pede **confirmação** antes de limpar tudo |

![Barra de filtros](../assets/portfolio/16-oms-barra-filtros.png)

### 5.3 Seleccionar ordem e ir ao mapa

1. Clique numa **linha** da grelha → detalhe no painel CCC (e/ou folha).  
2. Clique **Mapa** na linha → o mapa centra no foco da OS; marcador **▲** com Nº (vermelho = interrupção, verde = com energia).  
3. Duplo-clique / **Folha** → modal completo (tarefas, reclamações, edição).

![Ordem seleccionada + mapa](../assets/portfolio/17-oms-ordem-seleccionada-mapa.png)

### 5.4 Chamadas

1. Subnav **Chamadas**.  
2. Lista reclamações ligadas a ordens (`work_order_complaint`).  
3. Acções: **Ir para o mapa** / **Folha** da ordem associada.

![Chamadas](../assets/portfolio/04-oms-chamadas.png)

---

## 6. MWM — Equipas

1. Guia **MWM**.  
2. Tabela de equipas (código, líder, skill, zona, estado).  
3. **Ir para** centra a última coordenada conhecida.  
4. Toggle **Ocultar/Exibir equipes em rota** controla rotas no mapa.  
5. Filtros multi-selecção: Org, Tipo, Estado, Zona, Skill.

![MWM](../assets/portfolio/05-mwm-equipas.png)

---

## 7. ESQ — Esquemático / Unifilar

1. Guia **ESQ**.  
2. Escolha **Setor** (multi-utility) e **Vista esquemática** (ex. circuito denso).  
3. Modos:  
   - **Unifilar** — escada didática  
   - **Ramos / Galhos** — tronco + derivações  
   - **Trilha** — caminho origem→destino  
4. Em cada nó: inspecionar estado SCADA / LOTO e **Ir para o Mapa**.  
5. No detalhe OMS, **Ver no Unifilar** abre a ESQ no activo da ordem (regra de ouro bidireccional).

![ESQ](../assets/portfolio/06-esq-unifilar.png)

Laboratório SLD avançado: `http://192.168.0.100:8088/sld-harness.html`

![SLD](../assets/portfolio/11-sld-harness.png)

---

## 8. TOP, TMP e AUD

| Guia | Utilização breve |
| :--- | :--- |
| **TOP** | Rede & topologia; filtro de domínio; desenhar segmento (se privilegiado) |
| **TMP** | Previsão Open-Meteo + radar; apoio a deslocamentos |
| **AUD** | Arquivo de linhas removidas + diário `events.event` |

---

## 9. Fluxos típicos (passo a passo)

### A) Triagem de interrupção

1. Operação → **OMS**.  
2. Filtrar Estado = Aberta / Em curso e Prioridade alta.  
3. Ordenar / escolher OS → **Mapa**.  
4. Abrir **Folha** → tarefas e reclamações.  
5. **Ver no Unifilar** (se equipamento ligado) → planear isolamento.

### B) Apoio a equipa de campo

1. **MWM** → localizar equipa.  
2. Confirmar rota 48 h no mapa.  
3. Cruzar com OS no OMS (equipa atribuída).

### C) Análise de rede

1. **Camadas** → satélite local + vias + segmentos de rede (domínio Energia).  
2. **TOP** ou **ESQ** conforme o nível de detalhe.  
3. Usar **Trilha** entre dois equipamentos.

---

## 10. Atalhos e boas práticas

- Prefira sempre a URL **`http://<IP-servidor>:8088/`** a partir do notebook.  
- Configure colunas OMS uma vez (botão direito no cabeçalho).  
- Antes de **Limpar** filtros, confirme o diálogo.  
- Feche painéis de Busca/Camadas clicando de novo no summary para não tapar o mapa.  
- Não reinicie Docker/DB sem autorização (ambiente partilhado) — ver `AGENTS.md`.

---

## 11. Problemas frequentes

| Sintoma | O que fazer |
| :--- | :--- |
| Mapa cinzento | Activar **Satélite local**; aguardar TileServer; verificar `:8081` |
| Grelha OMS vazia | Sessão simulada com privilégio `module.oms`; refresh Operação |
| Chamadas falham / 404 | API precisa de reload (`autorizo recreate da API`) |
| Sem «Ir para o mapa» | Ordem sem `focus_lat`/`focus_lng` |
| Unifilar vazio | Escolher vista com dados; equipamento com `equipment_id` na vista |

---

## 12. Documentação relacionada

| Doc | Conteúdo |
| :--- | :--- |
| [`GETTING_STARTED.md`](./GETTING_STARTED.md) | Clone, Docker, IP do servidor |
| [`PORTFOLIO_SHOWCASE.md`](./PORTFOLIO_SHOWCASE.md) | Propaganda / galeria |
| [`FRAMEWORK_DIAGRAMAS_UNIFILARES.md`](./FRAMEWORK_DIAGRAMAS_UNIFILARES.md) | Spec do unifilar |
| [`DEPLOY.md`](./DEPLOY.md) | Deploy e SQL |
| [`CONTEXT_STATE.md`](./CONTEXT_STATE.md) | Estado operacional actual |
