#!/usr/bin/env node
/**
 * TabGis — Visual QA do Unifilar Energia (SLD)
 * Skill: energy-unifilar-sld-specialist
 *
 * Valida:
 *  1) Anti-padrões estáticos no código (setas, diagonais forçadas)
 *  2) Classificação primário/secundário + spine na vista densa (PostGIS read-only)
 *
 * Uso:
 *   node .agents/skills/energy-unifilar-sld-specialist/scripts/visual_qa_sld.mjs
 *   VIEW_CODE=mv_dense_circuito_norte SKIP_DB=1 node .../visual_qa_sld.mjs
 *
 * Exit 0 = PASS; ≠0 = FAIL (com leis L* violadas).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../../../..");
const VIEW_CODE = process.env.VIEW_CODE || "mv_dense_circuito_norte";
const SKIP_DB = process.env.SKIP_DB === "1" || process.env.SKIP_DB === "true";
const MAX_PRIMARY_DEFAULT = Number(process.env.MAX_PRIMARY_DEFAULT || 35);
const MIN_SPINE = Number(process.env.MIN_SPINE || 6);
const MIN_SECONDARY_DENSE = Number(process.env.MIN_SECONDARY_DENSE || 40);

const PNG = path.join(ROOT, "frontend/modules/primary-network-graph");
const failures = [];
const notes = [];

function fail(law, msg) {
  failures.push({ law, msg });
}

function ok(msg) {
  notes.push(`OK  ${msg}`);
}

/* ---------- resolveKind + classify (espelho Node de classify.js / symbols.js) ---------- */

function resolveKind(symbolCode, typeCode) {
  const raw = String(typeCode || symbolCode || "").toLowerCase().trim();
  const s = raw.replace(/[\s-]+/g, "_");
  if (s === "substation" || s === "source" || /substation|source|eta|city.?gate|olt/.test(s))
    return "source";
  if (s === "tie_switch_no" || s === "tie" || /tie|socorro/.test(s)) return "tie";
  if (s === "recloser" || /recloser|religador/.test(s)) return "recloser";
  if (s === "breaker" || /breaker|disjuntor|\bdj\b/.test(s)) return "breaker";
  if (s === "fuse" || /fuse|fusivel|fusível/.test(s)) return "fuse";
  if (
    s === "switch_nc" ||
    s === "switch" ||
    s === "disconnector" ||
    /switch|chave|seccion|isolat/.test(s)
  )
    return "disconnector";
  if (s === "transformer" || /trafo|transformer|xfmr/.test(s)) return "transformer";
  if (s === "feeder" || /feeder|alimentador|bus/.test(s)) return "feeder";
  if (s === "load" || /load|consumer|carga|meter/.test(s)) return "load";
  return "device";
}

function isAlwaysPrimary(kind) {
  return (
    kind === "source" ||
    kind === "feeder" ||
    kind === "breaker" ||
    kind === "recloser" ||
    kind === "tie"
  );
}
function isAlwaysSecondary(kind) {
  return kind === "fuse" || kind === "transformer" || kind === "load";
}

function buildTopo(nodes, edges) {
  const byId = new Map(nodes.map((n) => [Number(n.id), n]));
  const parentMap = new Map();
  const childrenMap = new Map();
  for (const e of edges) {
    const f = Number(e.from_node_id);
    const t = Number(e.to_node_id);
    if (!byId.has(f) || !byId.has(t)) continue;
    parentMap.set(t, f);
    if (!childrenMap.has(f)) childrenMap.set(f, []);
    childrenMap.get(f).push(t);
  }
  const roots = nodes.filter((n) => !parentMap.has(Number(n.id)));
  return { nodes, edges, byId, parentMap, childrenMap, roots, focusNode: null };
}

function childrenOf(topo, id) {
  const ids = topo.childrenMap.get(Number(id)) || [];
  return ids.map((cid) => topo.byId.get(Number(cid))).filter(Boolean);
}

function isPrimary(n, topo, memo) {
  if (!n) return false;
  const id = Number(n.id);
  if (memo.has(id)) return memo.get(id);
  const kind = resolveKind(n.symbol_code, n.equipment_type_code || n.type_code);
  const props = n.props && typeof n.props === "object" ? n.props : {};
  const branchIdx =
    props.branch_idx != null && props.branch_idx !== "" ? Number(props.branch_idx) : null;
  let result;
  if (branchIdx != null && !Number.isNaN(branchIdx) && branchIdx > 0) {
    result = false;
  } else if (isAlwaysPrimary(kind)) {
    result = true;
  } else if (isAlwaysSecondary(kind)) {
    result = false;
  } else if (branchIdx === 0) {
    result = true;
  } else {
    const kids = childrenOf(topo, id);
    if (!kids.length) {
      result = true;
    } else {
      const continues = kids.some((c) => {
        const ck = resolveKind(c.symbol_code, c.equipment_type_code || c.type_code);
        if (isAlwaysPrimary(ck)) return true;
        if (isAlwaysSecondary(ck)) return false;
        return isPrimary(c, topo, memo);
      });
      const onlyLaterals = kids.every((c) => !isPrimary(c, topo, memo));
      result = continues || onlyLaterals;
    }
  }
  memo.set(id, result);
  return result;
}

function primaryChildren(topo, primaryNode, memo) {
  return childrenOf(topo, primaryNode.id).filter((c) => {
    if (resolveKind(c.symbol_code, c.equipment_type_code || c.type_code) === "tie") return false;
    return isPrimary(c, topo, memo);
  });
}

function buildPrimarySpine(topo, memo) {
  const roots = (topo.roots.length
    ? topo.roots
    : topo.nodes.filter((n) => !topo.parentMap.has(Number(n.id)))
  ).filter((n) => isPrimary(n, topo, memo));
  const root = roots[0] || topo.nodes[0];
  if (!root) return [];
  const spine = [root];
  let tip = root;
  for (let i = 0; i < 48; i += 1) {
    const pkids = primaryChildren(topo, tip, memo);
    if (pkids.length !== 1) break;
    spine.push(pkids[0]);
    tip = pkids[0];
  }
  return spine;
}

/* ---------- 1) Static source checks ---------- */

function checkStaticSources() {
  const files = ["route.js", "layout.js", "render.js", "classify.js", "index.js"].map((f) =>
    path.join(PNG, f)
  );
  for (const f of files) {
    if (!fs.existsSync(f)) {
      fail("L8", `Ficheiro em falta: ${path.relative(ROOT, f)}`);
      continue;
    }
  }
  const routeSrc = fs.readFileSync(path.join(PNG, "route.js"), "utf8");
  if (/marker-end|markerEnd|url\(#arrow/i.test(routeSrc)) {
    fail("L4", "route.js ainda referencia markers/setas decorativas");
  } else {
    ok("route.js sem marker-end / arrows");
  }
  if (!/marker:\s*["']none["']|sem setas/i.test(routeSrc)) {
    notes.push("WARN route.js: confirmar explicitamente marker none nos paths");
  } else {
    ok("route.js declara política sem setas");
  }
  if (!fs.existsSync(path.join(PNG, "classify.js"))) {
    fail("L2", "classify.js ausente — progressive disclosure quebrada");
  } else {
    ok("classify.js presente");
  }
  const layoutSrc = fs.readFileSync(path.join(PNG, "layout.js"), "utf8");
  if (!/chip|lateral|secondary|ramal/i.test(layoutSrc)) {
    fail("L3", "layout.js sem indícios de chips/ramais (progressive disclosure)");
  } else {
    ok("layout.js com chips/ramais");
  }
  const indexSrc = fs.readFileSync(path.join(PNG, "index.js"), "utf8");
  if (!/expand|showTies|lateral|secondary/i.test(indexSrc)) {
    fail("L3", "index.js sem controlos expand/ties");
  } else {
    ok("index.js com controlos de disclosure");
  }
}

/* ---------- 2) DB read-only via docker ---------- */

function dockerPsqlJson(sql) {
  const cmd = [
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
  ];
  const r = spawnSync("docker", cmd, { encoding: "utf8", maxBuffer: 20 * 1024 * 1024 });
  if (r.status !== 0) {
    throw new Error((r.stderr || r.stdout || "docker psql failed").trim());
  }
  return (r.stdout || "").trim();
}

function loadViewFromDb(code) {
  const meta = dockerPsqlJson(
    `SELECT COALESCE(json_agg(row_to_json(t)), '[]'::json)::text FROM (
       SELECT id, code, name FROM schematic.network_view WHERE code = '${code.replace(/'/g, "''")}'
     ) t;`
  );
  const views = JSON.parse(meta || "[]");
  if (!views.length) throw new Error(`Vista ${code} não encontrada`);
  const viewId = views[0].id;
  const nodesRaw = dockerPsqlJson(
    `SELECT COALESCE(json_agg(row_to_json(t) ORDER BY seq_no, id), '[]'::json)::text FROM (
       SELECT n.id, n.seq_no, n.label, n.symbol_code, n.equipment_id, n.props,
              et.code AS equipment_type_code
       FROM schematic.view_node n
       LEFT JOIN gis.equipment e ON e.id = n.equipment_id
       LEFT JOIN ref.equipment_type et ON et.id = e.type_id
       WHERE n.view_id = ${Number(viewId)}
     ) t;`
  );
  const edgesRaw = dockerPsqlJson(
    `SELECT COALESCE(json_agg(row_to_json(t) ORDER BY id), '[]'::json)::text FROM (
       SELECT id, from_node_id, to_node_id, edge_kind, label, props
       FROM schematic.view_edge WHERE view_id = ${Number(viewId)}
     ) t;`
  );
  const nodes = JSON.parse(nodesRaw || "[]").map((n) => ({
    ...n,
    props: typeof n.props === "string" ? JSON.parse(n.props) : n.props || {},
  }));
  const edges = JSON.parse(edgesRaw || "[]");
  return { view: views[0], nodes, edges };
}

function checkViewTopology(data) {
  const { view, nodes, edges } = data;
  ok(`Vista ${view.code} (id=${view.id}): ${nodes.length} nós, ${edges.length} arestas`);
  if (nodes.length < 20) {
    fail("L3", `Vista demasiado pequena para stress denso (${nodes.length} nós)`);
  }
  const topo = buildTopo(nodes, edges);
  const memo = new Map();
  let primary = 0;
  let secondary = 0;
  const kindCounts = {};
  for (const n of nodes) {
    const k = resolveKind(n.symbol_code, n.equipment_type_code);
    kindCounts[k] = (kindCounts[k] || 0) + 1;
    if (isPrimary(n, topo, memo)) primary += 1;
    else secondary += 1;
  }
  notes.push(`    kinds: ${JSON.stringify(kindCounts)}`);
  notes.push(`    primary=${primary} secondary=${secondary}`);

  if (primary > MAX_PRIMARY_DEFAULT) {
    fail(
      "L3",
      `Primários ${primary} > limiar ${MAX_PRIMARY_DEFAULT} (default SLD ficaria poluído)`
    );
  } else {
    ok(`Primários ${primary} ≤ ${MAX_PRIMARY_DEFAULT}`);
  }
  if (String(view.code).includes("dense") && secondary < MIN_SECONDARY_DENSE) {
    fail(
      "L2",
      `Vista densa com só ${secondary} secundários (esperado ≥ ${MIN_SECONDARY_DENSE}) — classify/branch_idx?`
    );
  } else if (secondary > 0) {
    ok(`Secundários ${secondary} (ocultáveis no default)`);
  }

  const spine = buildPrimarySpine(topo, memo);
  notes.push(
    `    spine(${spine.length}): ${spine
      .map((n) => n.label || n.symbol_code || n.id)
      .join(" → ")}`
  );
  if (spine.length < MIN_SPINE) {
    fail("L1", `Spine demasiado curta (${spine.length} < ${MIN_SPINE}) — tronco cortado?`);
  } else {
    ok(`Spine com ${spine.length} nós (≥ ${MIN_SPINE})`);
  }
  const rootKind = spine[0]
    ? resolveKind(spine[0].symbol_code, spine[0].equipment_type_code)
    : null;
  if (rootKind && rootKind !== "source" && rootKind !== "feeder") {
    notes.push(`WARN spine não começa em source/feeder (começa em ${rootKind})`);
  }

  const ties = edges.filter((e) => String(e.edge_kind || "") === "tie_open");
  notes.push(`    tie_open edges: ${ties.length}`);
  // Parent→NA como trunk é OK; só falha se NÃO houver classificação de ties e a vista densa tem NA
  const tieNodes = nodes.filter(
    (n) => resolveKind(n.symbol_code, n.equipment_type_code) === "tie"
  );
  if (tieNodes.length && ties.length === 0) {
    notes.push(
      "WARN há nós tie sem arestas tie_open (socorro pode estar só como trunk parent→NA)"
    );
  } else if (tieNodes.length) {
    ok(`${tieNodes.length} NA / ${ties.length} arestas tie_open`);
  }

  // Default visible estimate = primary + chips (1 per lateral group under spine)
  let chipEstimate = 0;
  for (const p of spine) {
    for (const c of childrenOf(topo, p.id)) {
      if (!isPrimary(c, topo, memo)) chipEstimate += 1;
    }
  }
  const defaultVisibleEstimate = primary + Math.min(chipEstimate, primary);
  notes.push(
    `    estimate default glyphs≈${primary} + chips≈${chipEstimate} (secundários ${secondary} ocultos)`
  );
  if (nodes.length >= 80 && secondary < nodes.length * 0.5) {
    fail(
      "L3",
      `Massa densa (${nodes.length}) mas secondary ratio baixo (${secondary}/${nodes.length})`
    );
  }
  if (defaultVisibleEstimate > 50 && secondary > 30) {
    // soft: primary alone already counted; chips are not full glyphs
    notes.push("INFO default deve mostrar tronco+chips, não todos os secundários");
  }
}

/* ---------- main ---------- */

function main() {
  console.log("══ TabGis Energy SLD Visual QA ══");
  console.log(`ROOT=${ROOT}`);
  console.log(`VIEW_CODE=${VIEW_CODE} SKIP_DB=${SKIP_DB}`);
  console.log("");

  checkStaticSources();

  if (!SKIP_DB) {
    try {
      const data = loadViewFromDb(VIEW_CODE);
      checkViewTopology(data);
    } catch (err) {
      fail("L9", `Falha leitura PostGIS (read-only): ${err.message}`);
      notes.push("Dica: SKIP_DB=1 para só testes estáticos; ou verificar container infra-db-1");
    }
  } else {
    notes.push("SKIP_DB=1 — topologia da vista não avaliada");
  }

  console.log("--- Notas ---");
  for (const n of notes) console.log(n);
  console.log("");
  if (failures.length) {
    console.log("--- FAIL ---");
    for (const f of failures) console.log(`[${f.law}] ${f.msg}`);
    console.log(`\nVeredicto: FAIL (${failures.length} violações)`);
    process.exit(1);
  }
  console.log("Veredicto: PASS");
  console.log(`
### Recomendações de melhoria (próxima iteração)
1. **[P1]** Rodar checklist manual visual-qa-checklist.md no browser (expand 1 chip + NA toggle).
2. **[P1]** Se spine bifurcar (pkids.length>1), escolher filho com maior profundidade eléctrica.
3. **[P2]** Exportar screenshot automático via Playwright no e2e/specs quando CI estiver estável.
`);
  process.exit(0);
}

main();
