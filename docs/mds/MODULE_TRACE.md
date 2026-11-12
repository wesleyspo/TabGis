# Módulo Trace (Trilha) — TabGis

> Motor independente de **caminho com dependência e precedência** para redes técnicas.
> Consumido pela aba ESQ e reutilizável por OMS, BOTs e (futuro) suporte à decisão com Ollama.

## Ideia

O esquemático clássico (unifilar sequencial) mostra uma vista estática. A **Trilha** mostra o
**contrato operacional** entre dois pontos da rede:

- **Origem → destino** via hierarquia `gis.equipment.parent_equipment_id`
- **Todas as chaves** (`keys`) no caminho
- Em cada hop: **equipamento**, **pai** (predecessor na trilha) e **filho** (sucessor)
- **Precedência** numerada (1…n) e lista `dependencies` (`equipment_id` depende de `depends_on_id`)

Isto permite isolar impacto, planear manobras e alimentar IA/BOTs com um grafo explícito —
não apenas um desenho.

## API

### `GET /api/trace/path?from=&to=`

Privilégio: `module.esq`

| Query | Tipo | Descrição |
|-------|------|-----------|
| `from` | int | Equipamento origem (`gis.equipment.id`) |
| `to` | int | Equipamento destino |

Resposta (sucesso, alcançável):

```json
{
  "module": "trace",
  "version": 1,
  "from_id": 1,
  "to_id": 406,
  "reachable": true,
  "lca_id": 1,
  "direction": "downstream",
  "keys": [1, 2, 406],
  "hops": [
    {
      "precedence": 1,
      "equipment_id": 1,
      "parent_id": null,
      "child_id": 2,
      "network_parent_id": null,
      "role": "origin",
      "label": "…",
      "type_code": "substation",
      "lat": -23.55,
      "lng": -46.63
    }
  ],
  "edges": [{ "precedence": 1, "from_id": 1, "to_id": 2, "kind": "feeds" }],
  "dependencies": [
    {
      "precedence": 1,
      "equipment_id": 2,
      "depends_on_id": 1,
      "relation": "network_feed"
    }
  ]
}
```

`direction`: `downstream` | `upstream` | `up_then_down` | `identity` | `none`

Se `reachable: false`, `reason` pode ser `equipment_not_found` ou `disconnected_trees`.

### Algoritmo

1. Subir de `from` e de `to` até à raiz (`parent_equipment_id`).
2. Encontrar o **LCA** (ancestral comum mais baixo).
3. Caminho = subir `from → LCA` + descer `LCA → to`.
4. Materializar hops com `parent_id`/`child_id` na trilha (não só na árvore GIS).

Código puro: `backend/lib/trace/buildDependencyPath.js` (testes unitários).

## UI (ESQ)

Modo **Trilha**: seleccionar origem e destino (equipamentos ligados à vista); spine conectada
com precedência, chaves pai/filho e «Ir para o mapa» por hop. O modo **Unifilar** mantém a
vista estática/sequencial (regra de ouro do esquemático).

## Relação com outros artefactos

| Artefacto | Papel |
|-----------|--------|
| `gis.equipment.parent_equipment_id` | Grafo de feed (fonte da verdade) |
| `/api/schematic/views*` | Vistas unifilares + ligação GIS |
| `/api/schematic/hierarchy` | Árvore + caminho à fonte (complementar) |
| `/api/trace/path` | Contrato origem→destino (este módulo) |

## Evolução prevista

- Rastreio por topologia linear (`topology.span`) quando o grafo de feed não basta
- Export da trilha para OMS (impacto de isolamento)
- Entrada para BOTs / Ollama: «quais chaves abrir entre A e B?»
