#!/usr/bin/env node
/*
 * verify-all.js - executable checks for the claims in docs/02-mathematical-proofs.md.
 * No dependencies. Run: node proofs/verify-all.js
 *
 * These are numerical checks (floating point, tolerances stated at each check) of the exact demo data, not formal proofs.
 * The analytic arguments are in the docs; this script is the evidence that the code and demos agree with them.
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const C = require('../src/dodeca-core.js');
const { AssemblyController, InterlockError, STATES } = require('../src/state-machine.js');

const ROOT = path.join(__dirname, '..');
const DEG = 180 / Math.PI;
let passed = 0;
function suite(title) { console.log('\n== ' + title); }
function check(label, fn) {
  try { fn(); passed++; console.log('  PASS  ' + label); }
  catch (e) { console.log('  FAIL  ' + label + '\n        ' + (e.message || e)); process.exitCode = 1; throw e; }
}
function near(a, b, tol, msg) { assert.ok(Math.abs(a - b) < tol, (msg || 'values differ') + ': ' + a + ' vs ' + b + ' (tol ' + tol + ')'); }
function info(s) { console.log('        ' + s); }

function loadDemo(file) {
  const html = fs.readFileSync(path.join(ROOT, 'demos', file), 'utf8');
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const mod = { exports: {} };
  new Function('module', 'exports', 'window', scripts[0])(mod, mod.exports, {});
  return { html, engine: mod.exports, app: scripts[1] };
}
const golden = loadDemo('self-assembling-golden-frame.html');
const rolling = loadDemo('rolling-dodecahedra.html');
const DATA = JSON.parse(golden.app.match(/var DATA = (\{[\s\S]*?\});/)[1]);
const STEPS = JSON.parse(rolling.app.match(/var STEPS = (\[\[[\s\S]*?\]\]);/)[1]);

function degreeStats(adj) { const d = adj.map((a) => a.length); return { min: Math.min(...d), max: Math.max(...d), contacts: d.reduce((a, b) => a + b, 0) / 2 }; }
function bounds(mods) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const m of mods) for (const v of C.worldVerts(m)) for (let d = 0; d < 3; d++) { lo[d] = Math.min(lo[d], v[d]); hi[d] = Math.max(hi[d], v[d]); }
  return [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]];
}
function sorted3(a) { return a.slice().sort((x, y) => x - y); }

/* ------------------------------------------------------------------ */
suite('Suite 1 - Polyhedral constants and pivot angles (tolerance 1e-14)');
check('midradius equals PHI; inradius, circumradius, edge length match closed forms', () => {
  near(C.RMID, C.PHI, 1e-15, 'RMID');
  near(C.len(C.scl(C.add(C.V[C.EDGES[0][0]], C.V[C.EDGES[0][1]]), 0.5)), C.PHI, 1e-14, 'measured midradius');
  near(C.RIN, Math.sqrt(1 + 2 / Math.sqrt(5)), 1e-14, 'RIN');
  near(C.RC, Math.sqrt(3), 1e-15, 'RC');
  near(C.EDGE, 2 / C.PHI, 1e-15, 'EDGE');
  near(C.len(C.sub(C.V[C.EDGES[0][0]], C.V[C.EDGES[0][1]])), C.EDGE, 1e-14, 'measured edge');
});
check('roll angle 126.87 deg = 360 - 2*dihedral = arccos(-3/5)', () => {
  near(2 * Math.PI - 2 * C.DIHEDRAL, Math.acos(-0.6), 1e-14, 'roll');
  near(C.ROLL * DEG, 126.869897645844, 1e-9, 'roll deg');
});
check('hand-over angle 10.30 deg = 360 - 3*dihedral = arccos(11*sqrt5/25)', () => {
  near(2 * Math.PI - 3 * C.DIHEDRAL, Math.acos(11 * Math.sqrt(5) / 25), 1e-14, 'handover');
  near(C.HANDOVER * DEG, 10.304846468766, 1e-9, 'handover deg');
  near(C.ROLL - C.DIHEDRAL - C.HANDOVER, 0, 1e-14, 'ROLL - DIHEDRAL - HANDOVER');
});
check('dihedral computed from face normals matches arccos(-1/sqrt5)', () => {
  const n0 = C.N[0], g = C.ADJ[0][0].g;
  near(Math.PI - Math.acos(C.dot(n0, C.N[g])), C.DIHEDRAL, 1e-14, 'dihedral');
});

/* ------------------------------------------------------------------ */
suite('Suite 2 - Householder attach rule and exact lattice closure');
check('H = 2nn^T - I is a proper rotation and an involution for all 12 faces (1e-14)', () => {
  for (let f = 0; f < 12; f++) {
    const n = C.N[f], H = [2 * n[0] * n[0] - 1, 2 * n[0] * n[1], 2 * n[0] * n[2], 2 * n[1] * n[0], 2 * n[1] * n[1] - 1, 2 * n[1] * n[2], 2 * n[2] * n[0], 2 * n[2] * n[1], 2 * n[2] * n[2] - 1];
    const det = H[0] * (H[4] * H[8] - H[5] * H[7]) - H[1] * (H[3] * H[8] - H[5] * H[6]) + H[2] * (H[3] * H[7] - H[4] * H[6]);
    near(det, 1, 1e-14, 'det face ' + f);
    const HH = C.mm(H, H);
    for (let i = 0; i < 9; i++) near(HH[i], C.identity()[i], 1e-14, 'H^2 face ' + f);
  }
});
check('attachPose(face f) lands the new module flush on face f (all 12 faces)', () => {
  const st = C.makeState(); C.addModule(st, C.identity(), [0, 0, 0]);
  for (let f = 0; f < 12; f++) {
    const s2 = C.cloneState(st), p = C.attachPose(s2.mods[0], f); C.addModule(s2, p.R, p.t);
    assert.ok(C.flush(s2.mods[0], s2.mods[1]), 'not flush on face ' + f);
    assert.equal(C.anyOverlap(s2, 1e-6), null);
  }
});
const lattice = [];
check('Golden Rhombus frames M x N: V=3MN+2M+2N+1, E=4MN+2M+2N, loops=MN, no overlap, connected, 2-connected', () => {
  for (const [M, Nn] of [[1, 1], [2, 2], [3, 3], [4, 4], [2, 3]]) {
    const g = C.buildGoldenFrameLattice(M, Nn), adj = C.contacts(g.st), s = degreeStats(adj);
    const V = 3 * M * Nn + 2 * M + 2 * Nn + 1, E = 4 * M * Nn + 2 * M + 2 * Nn;
    assert.equal(g.st.mods.length, V, 'V for ' + M + 'x' + Nn);
    assert.equal(s.contacts, E, 'E for ' + M + 'x' + Nn);
    assert.equal(E - V + 1, M * Nn, 'beta1');
    assert.equal(C.anyOverlap(g.st, 1e-6), null, 'overlap');
    assert.equal(C.connected(adj), true, 'connected');
    assert.deepEqual(C.articulationPoints(adj), [], 'articulation points');
    lattice.push(M + 'x' + Nn + ': V=' + V + ' E=' + E + ' loops=' + (E - V + 1));
  }
});
lattice.forEach((l) => info(l));
check('8-cell loop closure residual below 1e-14 (corner translation and orientation)', () => {
  const g = C.buildGoldenFrameLattice(1, 1);
  const c = (a, b) => g.st.mods[g.corners[a + ',' + b]];
  near(C.len(C.sub(c(1, 1).t, C.add(c(1, 0).t, g.E2))), 0, 1e-14, 'translation residual');
  for (let i = 0; i < 9; i++) near(c(1, 1).R[i], c(0, 0).R[i], 1e-14, 'orientation');
});
check('Golden Rhombohedron 3D 1x1x1: 20 cells, 24 contacts, beta1=5, no overlap, 2-connected', () => {
  const r = C.buildGoldenRhombohedron3D(1, 1, 1), adj = C.contacts(r.st), s = degreeStats(adj);
  assert.equal(r.st.mods.length, 20); assert.equal(s.contacts, 24); assert.equal(s.contacts - 20 + 1, 5);
  assert.equal(C.anyOverlap(r.st, 1e-6), null); assert.equal(C.connected(adj), true); assert.deepEqual(C.articulationPoints(adj), []);
});
check('Golden Rhombohedron 3D 2x2x2: 81 cells, 108 contacts, no overlap, 2-connected', () => {
  const r = C.buildGoldenRhombohedron3D(2, 2, 2), adj = C.contacts(r.st);
  assert.equal(r.st.mods.length, 81); assert.equal(degreeStats(adj).contacts, 108);
  assert.equal(C.anyOverlap(r.st, 1e-6), null); assert.deepEqual(C.articulationPoints(adj), []);
});
check('Tarjan routine detects a known cut vertex (path graph) and none in a cycle', () => {
  const path3 = [[{ j: 1 }], [{ j: 0 }, { j: 2 }], [{ j: 1 }]];
  assert.deepEqual(C.articulationPoints(path3), [1]);
  const cyc = [[{ j: 1 }, { j: 2 }], [{ j: 0 }, { j: 2 }], [{ j: 0 }, { j: 1 }]];
  assert.deepEqual(C.articulationPoints(cyc), []);
});

/* ------------------------------------------------------------------ */
suite('Suite 3 - Golden Frame demo: replay of all 174 moves (swept check at 1 deg)');
check('launch bundle: 21 cells, no overlap, connected', () => {
  const st = { mods: DATA.bundle.map((m) => ({ R: m.R.slice(), t: m.t.slice() })) };
  assert.equal(st.mods.length, 21); assert.equal(C.anyOverlap(st, 1e-6), null); assert.equal(C.connected(C.contacts(st)), true);
  info('stowed bounding box extents ' + sorted3(bounds(st.mods)).map((v) => v.toFixed(3)).join(' x '));
});
check('every move is valid, swept-clear, connectivity-preserving, overlap-free; 100 rolls + 74 hand-overs', () => {
  const st = { mods: DATA.bundle.map((m) => ({ R: m.R.slice(), t: m.t.slice() })) };
  let rolls = 0, handovers = 0, maxGroup = 0, localOk = 0, localModes = { roll: 0, handover: 0, blocked: 0 }, closers = [];
  assert.equal(DATA.moves.length, 174);
  for (let k = 0; k < DATA.moves.length; k++) {
    const [x, p, i] = DATA.moves[k], adj = C.contacts(st), mv = C.hingeMove(st, adj, x, p, i);
    assert.ok(mv, 'hingeMove null at move ' + (k + 1));
    const deg = Math.abs(mv.th) * DEG;
    if (deg > 60) rolls++; else handovers++;
    maxGroup = Math.max(maxGroup, mv.ids.length);
    const contact = adj[x].find((c) => c.j === p), local = C.localClearanceCheck(adj, p, contact.fj, i);
    localModes[local.mode]++; if (local.localClear) localOk++;
    assert.ok(C.sweepClear(st, [mv], 1, 1e-6), 'swept collision at move ' + (k + 1));
    const before = adj[x].length;
    C.commit(st, mv, 1);
    const adjAfter = C.contacts(st);
    assert.equal(C.connected(adjAfter), true, 'disconnected after move ' + (k + 1));
    assert.equal(C.anyOverlap(st, 1e-6), null, 'overlap after move ' + (k + 1));
    if (before === 1 && adjAfter[x].length === 2 && deg > 60 && DATA.slots[x].role === 'corner') closers.push(k + 1);
  }
  assert.equal(rolls, 100); assert.equal(handovers, 74);
  assert.equal(localOk, 174, 'local clearance filter rejected a move the demo performs');
  info('rolls=' + rolls + ' hand-overs=' + handovers + ' largest moving group=' + maxGroup + ' local filter modes=' + JSON.stringify(localModes));
  info('corner rolls taking a cell from 1 to 2 contacts: moves ' + closers.join(', '));
  // final state
  let maxErr = 0; for (let i = 0; i < st.mods.length; i++) maxErr = Math.max(maxErr, C.len(C.sub(st.mods[i].t, DATA.slots[i].t)));
  assert.ok(maxErr < 1e-12, 'slot error ' + maxErr);
  const adj = C.contacts(st), s = degreeStats(adj);
  assert.equal(s.contacts, 24); assert.equal(s.min, 2); assert.equal(s.max, 4);
  assert.deepEqual(C.articulationPoints(adj), []);
  const ends = DATA.trips.filter((t, idx) => idx > 0 && t.loops > DATA.trips[idx - 1].loops).map((t) => t.end);
  assert.deepEqual(ends, [54, 120, 133, 174]);
  assert.deepEqual(closers.filter((m) => ends.includes(m)), ends, 'loop-closing moves must be corner rolls from 1 to 2 contacts');
  info('final: contacts=' + s.contacts + ' degree ' + s.min + '..' + s.max + ' max slot error ' + maxErr.toExponential(2) + ' loop-closing moves ' + ends.join(', '));
  const ext = sorted3(bounds(st.mods));
  info('deployed bounding box ' + ext.map((v) => v.toFixed(3)).join(' x ') + ' (thinnest = ' + ext[0].toFixed(3) + ' = 2*PHI = ' + (2 * C.PHI).toFixed(3) + ')');
  near(ext[0], 2 * C.PHI, 1e-9, 'plate thickness is two midradii');
});
check('four 8-cell loops are closed in the final state (ring adjacency of corner/edge cells)', () => {
  const st = { mods: DATA.bundle.map((m) => ({ R: m.R.slice(), t: m.t.slice() })) };
  // final poses equal the slots; rebuild by replay
  for (const [x, p, i] of DATA.moves) C.commit(st, C.hingeMove(st, C.contacts(st), x, p, i), 1);
  const adj = C.contacts(st);
  const slot = (a, b) => DATA.slots.findIndex((s) => Math.abs(s.ij[0] - a) < 1e-9 && Math.abs(s.ij[1] - b) < 1e-9);
  let loops = 0;
  for (const a of [0, 1]) for (const b of [0, 1]) {
    const ring = [slot(a, b), slot(a + 0.5, b), slot(a + 1, b), slot(a + 1, b + 0.5), slot(a + 1, b + 1), slot(a + 0.5, b + 1), slot(a, b + 1), slot(a, b + 0.5)];
    if (ring.every((id, k) => adj[id].some((c) => c.j === ring[(k + 1) % 8]))) loops++;
  }
  assert.equal(loops, 4);
});

/* ------------------------------------------------------------------ */
suite('Suite 4 - Rolling Dodecahedra demo: 39 synchronous steps (swept check at 1 deg)');
function buildFlower() {
  const z = [0, 0, 1], st = C.makeState(), n0 = C.N[0];
  C.addModule(st, C.axisAngle(C.nrm(C.cross(n0, z)), Math.acos(C.dot(n0, z))), [0, 0, 0]);
  const put = (parent, f) => { const p = C.attachPose(st.mods[parent], f); return C.addModule(st, p.R, p.t); };
  const away = (child, parent) => C.OPP[C.flush(st.mods[child], st.mods[parent]).fa];
  let top = 0;
  for (let i = 0; i < 4; i++) top = put(top, C.faceToward(st.mods[top], z));
  const hub = top, topFace = C.faceToward(st.mods[hub], z);
  C.ADJ[topFace].forEach((e) => { const r = put(hub, e.g), m = put(r, away(r, hub)); put(m, away(m, r)); });
  return st;
}
check('flower start: 20 modules, no overlap, connected, tree (19 contacts)', () => {
  const st = buildFlower(), adj = C.contacts(st);
  assert.equal(st.mods.length, 20); assert.equal(C.anyOverlap(st, 1e-6), null); assert.equal(C.connected(adj), true); assert.equal(degreeStats(adj).contacts, 19);
});
check('39 steps x 5 simultaneous moves = 195 moves (105 rolls + 90 hand-overs), all clear and connected', () => {
  const st = buildFlower(); let rolls = 0, hand = 0, proxy = [];
  assert.equal(STEPS.length, 39);
  for (let s = 0; s < STEPS.length; s++) {
    const adj = C.contacts(st), moves = STEPS[s].map(([x, p, i]) => C.hingeMove(st, adj, x, p, i));
    assert.ok(moves.every(Boolean), 'null move in step ' + (s + 1));
    moves.forEach((m) => { if (Math.abs(m.th) * DEG > 60) rolls++; else hand++; });
    assert.ok(C.sweepClear(st, moves, 1, 1e-6), 'swept collision in step ' + (s + 1));
    const net = moves.reduce((acc, m) => C.add(acc, C.scl(m.u, m.th)), [0, 0, 0]);
    proxy.push(C.len(net));
    moves.forEach((m) => C.commit(st, m, 1));
    assert.equal(C.connected(C.contacts(st)), true, 'disconnected after step ' + (s + 1));
    assert.equal(C.anyOverlap(st, 1e-6), null, 'overlap after step ' + (s + 1));
  }
  assert.equal(rolls, 105); assert.equal(hand, 90);
  const zero = proxy.filter((v) => v < 1e-9).length;
  info('rolls=' + rolls + ' hand-overs=' + hand);
  info('INFORMATIONAL: |sum of hinge rotation vectors| per step is below 1e-9 in ' + zero + ' of 39 steps (max ' + Math.max(...proxy).toFixed(3) + ' rad). First-order proxy only, not a torque balance.');
});

/* ------------------------------------------------------------------ */
suite('Suite 5 - Local blocking rule: faces of the parent that stop a roll vs a hand-over');
function twoModules() {
  const st = C.makeState(); C.addModule(st, C.identity(), [0, 0, 0]);
  const p = C.attachPose(st.mods[0], 0); C.addModule(st, p.R, p.t);
  return st;
}
check('126.87 deg roll over edge 0: exactly the landing face and the two hinge-end faces block (3 of 11)', () => {
  const st = twoModules(), mv = C.hingeMove(st, C.contacts(st), 1, 0, 0), h = C.hingeEndFaces(0, 0);
  near(Math.abs(mv.th), C.ROLL, 1e-12, 'roll angle');
  const blocked = [];
  for (let f = 1; f < 12; f++) {
    const s2 = C.cloneState(st), p = C.attachPose(s2.mods[0], f); C.addModule(s2, p.R, p.t);
    assert.equal(C.anyOverlap(s2, 1e-6), null);
    if (!C.sweepClear(s2, [mv], 1, 1e-6)) blocked.push(f);
  }
  assert.deepEqual(blocked.sort((a, b) => a - b), [h.landFace, ...h.endFaces].sort((a, b) => a - b));
  info('blocked faces ' + blocked.join(', ') + ' (landing ' + h.landFace + ', hinge ends ' + h.endFaces.join(', ') + '); the other 8 are clear');
});
check('local filter agrees with the swept test for every single obstacle face on the parent', () => {
  for (let f = 1; f < 12; f++) {
    const st = twoModules(), p = C.attachPose(st.mods[0], f); C.addModule(st, p.R, p.t);
    const adj = C.contacts(st), mv = C.hingeMove(st, adj, 1, 0, 0), local = C.localClearanceCheck(adj, 0, 0, 0);
    // face = landing face -> becomes a hand-over (clear); hinge-end face -> blocked; any other face -> plain roll (clear)
    assert.equal(C.sweepClear(st, [mv], 1, 1e-6), local.mode !== 'blocked', 'face ' + f + ' local=' + local.mode);
  }
});
check('10.30 deg hand-over onto a neighbour: none of the other 10 faces of the parent blocks it', () => {
  const h = C.hingeEndFaces(0, 0), st = twoModules(), pT = C.attachPose(st.mods[0], h.landFace); C.addModule(st, pT.R, pT.t);
  const mv = C.hingeMove(st, C.contacts(st), 1, 0, 0);
  near(Math.abs(mv.th), C.HANDOVER, 1e-12, 'handover angle');
  let clear = 0;
  for (let f = 1; f < 12; f++) {
    if (f === h.landFace) continue;
    const s2 = C.cloneState(st), p = C.attachPose(s2.mods[0], f); C.addModule(s2, p.R, p.t);
    assert.equal(C.anyOverlap(s2, 1e-6), null);
    assert.ok(C.sweepClear(s2, [mv], 1, 1e-6), 'face ' + f + ' blocked the hand-over'); clear++;
  }
  assert.equal(clear, 10);
});

/* ------------------------------------------------------------------ */
suite('Suite 6 - Edge-cell insertion obstruction between two placed corners');
check('an edge cell rolled between corners C1 and C2 (4*RIN apart) hits C2 before 126.87 deg from all 5 adjacent faces', () => {
  const f1 = 0, E1 = C.scl(C.N[f1], 4 * C.RIN), hits = [];
  for (let k = 0; k < 5; k++) {
    const st = C.makeState(); C.addModule(st, C.identity(), [0, 0, 0]); C.addModule(st, C.identity(), E1);
    const adjF = C.ADJ[f1][k].g, p = C.attachPose(st.mods[0], adjF), id = C.addModule(st, p.R, p.t);
    const ei = C.ADJ[adjF].findIndex((e) => e.g === f1), mv = C.hingeMove(st, C.contacts(st), id, 0, ei);
    near(Math.abs(mv.th), C.ROLL, 1e-12, 'roll angle');
    assert.equal(C.sweepClear(st, [mv], 0.25, 1e-6), false, 'insertion unexpectedly clear from face ' + adjF);
    let first = null;
    for (let d = 0.1; d <= C.ROLL * DEG; d += 0.1) {
      const pose = C.posedAt(st, mv, Math.min(1, (d / DEG) / Math.abs(mv.th)))[0];
      if (C.collide(pose, st.mods[1], 1e-6)) { first = d; break; }
    }
    assert.ok(first !== null && first < C.ROLL * DEG); hits.push(first);
  }
  info('first collision angles (deg): ' + hits.map((h) => h.toFixed(1)).join(', '));
});

/* ------------------------------------------------------------------ */
suite('Suite 7 - Eight-action interlock and fault injection');
function rig(extra) {
  const st = twoModules();
  if (extra) extra(st);
  return { st, ctl: new AssemblyController(st, C) };
}
check('nominal 126.87 deg roll completes with the full action trace and zero-rate landing', () => {
  const { ctl, st } = rig(), r = ctl.executeMove(1, 0, 0);
  assert.equal(r.ok, true); assert.equal(r.mode, 'roll'); near(r.angleDeg, 126.8699, 1e-3, 'angle');
  assert.equal(ctl.state, STATES.HELD); assert.ok(Math.abs(r.profile.endRate) < 1e-9 && Math.abs(r.profile.endAcc) < 1e-9);
  assert.deepEqual(r.trace.map((t) => t.action), ['Sense', 'CheckAndPlan', 'Hinge', 'Release', 'Drive', 'AlignAndCapture', 'Hold']);
  assert.equal(C.connected(C.contacts(st)), true);
  info('trace: ' + r.trace.map((t) => t.action).join(' > ') + '; peak rate ' + (r.profile.peakRate * DEG).toFixed(2) + ' deg/s over ' + r.profile.durationS + ' s');
});
check('nominal 10.30 deg hand-over completes', () => {
  const h = C.hingeEndFaces(0, 0), { ctl, st } = rig((s) => { const p = C.attachPose(s.mods[0], h.landFace); C.addModule(s, p.R, p.t); });
  const r = ctl.executeMove(1, 0, 0);
  assert.equal(r.ok, true); assert.equal(r.mode, 'handover'); near(r.angleDeg, 10.3048, 1e-3, 'angle');
  assert.ok(C.contacts(st)[1].some((c) => c.j === 2), 'x is flush on the neighbour');
});
check('fault A: a lost hinge sensor stops the face latch from opening', () => {
  const { ctl } = rig(); ctl.checkAndPlan(1, 0, 0);
  assert.throws(() => ctl.engageHinge(true, false), (e) => e instanceof InterlockError && e.code === 'HINGE_NOT_CONFIRMED');
  ctl.engageHinge(true, true); ctl.injectHingeSensorFault(1);
  assert.throws(() => ctl.releaseFaceLatch(), (e) => e instanceof InterlockError && e.code === 'HINGE_LOST');
  assert.equal(ctl.faceLatchLocked, true);
});
check('fault B: hinge cannot be released before the new face is captured', () => {
  const { ctl } = rig(); ctl.checkAndPlan(1, 0, 0); ctl.engageHinge(true, true); ctl.releaseFaceLatch(); ctl.driveAndBrake('moving');
  assert.throws(() => ctl.releaseHinge(), (e) => e instanceof InterlockError && e.code === 'BAD_STATE');
  assert.throws(() => ctl.alignAndCapture(true, false), (e) => e instanceof InterlockError && e.code === 'CAPTURE_NOT_CONFIRMED');
  assert.equal(ctl.state, STATES.BRAKED);
});
check('fault C: blocked hinge-end face, and a move that would cut the structure apart, are refused', () => {
  const h = C.hingeEndFaces(0, 0), a = rig((s) => { const p = C.attachPose(s.mods[0], h.endFaces[0]); C.addModule(s, p.R, p.t); });
  assert.throws(() => a.ctl.checkAndPlan(1, 0, 0), (e) => e instanceof InterlockError && e.code === 'LOCAL_BLOCKED');
  const b = rig((s) => { const away = C.OPP[C.flush(s.mods[1], s.mods[0]).fa], p = C.attachPose(s.mods[1], away); C.addModule(s, p.R, p.t); });
  assert.throws(() => b.ctl.checkAndPlan(1, 0, 0, { solo: true }), (e) => e instanceof InterlockError && e.code === 'DISCONNECTS_DURING');
  assert.equal(b.ctl.state, STATES.HELD);
});
check('fault D: faulted moving-module actuator, the parent drives instead', () => {
  const { ctl, st } = rig(), r = ctl.executeMove(1, 0, 0, { motorFaults: { moving: true, parent: false } });
  assert.equal(r.ok, true); assert.equal(r.driver, 'parent'); assert.equal(C.connected(C.contacts(st)), true);
});
check('fault E: both actuators faulted, the latch re-closes, nothing moves, structure stays connected', () => {
  const { ctl, st } = rig(), before = JSON.stringify(st.mods), r = ctl.executeMove(1, 0, 0, { motorFaults: { moving: true, parent: true } });
  assert.equal(r.ok, false); assert.equal(r.aborted, true); assert.equal(ctl.state, STATES.ABORTED);
  assert.equal(ctl.faceLatchLocked, true); assert.equal(JSON.stringify(st.mods), before); assert.equal(C.connected(C.contacts(st)), true);
  ctl.recoverFromAbort(); assert.equal(ctl.state, STATES.HELD);
});
check('link loss refuses every transition that needs power and data', () => {
  const { ctl } = rig(); ctl.powerDataLinkOk = false;
  assert.throws(() => ctl.checkAndPlan(1, 0, 0), (e) => e.code === 'LINK_DOWN');
});

/* ------------------------------------------------------------------ */
suite('Suite 8 - src/dodeca-core.js agrees with the engines embedded in the demos');
function sameEngine(label, E) {
  check(label + ': geometry tables and constants identical (1e-14)', () => {
    for (const k of ['PHI', 'RIN', 'RC', 'EDGE', 'ROLL', 'DIHEDRAL']) near(C[k], E[k], 1e-14, k);
    assert.deepEqual(C.F, E.F); assert.deepEqual(C.ADJ, E.ADJ); assert.deepEqual(C.OPP, E.OPP);
    for (let i = 0; i < 20; i++) for (let d = 0; d < 3; d++) near(C.V[i][d], E.V[i][d], 1e-14, 'V');
    for (let i = 0; i < 12; i++) for (let d = 0; d < 3; d++) near(C.N[i][d], E.N[i][d], 1e-14, 'N');
  });
}
sameEngine('golden frame engine', golden.engine);
sameEngine('rolling engine', rolling.engine);
function compareMove(a, b) {
  near(a.th, b.th, 1e-14, 'th'); assert.equal(a.land, b.land); assert.deepEqual(a.ids, b.ids);
  for (let d = 0; d < 3; d++) { near(a.A[d], b.A[d], 1e-14, 'A'); near(a.B[d], b.B[d], 1e-14, 'B'); near(a.u[d], b.u[d], 1e-14, 'u'); }
}
check('hingeMove output identical for all 174 golden-frame moves', () => {
  const sa = { mods: DATA.bundle.map((m) => ({ R: m.R.slice(), t: m.t.slice() })) }, sb = { mods: DATA.bundle.map((m) => ({ R: m.R.slice(), t: m.t.slice() })) };
  for (const [x, p, i] of DATA.moves) {
    const a = C.hingeMove(sa, C.contacts(sa), x, p, i), b = golden.engine.hingeMove(sb, golden.engine.contacts(sb), x, p, i);
    compareMove(a, b); C.commit(sa, a, 1); golden.engine.commit(sb, b, 1);
  }
});
check('hingeMove output identical for the first 5 rolling-demo steps', () => {
  const sa = buildFlower(), sb = buildFlower();
  for (let s = 0; s < 5; s++) {
    const ma = STEPS[s].map(([x, p, i]) => C.hingeMove(sa, C.contacts(sa), x, p, i)), mb = STEPS[s].map(([x, p, i]) => rolling.engine.hingeMove(sb, rolling.engine.contacts(sb), x, p, i));
    ma.forEach((m, k) => compareMove(m, mb[k]));
    ma.forEach((m) => C.commit(sa, m, 1)); mb.forEach((m) => rolling.engine.commit(sb, m, 1));
  }
});

console.log('\n' + passed + ' checks passed. ' + (process.exitCode ? 'FAILURES PRESENT' : 'All verification suites passed.'));
