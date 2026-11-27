#!/usr/bin/env python3
"""TabGis — Visual QA Unifilar Energia (host Python; PostGIS via docker exec).

Espelho operacional de visual_qa_sld.mjs para ambientes sem Node no PATH.
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
PNG = ROOT / "frontend/modules/primary-network-graph"
VIEW_CODE = os.environ.get("VIEW_CODE", "mv_dense_circuito_norte")
SKIP_DB = os.environ.get("SKIP_DB", "").lower() in ("1", "true", "yes")
MAX_PRIMARY_DEFAULT = int(os.environ.get("MAX_PRIMARY_DEFAULT", "35"))
MIN_SPINE = int(os.environ.get("MIN_SPINE", "6"))
MIN_SECONDARY_DENSE = int(os.environ.get("MIN_SECONDARY_DENSE", "40"))

failures: list[tuple[str, str]] = []
notes: list[str] = []


def fail(law: str, msg: str) -> None:
    failures.append((law, msg))


def ok(msg: str) -> None:
    notes.append(f"OK  {msg}")


def resolve_kind(symbol_code, type_code=None) -> str:
    raw = str(type_code or symbol_code or "").lower().strip()
    s = re.sub(r"[\s-]+", "_", raw)
    if s in ("substation", "source") or re.search(r"substation|source|eta|city.?gate|olt", s):
        return "source"
    if s in ("tie_switch_no", "tie") or re.search(r"tie|socorro", s):
        return "tie"
    if s == "recloser" or re.search(r"recloser|religador", s):
        return "recloser"
    if s == "breaker" or re.search(r"breaker|disjuntor|\bdj\b", s):
        return "breaker"
    if s == "fuse" or re.search(r"fuse|fusivel|fusível", s):
        return "fuse"
    if s in ("switch_nc", "switch", "disconnector") or re.search(
        r"switch|chave|seccion|isolat", s
    ):
        return "disconnector"
    if s == "transformer" or re.search(r"trafo|transformer|xfmr", s):
        return "transformer"
    if s == "feeder" or re.search(r"feeder|alimentador|bus", s):
        return "feeder"
    if s == "load" or re.search(r"load|consumer|carga|meter", s):
        return "load"
    return "device"


def is_always_primary(kind: str) -> bool:
    return kind in ("source", "feeder", "breaker", "recloser", "tie")


def is_always_secondary(kind: str) -> bool:
    return kind in ("fuse", "transformer", "load")


def build_topo(nodes, edges):
    by_id = {int(n["id"]): n for n in nodes}
    parent_map: dict[int, int] = {}
    children_map: dict[int, list[int]] = {}
    for e in edges:
        f, t = int(e["from_node_id"]), int(e["to_node_id"])
        if f not in by_id or t not in by_id:
            continue
        parent_map[t] = f
        children_map.setdefault(f, []).append(t)
    roots = [n for n in nodes if int(n["id"]) not in parent_map]
    return {
        "nodes": nodes,
        "edges": edges,
        "by_id": by_id,
        "parent_map": parent_map,
        "children_map": children_map,
        "roots": roots,
    }


def children_of(topo, nid):
    ids = topo["children_map"].get(int(nid), [])
    return [topo["by_id"][i] for i in ids if i in topo["by_id"]]


def is_primary(n, topo, memo: dict) -> bool:
    if not n:
        return False
    nid = int(n["id"])
    if nid in memo:
        return memo[nid]
    kind = resolve_kind(n.get("symbol_code"), n.get("equipment_type_code") or n.get("type_code"))
    props = n.get("props") or {}
    if isinstance(props, str):
        props = json.loads(props)
    branch_idx = props.get("branch_idx")
    branch_idx = int(branch_idx) if branch_idx is not None and branch_idx != "" else None
    if branch_idx is not None and branch_idx > 0:
        result = False
    elif is_always_primary(kind):
        result = True
    elif is_always_secondary(kind):
        result = False
    elif branch_idx == 0:
        result = True
    else:
        kids = children_of(topo, nid)
        if not kids:
            result = True
        else:

            def child_primary(c):
                ck = resolve_kind(c.get("symbol_code"), c.get("equipment_type_code"))
                if is_always_primary(ck):
                    return True
                if is_always_secondary(ck):
                    return False
                return is_primary(c, topo, memo)

            continues = any(child_primary(c) for c in kids)
            only_laterals = all(not is_primary(c, topo, memo) for c in kids)
            result = continues or only_laterals
    memo[nid] = result
    return result


def primary_children(topo, primary_node, memo):
    out = []
    for c in children_of(topo, primary_node["id"]):
        if resolve_kind(c.get("symbol_code"), c.get("equipment_type_code")) == "tie":
            continue
        if is_primary(c, topo, memo):
            out.append(c)
    return out


def primary_subtree_depth(n, topo, memo, guard: set) -> int:
    if not n:
        return 0
    nid = int(n["id"])
    if nid in guard:
        return 0
    guard.add(nid)
    kids = primary_children(topo, n, memo)
    if not kids:
        return 1
    return 1 + max(primary_subtree_depth(c, topo, memo, guard) for c in kids)


def pick_spine_continuation(pkids, topo, memo):
    if not pkids:
        return None
    if len(pkids) == 1:
        return pkids[0]

    def rank(n):
        k = resolve_kind(n.get("symbol_code"), n.get("equipment_type_code"))
        return {"recloser": 0, "breaker": 1, "disconnector": 2, "switch": 2, "feeder": 3}.get(
            k, 4
        )

    best = None
    best_depth = -1
    best_rank = 99
    for c in pkids:
        d = primary_subtree_depth(c, topo, memo, set())
        r = rank(c)
        if (
            d > best_depth
            or (d == best_depth and r < best_rank)
            or (d == best_depth and r == best_rank and best is not None and int(c["id"]) < int(best["id"]))
            or (d == best_depth and r == best_rank and best is None)
        ):
            best = c
            best_depth = d
            best_rank = r
    return best


def build_primary_spine(topo, memo):
    roots = [n for n in (topo["roots"] or topo["nodes"]) if is_primary(n, topo, memo)]
    root = roots[0] if roots else (topo["nodes"][0] if topo["nodes"] else None)
    if not root:
        return []
    spine = [root]
    tip = root
    for _ in range(48):
        pkids = primary_children(topo, tip, memo)
        nxt = pick_spine_continuation(pkids, topo, memo)
        if not nxt:
            break
        if any(int(n["id"]) == int(nxt["id"]) for n in spine):
            break
        spine.append(nxt)
        tip = nxt
    return spine


def check_static() -> None:
    for name in ("route.js", "layout.js", "render.js", "classify.js", "index.js"):
        p = PNG / name
        if not p.exists():
            fail("L8", f"Ficheiro em falta: {p.relative_to(ROOT)}")
    route = (PNG / "route.js").read_text(encoding="utf-8")
    if re.search(r"marker-end|markerEnd|url\(#arrow", route, re.I):
        fail("L4", "route.js ainda referencia markers/setas decorativas")
    else:
        ok("route.js sem marker-end / arrows")
    if re.search(r'marker:\s*["\']none["\']|sem setas', route, re.I):
        ok("route.js declara política sem setas")
    else:
        notes.append("WARN route.js: confirmar explicitamente marker none nos paths")
    if (PNG / "classify.js").exists():
        ok("classify.js presente")
    else:
        fail("L2", "classify.js ausente")
    layout = (PNG / "layout.js").read_text(encoding="utf-8")
    if re.search(r"chip|lateral|secondary|ramal", layout, re.I):
        ok("layout.js com chips/ramais")
    else:
        fail("L3", "layout.js sem chips/ramais")
    index = (PNG / "index.js").read_text(encoding="utf-8")
    if re.search(r"expand|showTies|lateral|secondary", index, re.I):
        ok("index.js com controlos de disclosure")
    else:
        fail("L3", "index.js sem controlos expand/ties")


def docker_psql(sql: str) -> str:
    r = subprocess.run(
        [
            "docker",
            "exec",
            "-i",
            "infra-db-1",
            "psql",
            "-U",
            "tabgis_admin",
            "-d",
            "tabgis_db",
            "-v",
            "ON_ERROR_STOP=1",
            "-t",
            "-A",
            "-c",
            sql,
        ],
        capture_output=True,
        text=True,
    )
    if r.returncode != 0:
        raise RuntimeError((r.stderr or r.stdout or "psql failed").strip())
    return (r.stdout or "").strip()


def load_view(code: str):
    safe = code.replace("'", "''")
    views = json.loads(
        docker_psql(
            "SELECT COALESCE(json_agg(row_to_json(t)), '[]'::json)::text FROM ("
            f" SELECT id, code, name FROM schematic.network_view WHERE code = '{safe}'"
            ") t;"
        )
        or "[]"
    )
    if not views:
        raise RuntimeError(f"Vista {code} não encontrada")
    vid = int(views[0]["id"])
    nodes = json.loads(
        docker_psql(
            "SELECT COALESCE(json_agg(row_to_json(t)), '[]'::json)::text FROM ("
            " SELECT n.id, n.seq_no, n.label, n.symbol_code, n.equipment_id, n.props,"
            " et.code AS equipment_type_code"
            " FROM schematic.view_node n"
            " LEFT JOIN gis.equipment e ON e.id = n.equipment_id"
            " LEFT JOIN ref.equipment_type et ON et.id = e.type_id"
            f" WHERE n.view_id = {vid} ORDER BY n.seq_no, n.id"
            ") t;"
        )
        or "[]"
    )
    edges = json.loads(
        docker_psql(
            "SELECT COALESCE(json_agg(row_to_json(t)), '[]'::json)::text FROM ("
            " SELECT id, from_node_id, to_node_id, edge_kind, label, props"
            f" FROM schematic.view_edge WHERE view_id = {vid} ORDER BY id"
            ") t;"
        )
        or "[]"
    )
    for n in nodes:
        if isinstance(n.get("props"), str):
            n["props"] = json.loads(n["props"])
        n["props"] = n.get("props") or {}
    return views[0], nodes, edges


def check_view(view, nodes, edges) -> None:
    ok(f"Vista {view['code']} (id={view['id']}): {len(nodes)} nós, {len(edges)} arestas")
    if len(nodes) < 20:
        fail("L3", f"Vista demasiado pequena ({len(nodes)} nós)")
    topo = build_topo(nodes, edges)
    memo: dict = {}
    primary = secondary = 0
    kinds: dict[str, int] = {}
    for n in nodes:
        k = resolve_kind(n.get("symbol_code"), n.get("equipment_type_code"))
        kinds[k] = kinds.get(k, 0) + 1
        if is_primary(n, topo, memo):
            primary += 1
        else:
            secondary += 1
    notes.append(f"    kinds: {json.dumps(kinds, ensure_ascii=False)}")
    notes.append(f"    primary={primary} secondary={secondary}")
    if primary > MAX_PRIMARY_DEFAULT:
        fail("L3", f"Primários {primary} > limiar {MAX_PRIMARY_DEFAULT}")
    else:
        ok(f"Primários {primary} ≤ {MAX_PRIMARY_DEFAULT}")
    if "dense" in str(view["code"]) and secondary < MIN_SECONDARY_DENSE:
        fail(
            "L2",
            f"Vista densa com só {secondary} secundários (esperado ≥ {MIN_SECONDARY_DENSE})",
        )
    elif secondary > 0:
        ok(f"Secundários {secondary} (ocultáveis no default)")
    spine = build_primary_spine(topo, memo)
    labels = " → ".join(str(n.get("label") or n.get("symbol_code") or n["id"]) for n in spine)
    notes.append(f"    spine({len(spine)}): {labels}")
    if len(spine) < MIN_SPINE:
        fail("L1", f"Spine demasiado curta ({len(spine)} < {MIN_SPINE})")
    else:
        ok(f"Spine com {len(spine)} nós (≥ {MIN_SPINE})")
    ties = [e for e in edges if str(e.get("edge_kind") or "") == "tie_open"]
    tie_nodes = [
        n
        for n in nodes
        if resolve_kind(n.get("symbol_code"), n.get("equipment_type_code")) == "tie"
    ]
    notes.append(f"    tie_open edges: {len(ties)}")
    if tie_nodes and not ties:
        notes.append("WARN nós tie sem arestas tie_open")
    elif tie_nodes:
        ok(f"{len(tie_nodes)} NA / {len(ties)} arestas tie_open")
    chip_est = 0
    for p in spine:
        for c in children_of(topo, p["id"]):
            if not is_primary(c, topo, memo):
                chip_est += 1
    notes.append(
        f"    estimate default glyphs≈{primary} + chips≈{chip_est} "
        f"(secundários {secondary} ocultos)"
    )
    if len(nodes) >= 80 and secondary < len(nodes) * 0.5:
        fail(
            "L3",
            f"Massa densa ({len(nodes)}) mas secondary ratio baixo "
            f"({secondary}/{len(nodes)})",
        )


def main() -> int:
    print("══ TabGis Energy SLD Visual QA (Python) ══")
    print(f"ROOT={ROOT}")
    print(f"VIEW_CODE={VIEW_CODE} SKIP_DB={SKIP_DB}")
    print()
    check_static()
    if not SKIP_DB:
        try:
            view, nodes, edges = load_view(VIEW_CODE)
            check_view(view, nodes, edges)
        except Exception as err:  # noqa: BLE001
            fail("L9", f"Falha leitura PostGIS (read-only): {err}")
            notes.append("Dica: SKIP_DB=1 para só testes estáticos")
    else:
        notes.append("SKIP_DB=1 — topologia da vista não avaliada")
    print("--- Notas ---")
    for n in notes:
        print(n)
    print()
    if failures:
        print("--- FAIL ---")
        for law, msg in failures:
            print(f"[{law}] {msg}")
        print(f"\nVeredicto: FAIL ({len(failures)} violações)")
        return 1
    print("Veredicto: PASS")
    print(
        """
### Recomendações de melhoria (próxima iteração)
Ver recommendations-backlog.md — pós-v3.8: reload API VIP live, bay multi-feeder
em mv_real_se_centro, CI Playwright harness.
"""
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
