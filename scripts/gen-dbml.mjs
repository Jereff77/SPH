#!/usr/bin/env node
/**
 * gen-dbml.mjs — Genera la documentación DBML de la base de datos desde el
 * catálogo real extraído de Postgres (via MCP → base-conocimiento/bd/catalogo/).
 * Adaptado de la skill `diagrama-bd` (assets/gen-dbml.mjs) a la estructura de ERP SPH (version2/).
 *
 * ⛔ El .dbml NUNCA se edita a mano: se regenera con este script.
 *    Las notas de negocio viven en la BD (COMMENT ON) y fluyen al regenerar.
 *
 * Entradas:
 *   base-conocimiento/bd/catalogo/{tablas,columnas-*,constraints,fks,indices,comentarios-columnas,enums,vistas-dependencias}.json
 *   scripts/dbml-grupos.config.json   (mapa declarativo tabla/prefijo → grupo)
 *     Campos opcionales del config: proyectoId, stubAuthUsers { incluir, nota }.
 *
 * Salidas (NO toca bd/kvas.* — diagrama manual de KVAs, aparte):
 *   base-conocimiento/bd/esquema.dbml            (global, con TableGroups)
 *   base-conocimiento/bd/por-grupo/<slug>.dbml   (uno por grupo, con stubs externos)
 *   base-conocimiento/modulos/base-datos.md      (solo el bloque entre marcadores BD:GENERADO)
 *
 * Uso:  node scripts/gen-dbml.mjs [--svg]
 *   --svg  además renderiza SVGs con dbml-renderer (npx) en bd/diagramas/
 *
 * Diferencias respecto al asset de la skill (aprendidas en esta primera corrida, 2026-11-26):
 *  - Raíz = version2/ (el script vive en version2/scripts/) y KB = version2/base-conocimiento/.
 *  - Columnas: un `~~` dentro de un default (operador ILIKE `~~*`) partía la columna → se recompone.
 *  - FKs con `ON UPDATE CASCADE` (antes de ON DELETE) no parseaban → regex tolerante; FKs idénticas duplicadas se deduplican.
 *  - Vistas materializadas (relkind m) se tratan como vistas.
 *  - Bloque del md COMPACTO (PK + FKs + una línea por objeto; el detalle completo vive en bd/esquema.dbml)
 *    porque el asistente de soporte carga TODO modulos/*.md en su prompt.
 *  - Vistas: «lee de» sale de bd/catalogo/vistas-dependencias.json (pg_depend/pg_rewrite).
 *
 * Extracción del catálogo (MCP execute_sql, SOLO SELECT): las consultas de la skill `diagrama-bd` §3, con una
 * diferencia — `tablas`, `columnas-*` y `comentarios-columnas` usan relkind IN ('r','v','m','p') (para incluir
 * las 2 vistas materializadas) — más esta consulta de dependencias de vistas → bd/catalogo/vistas-dependencias.json
 * (guardar el array [{vista, deps}] tal cual):
 *
 *   SELECT v.relname AS vista, string_agg(DISTINCT CASE WHEN tn.nspname='public' THEN t.relname
 *            ELSE tn.nspname||'.'||t.relname END, ',' ORDER BY CASE WHEN tn.nspname='public' THEN t.relname
 *            ELSE tn.nspname||'.'||t.relname END) AS deps
 *   FROM pg_class v JOIN pg_namespace vn ON vn.oid=v.relnamespace AND vn.nspname='public'
 *   JOIN pg_rewrite r ON r.ev_class=v.oid
 *   JOIN pg_depend d ON d.objid=r.oid AND d.classid='pg_rewrite'::regclass AND d.refclassid='pg_class'::regclass
 *   JOIN pg_class t ON t.oid=d.refobjid AND t.oid<>v.oid AND t.relkind IN ('r','v','m','p')
 *   JOIN pg_namespace tn ON tn.oid=t.relnamespace
 *   WHERE v.relkind IN ('v','m') GROUP BY v.relname ORDER BY 1;
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'); // version2/
const KB = path.join(ROOT, 'base-conocimiento');
const CAT = path.join(KB, 'bd', 'catalogo');
const OUT = path.join(KB, 'bd');
const CONFIG = JSON.parse(readFileSync(path.join(ROOT, 'scripts', 'dbml-grupos.config.json'), 'utf8'));
const WANT_SVG = process.argv.includes('--svg');

// ---------- 1. Cargar catálogo ----------
const j = (f) => JSON.parse(readFileSync(path.join(CAT, f), 'utf8'));
const tablas = j('tablas.json'); // [{t,k,rls,com}]
const columnasRaw = readdirSync(CAT).filter((f) => f.startsWith('columnas-')).sort()
  .flatMap((f) => j(f)); // [{t,cols}]
const constraints = j('constraints.json'); // [{t,ct,def}]
const fks = j('fks.json'); // [{t,def}]
const indicesRaw = j('indices.json'); // [{idx}]
const colComments = j('comentarios-columnas.json'); // [{t,col,com}]
const enums = j('enums.json'); // [{enum_name,labels}]
const vistasDeps = existsSync(path.join(CAT, 'vistas-dependencias.json')) ? j('vistas-dependencias.json') : []; // [{vista,deps}]
const enumNames = new Set(enums.map((e) => e.enum_name));
const depsDeVista = new Map(vistasDeps.map((v) => [v.vista, v.deps.split(',')]));

// regclass/constraintdef citan identificadores camelCase ("catUsers") — des-comillar
const unq = (s) => s.replace(/^"(.+)"$/, '$1');

// ---------- 2. Parsear catálogo a modelo ----------
const model = new Map(); // t -> { kind, rls, com, isView, cols, pk, uniques, indexes, fks }
for (const t of tablas) {
  model.set(t.t, { kind: t.k, rls: t.rls, com: t.com || '', isView: t.k === 'v' || t.k === 'm', cols: [], pk: [], uniques: [], indexes: [], fks: [] });
}
/**
 * Las columnas vienen como "name|type|notnull|default" unidas por `~~`. Un default puede contener
 * `~~` (operador ILIKE `~~*`) o saltos de línea: un fragmento que no tiene forma de columna
 * (name|type|0/1|…) se pega al default de la columna anterior.
 */
const COL_RE = /^[^|]+\|[^|]+\|[01]\|/;
function parseColumnas(cols) {
  const out = [];
  for (const frag of cols.split('~~')) {
    if (COL_RE.test(frag) || out.length === 0) {
      const parts = frag.split('|');
      out.push({ name: parts[0], type: parts[1], notNull: parts[2] === '1', def: parts.slice(3).join('|') });
    } else {
      out[out.length - 1].def += '~~' + frag;
    }
  }
  return out;
}
for (const { t, cols } of columnasRaw) {
  const m = model.get(t);
  if (!m) continue;
  m.cols = parseColumnas(cols);
}
const parseCols = (s) => s.split(',').map((x) => x.trim().replace(/^"|"$/g, ''));
for (const { t, ct, def } of constraints) {
  const m = model.get(unq(t));
  if (!m) continue;
  const inner = def.match(/\(([^)]*)\)\s*$/)?.[1];
  if (!inner) continue;
  if (ct === 'p') m.pk = parseCols(inner);
  else {
    const u = parseCols(inner);
    // dedup (el catálogo puede traer el mismo UNIQUE dos veces por migraciones históricas)
    if (!m.uniques.some((x) => x.join() === u.join())) m.uniques.push(u);
  }
}
// FOREIGN KEY (col) REFERENCES tabla(col) [ON UPDATE ..] [ON DELETE ..] [DEFERRABLE ..]
const FK_RE = /FOREIGN KEY \(([^)]+)\) REFERENCES ([\w.]+)\(([^)]+)\)(.*)$/;
let fkSinParsear = 0;
for (const { t, def } of fks) {
  const m = model.get(unq(t));
  const g = def.replace(/"/g, '').match(FK_RE);
  if (!m || !g) { fkSinParsear++; continue; }
  const ref = g[2] === 'auth.users' ? 'auth_users' : g[2];
  const onDelete = (g[4].match(/ON DELETE (CASCADE|SET NULL|SET DEFAULT|RESTRICT|NO ACTION)/)?.[1] || '').toLowerCase();
  const fk = { col: g[1].trim(), refTable: ref, refCol: g[3].trim(), onDelete };
  // dedup: el catálogo trae FKs idénticas duplicadas (migraciones históricas)
  if (m.fks.some((x) => x.col === fk.col && x.refTable === fk.refTable && x.refCol === fk.refCol)) continue;
  m.fks.push(fk);
}
if (fkSinParsear) console.warn(`⚠ ${fkSinParsear} FKs no se pudieron parsear`);
// índices: recortar WITH/WHERE, extraer método y columnas top-level
function splitTop(s) {
  const out = []; let depth = 0, cur = '';
  for (const ch of s) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) { out.push(cur.trim()); cur = ''; } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
const seenIdx = new Set();
for (const { idx } of indicesRaw) {
  const bar = idx.indexOf('|');
  const t = idx.slice(0, bar); let def = idx.slice(bar + 1);
  const m = model.get(t);
  if (!m) continue;
  const partial = / WHERE /.test(def);
  def = def.replace(/ WITH \(.*$/, '').replace(/ WHERE .*$/, '');
  const g = def.match(/CREATE (UNIQUE )?INDEX (\S+) ON \S+ USING (\w+) \((.*)\)\s*$/);
  if (!g) continue;
  const cols = splitTop(g[4]).map((c) => c.replace(/ (DESC|ASC)$/i, '').trim().replace(/^"(.+)"$/, '$1'));
  const key = cols.join('|') + (g[1] ? 'u' : '');
  if (seenIdx.has(t + '::' + key)) continue; // dedup índices idénticos duplicados
  seenIdx.add(t + '::' + key);
  m.indexes.push({ name: g[2], unique: !!g[1], method: g[3], cols, partial });
}
const colCommentMap = new Map(colComments.map((c) => [`${c.t}.${c.col}`, c.com]));

// stub de auth.users (configurable por proyecto vía CONFIG.stubAuthUsers)
if (CONFIG.stubAuthUsers?.incluir !== false) {
  model.set('auth_users', {
    kind: 'r', rls: false,
    com: CONFIG.stubAuthUsers?.nota || 'STUB de auth.users (esquema auth de Supabase): identidad real de login. No es una tabla del esquema public.',
    isView: false, cols: [{ name: 'id', type: 'uuid', notNull: true, def: '' }], pk: ['id'], uniques: [], indexes: [], fks: [], isStub: true,
  });
}

// ---------- 3. Asignar grupos ----------
const grupos = CONFIG.grupos.map((g) => ({ ...g, tablasDelGrupo: [] }));
const porTabla = new Map(); // t -> grupo
const explicit = new Map();
for (const g of grupos) for (const t of g.tablas || []) explicit.set(t, g);
const prefijos = grupos.flatMap((g) => (g.prefijos || []).map((p) => ({ p, g }))).sort((a, b) => b.p.length - a.p.length);
for (const t of model.keys()) {
  let g = explicit.get(t) || prefijos.find(({ p }) => t.startsWith(p))?.g;
  if (!g) { g = grupos.find((x) => x.slug === CONFIG.fallback.slug) || { ...CONFIG.fallback, tablasDelGrupo: [] }; if (!grupos.includes(g)) grupos.push(g); }
  g.tablasDelGrupo.push(t);
  porTabla.set(t, g);
}
for (const g of grupos) g.tablasDelGrupo.sort();
// tablas/vistas declaradas en el config que ya no existen en el catálogo (aviso: config desfasado)
for (const [t] of explicit) if (!model.has(t)) console.warn(`⚠ el config nombra «${t}» pero no existe en el catálogo`);

// ---------- 4. Emitir DBML ----------
const Q = (s) => `"${s}"`;
const oneLine = (s) => s.replace(/\s*\n\s*/g, ' ');
const noteEsc = (s) => oneLine(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
function normType(raw) {
  let t = raw.replace(/^"(.+)"$/, '$1');
  if (enumNames.has(t)) return Q(t);
  t = t.replace('timestamp with time zone', 'timestamptz')
    .replace('timestamp without time zone', 'timestamp')
    .replace(/character varying(\(\d+\))?/, (_, p) => `varchar${p || ''}`);
  return /[ ]/.test(t) ? Q(t) : t;
}
function defSetting(rawDef) {
  if (!rawDef) return null;
  const def = oneLine(rawDef);
  if (def.startsWith('nextval(')) return 'increment';
  // detectar truncados (paréntesis sin cerrar por el left(...,50) de la extracción)
  const open = (def.match(/\(/g) || []).length, close = (def.match(/\)/g) || []).length;
  if (open !== close) return null;
  if (/^\d+(\.\d+)?$/.test(def)) return `default: ${def}`;
  if (def === 'true' || def === 'false') return `default: ${def}`;
  const lit = def.match(/^'(.*)'::[\w" \[\]]+$/);
  if (lit) return lit[1].includes('{') ? `default: \`'${lit[1]}'\`` : `default: '${lit[1].replace(/'/g, "\\'")}'`;
  if (def.includes('`')) return null;
  return `default: \`${def}\``; // now(), gen_random_uuid(), auth.uid(), expresiones
}
function tableDbml(t, { forGroup = null } = {}) {
  const m = model.get(t);
  const lines = [];
  const noteParts = [];
  if (m.isStub) noteParts.push(m.com);
  else {
    if (m.com) noteParts.push(m.com);
    if (m.isView) noteParts.push(m.kind === 'm' ? 'VISTA MATERIALIZADA de solo lectura.' : 'VISTA (view) de solo lectura.');
    noteParts.push(m.rls ? 'RLS: habilitado.' : 'RLS: NO habilitado.');
    if (forGroup && porTabla.get(t) !== forGroup) noteParts.push(`Tabla de otro grupo (${porTabla.get(t)?.nombre ?? 'externo'}) — se muestra como referencia.`);
  }
  lines.push(`Table ${Q(t)} [note: '${noteEsc(noteParts.join(' '))}'] {`);
  const isExternal = forGroup && porTabla.get(t) !== forGroup && !m.isStub;
  const cols = isExternal ? m.cols.filter((c) => m.pk.includes(c.name)) : m.cols;
  for (const c of cols) {
    const settings = [];
    if (m.pk.length === 1 && m.pk[0] === c.name) settings.push('pk');
    if (c.notNull && !settings.includes('pk')) settings.push('not null');
    if (m.uniques.some((u) => u.length === 1 && u[0] === c.name)) settings.push('unique');
    const d = defSetting(c.def);
    if (d === 'increment') settings.push('increment');
    else if (d) settings.push(d);
    const com = colCommentMap.get(`${t}.${c.name}`);
    if (com) settings.push(`note: '${noteEsc(com)}'`);
    lines.push(`  ${Q(c.name)} ${normType(c.type)}${settings.length ? ` [${settings.join(', ')}]` : ''}`);
  }
  const idxLines = [];
  if (m.pk.length > 1) idxLines.push(`    (${m.pk.map(Q).join(', ')}) [pk]`);
  for (const u of m.uniques.filter((u) => u.length > 1)) idxLines.push(`    (${u.map(Q).join(', ')}) [unique]`);
  if (!isExternal) {
    for (const ix of m.indexes) {
      const icols = ix.cols.map((c) => (/[ ()]/.test(c) ? `\`${c}\`` : Q(c)));
      const settings = [`name: '${ix.name}'`];
      if (ix.unique) settings.push('unique');
      if (ix.method !== 'btree') settings.push(`type: ${ix.method === 'brin' || ix.method === 'hnsw' ? `'${ix.method}'` : ix.method}`);
      idxLines.push(`    ${icols.length > 1 ? `(${icols.join(', ')})` : icols[0]} [${settings.join(', ')}]`);
    }
  }
  if (idxLines.length) lines.push('', '  indexes {', ...idxLines, '  }');
  lines.push('}');
  return lines.join('\n');
}
function refsDbml(tables, onlyFrom = null) {
  const set = new Set(tables);
  const out = [];
  for (const t of onlyFrom ?? tables) {
    const m = model.get(t);
    if (!m) continue;
    for (const fk of m.fks) {
      if (!set.has(fk.refTable)) continue;
      const del = fk.onDelete && fk.onDelete !== 'no action' ? ` [delete: ${fk.onDelete}]` : '';
      out.push(`Ref: ${Q(t)}.${Q(fk.col)} > ${Q(fk.refTable)}.${Q(fk.refCol)}${del}`);
    }
  }
  return out;
}

// enums (comunes a global y por-grupo que los usen)
const enumsDbml = enums.map((e) => `Enum ${Q(e.enum_name)} {\n${e.labels.split(',').map((l) => `  ${Q(l)}`).join('\n')}\n}`).join('\n\n');

// ---- 4a. Global ----
const allTables = [...model.keys()].sort();
let global = `// ============================================================\n// ${CONFIG.proyecto}\n// GENERADO por scripts/gen-dbml.mjs — NO EDITAR A MANO.\n// Fuente: catálogo real de Postgres (bd/catalogo/). Notas = COMMENT ON de la BD.\n// ============================================================\n\nProject ${CONFIG.proyectoId || 'proyecto'} {\n  database_type: 'PostgreSQL'\n  Note: '${noteEsc(CONFIG.notaProyecto)}'\n}\n\n${enumsDbml ? enumsDbml + '\n\n' : ''}`;
global += allTables.map((t) => tableDbml(t)).join('\n\n') + '\n\n';
global += refsDbml(allTables).join('\n') + '\n\n';
for (const g of grupos.filter((g) => g.tablasDelGrupo.length)) {
  // Nombre del TableGroup sin espacios: dbml-renderer no escapa el label al generar dot (Graphviz).
  const gname = g.slug.replace(/-/g, '_');
  global += `// ${g.nombre}: ${oneLine(g.descripcion)}\nTableGroup ${gname} [color: ${g.color}] {\n${g.tablasDelGrupo.map((t) => `  ${Q(t)}`).join('\n')}\n}\n\n`;
}
mkdirSync(OUT, { recursive: true });
writeFileSync(path.join(OUT, 'esquema.dbml'), global, 'utf8');

// ---- 4b. Por grupo (tablas del grupo + stubs de tablas externas referenciadas) ----
const PG = path.join(OUT, 'por-grupo');
mkdirSync(PG, { recursive: true });
const groupFiles = [];
for (const g of grupos.filter((g) => g.tablasDelGrupo.length && g.slug !== 'supabase-auth')) {
  const externas = new Set();
  for (const t of g.tablasDelGrupo) for (const fk of model.get(t).fks) {
    if (!g.tablasDelGrupo.includes(fk.refTable) && model.has(fk.refTable)) externas.add(fk.refTable);
  }
  const tables = [...g.tablasDelGrupo, ...externas];
  const usesEnum = tables.some((t) => model.get(t).cols.some((c) => enumNames.has(c.type.replace(/^"(.+)"$/, '$1'))));
  let out = `// Grupo: ${g.nombre}\n// ${oneLine(g.descripcion)}\n// GENERADO — NO EDITAR A MANO. Tablas externas aparecen solo con su PK (referencia).\n\n`;
  if (usesEnum) out += enumsDbml + '\n\n';
  out += g.tablasDelGrupo.map((t) => tableDbml(t)).join('\n\n') + '\n\n';
  out += [...externas].sort().map((t) => tableDbml(t, { forGroup: g })).join('\n\n') + '\n\n';
  out += refsDbml(tables, g.tablasDelGrupo).join('\n') + '\n';
  const file = path.join(PG, `${g.slug}.dbml`);
  writeFileSync(file, out, 'utf8');
  groupFiles.push({ g, file });
}

// ---------- 5. Bloque generado del base-datos.md (COMPACTO) ----------
const COM_MAX = 110; // el detalle completo del COMMENT vive en el .dbml
const FK_MAX = 7;
const esc = (s) => s.replace(/\|/g, '\\|');
const recorta = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);
const pkTxt = (m) => (m.pk.length ? m.pk.join('+') : '—');
function fkTxt(m) {
  if (!m.fks.length) return '—';
  const items = m.fks.map((fk) => `${fk.col}→${fk.refTable}`);
  return items.length > FK_MAX ? items.slice(0, FK_MAX).join(', ') + ` (+${items.length - FK_MAX})` : items.join(', ');
}
const fkCross = new Map(); // "grupoA → grupoB" -> count
for (const t of allTables) for (const fk of model.get(t).fks) {
  const a = porTabla.get(t)?.nombre, b = porTabla.get(fk.refTable)?.nombre;
  if (!a || !b || a === b) continue;
  const k = `${a} → ${b}`;
  fkCross.set(k, (fkCross.get(k) || 0) + 1);
}
const reales = allTables.filter((t) => !model.get(t).isStub);
const baseTables = reales.filter((t) => !model.get(t).isView);
const nViews = reales.length - baseTables.length;
const sinRls = baseTables.filter((t) => !model.get(t).rls);
const nFks = baseTables.reduce((n, t) => n + model.get(t).fks.length, 0);
const gruposVivos = grupos.filter((g) => g.tablasDelGrupo.length);
let md = `<!-- BD:GENERADO:INICIO — no editar dentro de este bloque; lo escribe scripts/gen-dbml.mjs -->\n`;
md += `\n**Resumen**: ${baseTables.length} tablas + ${nViews} vistas en \`public\`${model.has('auth_users') ? ' (+ stub de `auth.users`)' : ''}, ${nFks} claves foráneas distintas${fks.length !== nFks ? ` (${fks.length} en el catálogo; ${fks.length - nFks} duplicada/s idéntica/s)` : ""}, ${enums.length} enums, ${gruposVivos.length} grupos. `;
md += sinRls.length
  ? `RLS habilitado en ${baseTables.length - sinRls.length}/${baseTables.length} tablas base — ⚠️ SIN RLS: ${sinRls.map((t) => `\`${t}\``).join(', ')}. `
  : `RLS habilitado en ${baseTables.length}/${baseTables.length} tablas base. `;
md += `Detalle completo (columnas, tipos, índices): \`bd/esquema.dbml\` y \`bd/por-grupo/<slug>.dbml\`; SVG en \`bd/diagramas/\`. Las columnas exactas de una tabla se piden con la herramienta \`describir_tablas\`. Formato de cada fila: **Tabla** · PK · FKs (\`columna→tabla\`) · qué es (COMMENT de la BD; «—» = sin comentario). En las vistas, «lee de» son las tablas/vistas de las que sale.\n`;
for (const g of gruposVivos) {
  const tb = g.tablasDelGrupo.filter((t) => !model.get(t).isView);
  const vw = g.tablasDelGrupo.filter((t) => model.get(t).isView);
  md += `\n### ${g.nombre} (\`${g.slug}\` — ${tb.length} ${tb.length === 1 ? 'tabla' : 'tablas'}${vw.length ? `, ${vw.length} ${vw.length === 1 ? 'vista' : 'vistas'}` : ''})\n\n${oneLine(g.descripcion)}\n\n| Objeto | PK | FKs / lee de | Qué es |\n|---|---|---|---|\n`;
  for (const t of g.tablasDelGrupo) {
    const m = model.get(t);
    if (m.isView) {
      const deps = depsDeVista.get(t);
      md += `| \`${t}\` *(${m.kind === 'm' ? 'vista mat.' : 'vista'})* | — | ${deps ? 'lee: ' + deps.join(', ') : '—'} | ${esc(recorta(oneLine(m.com) || '—', COM_MAX))} |\n`;
    } else {
      md += `| \`${t}\`${m.isStub ? ' *(stub)*' : ''} | ${pkTxt(m)} | ${fkTxt(m)} | ${esc(recorta(oneLine(m.com) || '—', COM_MAX))} |\n`;
    }
  }
}
md += `\n### Relaciones entre grupos (nº de FKs)\n\n| De → Hacia | FKs |\n|---|---|\n`;
if (!fkCross.size) md += `| *(sin FKs entre grupos — las relaciones son implícitas por columnas id\\*, sin constraint)* | 0 |\n`;
for (const [k, v] of [...fkCross.entries()].sort((a, b) => b[1] - a[1])) md += `| ${k} | ${v} |\n`;
md += `\n<!-- BD:GENERADO:FIN -->`;

const MD_FILE = path.join(KB, 'modulos', 'base-datos.md');
if (existsSync(MD_FILE)) {
  const cur = readFileSync(MD_FILE, 'utf8');
  const re = /<!-- BD:GENERADO:INICIO[\s\S]*?<!-- BD:GENERADO:FIN -->/;
  // function replacer: el bloque trae `$` y `&` que String.replace interpretaría en un string
  if (re.test(cur)) writeFileSync(MD_FILE, cur.replace(re, () => md), 'utf8');
  else writeFileSync(MD_FILE, cur.trimEnd() + '\n\n' + md + '\n', 'utf8');
  console.log(`✔ bloque generado actualizado en modulos/base-datos.md (${Buffer.byteLength(md, 'utf8')} bytes)`);
} else {
  writeFileSync(path.join(OUT, 'esquema-resumen.generado.md'), md, 'utf8');
  console.log(`ℹ modulos/base-datos.md no existe aún — bloque emitido en bd/esquema-resumen.generado.md (${Buffer.byteLength(md, 'utf8')} bytes)`);
}

// ---------- 6. SVGs (opcional) ----------
if (WANT_SVG) {
  const DIAG = path.join(OUT, 'diagramas');
  mkdirSync(DIAG, { recursive: true });
  const render = (dbml, svg) => {
    execSync(`npx -y @softwaretechnik/dbml-renderer -i "${dbml}" -o "${svg}"`, { stdio: 'inherit', cwd: ROOT, shell: true });
  };
  let fallos = 0;
  for (const { g, file } of groupFiles) {
    try { render(file, path.join(DIAG, `${g.slug}.svg`)); } catch (e) { fallos++; console.warn(`⚠ el SVG de «${g.slug}» falló:`, e.message); }
  }
  try {
    render(path.join(OUT, 'esquema.dbml'), path.join(DIAG, '_global.svg'));
  } catch (e) {
    fallos++;
    console.warn('⚠ el SVG global falló:', e.message);
  }
  if (fallos) process.exitCode = 1;
}
console.log(`✔ esquema.dbml (${allTables.length} objetos) + ${groupFiles.length} dbml por grupo generados`);
const enOtros = grupos.find((g) => g.slug === CONFIG.fallback.slug)?.tablasDelGrupo ?? [];
console.log(enOtros.length ? `⚠ en «${CONFIG.fallback.nombre}» (sin grupo): ${enOtros.join(', ')}` : `✔ grupo «${CONFIG.fallback.nombre}» vacío (todo clasificado)`);
