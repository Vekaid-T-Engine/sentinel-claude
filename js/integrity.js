// SENTINEL — referential integrity rules (pure). Used by the store and unit tests.
//  - deleting an asset unlinks it from risks and incidents;
//  - deleting a risk deletes its remediation tasks (they have no meaning without it) and unlinks incidents.

export function planRemoval(data, collection, ids, nowIso = new Date().toISOString()) {
  const target = new Set(ids);
  const ops = [];
  const impact = { removed: 0, tasksDeleted: 0, risksUnlinked: 0, incidentsUnlinked: 0 };
  const removedRisks = new Set(collection === 'risks' ? target : []);
  const removedAssets = new Set(collection === 'assets' ? target : []);

  for (const r of data[collection]) {
    if (target.has(r.id)) {
      ops.push({ store: collection, del: r.id });
      impact.removed += 1;
    }
  }
  if (removedRisks.size) {
    for (const t of data.tasks) {
      if (removedRisks.has(t.riskId) && !(collection === 'tasks' && target.has(t.id))) {
        ops.push({ store: 'tasks', del: t.id });
        impact.tasksDeleted += 1;
      }
    }
  }
  if (removedAssets.size) {
    for (const r of data.risks) {
      if (target.has(r.id) && collection === 'risks') continue;
      if (r.assetIds.some((a) => removedAssets.has(a))) {
        ops.push({ store: 'risks', put: { ...r, assetIds: r.assetIds.filter((a) => !removedAssets.has(a)), updatedAt: nowIso } });
        impact.risksUnlinked += 1;
      }
    }
  }
  for (const i of data.incidents) {
    if (collection === 'incidents' && target.has(i.id)) continue;
    const a = i.assetIds.filter((x) => !removedAssets.has(x));
    const rk = i.riskIds.filter((x) => !removedRisks.has(x));
    if (a.length !== i.assetIds.length || rk.length !== i.riskIds.length) {
      ops.push({ store: 'incidents', put: { ...i, assetIds: a, riskIds: rk, updatedAt: nowIso } });
      impact.incidentsUnlinked += 1;
    }
  }
  return { ops, impact };
}

// Apply ops to an in-memory copy (mirrors what IndexedDB will contain after the transaction).
export function applyOps(data, ops) {
  const next = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v.slice()]));
  for (const o of ops) {
    const list = next[o.store];
    if (o.del) {
      const idx = list.findIndex((r) => r.id === o.del);
      if (idx >= 0) list.splice(idx, 1);
    } else if (o.put) {
      const idx = list.findIndex((r) => r.id === o.put.id);
      if (idx >= 0) list[idx] = o.put;
      else list.push(o.put);
    }
  }
  return next;
}

// Returns a list of dangling references (should always be empty).
export function findBrokenLinks(data) {
  const assets = new Set(data.assets.map((a) => a.id));
  const risks = new Set(data.risks.map((r) => r.id));
  const broken = [];
  for (const r of data.risks) for (const a of r.assetIds) if (!assets.has(a)) broken.push(['risks', r.id, a]);
  for (const i of data.incidents) {
    for (const a of i.assetIds) if (!assets.has(a)) broken.push(['incidents', i.id, a]);
    for (const k of i.riskIds) if (!risks.has(k)) broken.push(['incidents', i.id, k]);
  }
  for (const t of data.tasks) if (!risks.has(t.riskId)) broken.push(['tasks', t.id, t.riskId]);
  return broken;
}
