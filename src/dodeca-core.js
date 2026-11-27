/*
 * dodeca-core.js - geometry, kinematics and collision engine for edge-pivoting regular dodecahedra.
 *
 * Derived from the engine embedded in demos/self-assembling-golden-frame.html (same code, so the proofs in
 * proofs/verify-all.js exercise the same mathematics the demos run), plus the analytical helpers marked below.
 * Works as a CommonJS module and as a browser script (window.DodecaCore).
 */
/* Rolling-dodecahedron engine: geometry, face-to-face attachment, edge-pivot rolls, collision checks. */
(function (root) {
  'use strict';
  var PHI = (1 + Math.sqrt(5)) / 2;

  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function scl(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function len(a) { return Math.sqrt(dot(a, a)); }
  function nrm(a) { var l = len(a); return [a[0] / l, a[1] / l, a[2] / l]; }
  function mv(M, v) {
    return [M[0] * v[0] + M[1] * v[1] + M[2] * v[2], M[3] * v[0] + M[4] * v[1] + M[5] * v[2], M[6] * v[0] + M[7] * v[1] + M[8] * v[2]];
  }
  function mm(A, B) {
    var C = new Array(9), i, j;
    for (i = 0; i < 3; i++) for (j = 0; j < 3; j++) C[3 * i + j] = A[3 * i] * B[j] + A[3 * i + 1] * B[3 + j] + A[3 * i + 2] * B[6 + j];
    return C;
  }
  function axisAngle(u, th) {
    var c = Math.cos(th), s = Math.sin(th), t = 1 - c, x = u[0], y = u[1], z = u[2];
    return [t * x * x + c, t * x * y - s * z, t * x * z + s * y,
            t * x * y + s * z, t * y * y + c, t * y * z - s * x,
            t * x * z - s * y, t * y * z + s * x, t * z * z + c];
  }

  /* Canonical regular dodecahedron: 20 vertices, 12 faces, 30 edges. */
  var V = [], N = [], F = [], ADJ = [], OPP = [], EDGES = [], EDIR = [], NAX = [];
  [-1, 1].forEach(function (x) { [-1, 1].forEach(function (y) { [-1, 1].forEach(function (z) { V.push([x, y, z]); }); }); });
  [-1, 1].forEach(function (a) { [-1, 1].forEach(function (b) {
    V.push([0, a / PHI, b * PHI]); V.push([a / PHI, b * PHI, 0]); V.push([a * PHI, 0, b / PHI]);
  }); });
  [-1, 1].forEach(function (a) { [-1, 1].forEach(function (b) {
    N.push(nrm([0, a * PHI, b])); N.push(nrm([a, 0, b * PHI])); N.push(nrm([a * PHI, b, 0]));
  }); });
  var RIN = PHI * PHI / Math.sqrt(PHI * PHI + 1);
  var RC = Math.sqrt(3);
  var EDGE = 2 / PHI;
  var ROLL = Math.acos(-0.6);              /* 360 deg minus twice the dihedral angle = 126.87 deg */
  var DIHEDRAL = Math.acos(-1 / Math.sqrt(5));

  (function build() {
    var f, i, j, g;
    for (f = 0; f < 12; f++) {
      var n = N[f], idx = [];
      for (i = 0; i < 20; i++) if (dot(V[i], n) > RIN - 1e-9) idx.push(i);
      var c = scl(n, RIN), u = nrm(sub(V[idx[0]], c)), w = cross(n, u);
      idx.sort(function (p, q) {
        var a = sub(V[p], c), b = sub(V[q], c);
        return Math.atan2(dot(a, w), dot(a, u)) - Math.atan2(dot(b, w), dot(b, u));
      });
      F.push(idx);
    }
    for (f = 0; f < 12; f++) {
      for (g = 0; g < 12; g++) if (dot(N[f], N[g]) < -1 + 1e-9) OPP[f] = g;
      ADJ.push([]);
      for (i = 0; i < 5; i++) {
        var a = F[f][i], b = F[f][(i + 1) % 5], other = -1;
        for (g = 0; g < 12; g++) if (g !== f && F[g].indexOf(a) >= 0 && F[g].indexOf(b) >= 0) other = g;
        ADJ[f].push({ g: other, a: a, b: b });
        if (a < b) EDGES.push([a, b]);
      }
    }
    EDGES.forEach(function (e) {
      var d = nrm(sub(V[e[1]], V[e[0]])), dup = false;
      for (j = 0; j < EDIR.length; j++) if (Math.abs(dot(d, EDIR[j])) > 1 - 1e-9) dup = true;
      if (!dup) EDIR.push(d);
    });
    for (f = 0; f < 12; f++) if (f < OPP[f]) NAX.push(N[f]);
  })();

  function worldVerts(m) {
    var out = new Array(20), i;
    for (i = 0; i < 20; i++) out[i] = add(mv(m.R, V[i]), m.t);
    return out;
  }
  function extent(P, ax) {
    var lo = Infinity, hi = -Infinity, i, d;
    for (i = 0; i < 20; i++) { d = P[i][0] * ax[0] + P[i][1] * ax[1] + P[i][2] * ax[2]; if (d < lo) lo = d; if (d > hi) hi = d; }
    return [lo, hi];
  }
  /* Separating-axis test. Bodies that only touch (face, edge or corner) do not count as colliding. */
  function collide(A, B, eps) {
    var d = len(sub(A.t, B.t));
    if (d > 2 * RC) return false;
    if (d < 2 * RIN - 1e-3) return true;
    var PA = worldVerts(A), PB = worldVerts(B), axes = [], i, j;
    for (i = 0; i < NAX.length; i++) { axes.push(mv(A.R, NAX[i])); axes.push(mv(B.R, NAX[i])); }
    var EA = EDIR.map(function (e) { return mv(A.R, e); }), EB = EDIR.map(function (e) { return mv(B.R, e); });
    for (i = 0; i < EA.length; i++) for (j = 0; j < EB.length; j++) {
      var c = cross(EA[i], EB[j]), l = len(c);
      if (l > 1e-6) axes.push([c[0] / l, c[1] / l, c[2] / l]);
    }
    for (i = 0; i < axes.length; i++) {
      var a = extent(PA, axes[i]), b = extent(PB, axes[i]);
      if (Math.min(a[1], b[1]) - Math.max(a[0], b[0]) < eps) return false;
    }
    return true;
  }

  /* Structure: a set of modules, each with a pose (rotation R, centre t). Module 0 is the anchored base.
     Two modules are attached when a pentagon of one lies exactly on a pentagon of the other. */
  function makeState() { return { mods: [] }; }
  function addModule(st, R, t) { st.mods.push({ R: R, t: t }); return st.mods.length - 1; }
  function cloneState(st) { return { mods: st.mods.map(function (m) { return { R: m.R.slice(), t: m.t.slice() }; }) }; }
  function attachPose(P, f) {
    var n = mv(P.R, N[f]);
    var H = [2 * n[0] * n[0] - 1, 2 * n[0] * n[1], 2 * n[0] * n[2], 2 * n[1] * n[0], 2 * n[1] * n[1] - 1, 2 * n[1] * n[2], 2 * n[2] * n[0], 2 * n[2] * n[1], 2 * n[2] * n[2] - 1];
    return { R: mm(H, P.R), t: add(P.t, scl(n, 2 * RIN)) };
  }
  function faceToward(m, dir) {
    var best = -1, bv = -Infinity, f;
    for (f = 0; f < 12; f++) { var v = dot(mv(m.R, N[f]), dir); if (v > bv) { bv = v; best = f; } }
    return best;
  }
  function flush(A, B) {
    var d = sub(B.t, A.t), l = len(d);
    if (Math.abs(l - 2 * RIN) > 1e-6) return null;
    var dir = scl(d, 1 / l), fa = faceToward(A, dir), fb = faceToward(B, scl(dir, -1));
    if (dot(mv(A.R, N[fa]), dir) < 1 - 1e-9 || dot(mv(B.R, N[fb]), dir) > -1 + 1e-9) return null;
    var p = add(mv(A.R, V[F[fa][0]]), A.t), i;
    for (i = 0; i < 5; i++) if (len(sub(add(mv(B.R, V[F[fb][i]]), B.t), p)) < 1e-6) return { fa: fa, fb: fb };
    return null;
  }
  function contacts(st) {
    var n = st.mods.length, adj = [], a, b, c;
    for (a = 0; a < n; a++) adj.push([]);
    for (a = 0; a < n; a++) for (b = a + 1; b < n; b++) {
      c = flush(st.mods[a], st.mods[b]);
      if (c) { adj[a].push({ j: b, fi: c.fa, fj: c.fb }); adj[b].push({ j: a, fi: c.fb, fj: c.fa }); }
    }
    return adj;
  }
  /* Everything that hangs on module x when its attachment to module p is cut. Null if x and p are joined some other way. */
  function sideOf(adj, x, p) {
    var out = [x], seen = {}, i = 0, k;
    seen[x] = true;
    while (i < out.length) {
      var cur = out[i++];
      for (k = 0; k < adj[cur].length; k++) {
        var j = adj[cur][k].j;
        if (cur === x && j === p) continue;
        if (j === p) return null;
        if (!seen[j]) { seen[j] = true; out.push(j); }
      }
    }
    return out;
  }
  function localVertexAt(m, P) {
    var i;
    for (i = 0; i < 20; i++) if (len(sub(add(mv(m.R, V[i]), m.t), P)) < 1e-6) return i;
    return -1;
  }
  /* Module x, attached to module p, pivots on edge i of the pentagon they share and swings away from p until its
     next face lies flat on a face: the neighbouring face of p (126.87 deg), or the face of a third module that
     shares the hinge edge (10.30 deg). Returns the move, or null if there is nothing to land on. */
  function hingeMove(st, adj, x, p, i, solo) {
    var X = st.mods[x], P = st.mods[p], c = null, k;
    for (k = 0; k < adj[x].length; k++) if (adj[x][k].j === p) c = adj[x][k];
    if (!c) return null;
    var ids = solo ? [x] : sideOf(adj, x, p);   /* solo: x lets go of every other neighbour and moves alone */
    if (!ids) return null;
    var inGroup = {}; ids.forEach(function (id) { inGroup[id] = true; });
    var e = ADJ[c.fj][i], A = add(mv(P.R, V[e.a]), P.t), B = add(mv(P.R, V[e.b]), P.t), u = nrm(sub(B, A));
    var nP = mv(P.R, N[c.fj]);
    var Qs = axisAngle(u, 1e-3), s = dot(nP, sub(add(A, mv(Qs, sub(X.t, A))), X.t)) > 0 ? 1 : -1;
    var xa = localVertexAt(X, A), xb = localVertexAt(X, B), lead = -1, f;
    for (f = 0; f < 12; f++) if (f !== c.fi && F[f].indexOf(xa) >= 0 && F[f].indexOf(xb) >= 0) lead = f;
    if (lead < 0) return null;
    var pl = mv(X.R, N[lead]), best = Infinity, land = -1, m;
    for (m = 0; m < st.mods.length; m++) {
      if (inGroup[m]) continue;
      var M = st.mods[m], ma = localVertexAt(M, A), mb = localVertexAt(M, B);
      if (ma < 0 || mb < 0) continue;
      for (f = 0; f < 12; f++) {
        if (F[f].indexOf(ma) < 0 || F[f].indexOf(mb) < 0) continue;
        if (m === p && f === c.fj) continue;
        var q = scl(mv(M.R, N[f]), -1);
        var ang = s * Math.atan2(dot(u, cross(pl, q)), dot(pl, q));
        if (ang < 1e-7) ang += 2 * Math.PI;
        if (ang < best) { best = ang; land = m; }
      }
    }
    if (land < 0 || best > Math.PI) return null;
    return { x: x, p: p, i: i, A: A, B: B, u: u, th: s * best, land: land, ids: ids };
  }
  function posedAt(st, mvmt, frac) {
    var Q = axisAngle(mvmt.u, mvmt.th * frac);
    return mvmt.ids.map(function (id) {
      var m = st.mods[id];
      return { id: id, R: mm(Q, m.R), t: add(mvmt.A, mv(Q, sub(m.t, mvmt.A))) };
    });
  }
  function commit(st, mvmt, dir) {
    posedAt(st, mvmt, dir === -1 ? -1 : 1).forEach(function (p) { st.mods[p.id].R = p.R; st.mods[p.id].t = p.t; });
  }
  /* Check a set of moves carried out at the same time, about every `stepDeg` degrees along the way. */
  function sweepClear(st, moves, stepDeg, eps) {
    var owner = {}, maxTh = 0, i, s, a, b;
    moves.forEach(function (mvmt, gi) { mvmt.ids.forEach(function (id) { owner[id] = gi; }); maxTh = Math.max(maxTh, Math.abs(mvmt.th)); });
    var samples = Math.max(4, Math.ceil(maxTh * 180 / Math.PI / stepDeg));
    for (s = 1; s <= samples; s++) {
      var pose = st.mods.map(function (m) { return m; });
      for (i = 0; i < moves.length; i++) posedAt(st, moves[i], s / samples).forEach(function (p) { pose[p.id] = p; });
      for (a = 0; a < pose.length; a++) for (b = a + 1; b < pose.length; b++) {
        if (owner[a] === undefined && owner[b] === undefined) continue;
        if (owner[a] === owner[b]) continue;
        if (collide(pose[a], pose[b], eps)) return false;
      }
    }
    return true;
  }
  function anyOverlap(st, eps) {
    var a, b;
    for (a = 0; a < st.mods.length; a++) for (b = a + 1; b < st.mods.length; b++) if (collide(st.mods[a], st.mods[b], eps)) return [a, b];
    return null;
  }
  function connected(adj) {
    var seen = {}, q = [0], i = 0, k;
    seen[0] = true;
    while (i < q.length) { var cur = q[i++]; for (k = 0; k < adj[cur].length; k++) if (!seen[adj[cur][k].j]) { seen[adj[cur][k].j] = true; q.push(adj[cur][k].j); } }
    return q.length === adj.length;
  }
  /* Parent of every module on the way back to the base (module 0). */
  function parents(adj) {
    var par = adj.map(function () { return -2; }), q = [0], i = 0, k;
    par[0] = -1;
    while (i < q.length) { var cur = q[i++]; for (k = 0; k < adj[cur].length; k++) { var j = adj[cur][k].j; if (par[j] === -2) { par[j] = cur; q.push(j); } } }
    return par;
  }


  /* ---------- Analytical helpers added by this repository (not in the demos) ---------- */
  var RMID = PHI;                                  /* midradius (centre to edge midpoint) in canonical coordinates */
  var HANDOVER = 2 * Math.PI - 3 * DIHEDRAL;       /* 10.30 deg: gap left by three dodecahedra around one edge */

  /* Tarjan (1972) articulation points of the contact graph. Empty result means 2-connected (no single point of failure). */
  function articulationPoints(adj) {
    var n = adj.length, disc = new Array(n).fill(-1), low = new Array(n).fill(0), isCut = new Array(n).fill(false), timer = 0;
    function dfs(u, parent) {
      disc[u] = low[u] = timer++;
      var children = 0, k;
      for (k = 0; k < adj[u].length; k++) {
        var v = adj[u][k].j;
        if (v === parent) continue;
        if (disc[v] >= 0) { low[u] = Math.min(low[u], disc[v]); }
        else {
          children++;
          dfs(v, u);
          low[u] = Math.min(low[u], low[v]);
          if (parent !== -1 && low[v] >= disc[u]) isCut[u] = true;
        }
      }
      if (parent === -1 && children > 1) isCut[u] = true;
    }
    for (var s = 0; s < n; s++) if (disc[s] < 0) dfs(s, -1);
    var out = [];
    for (var i = 0; i < n; i++) if (isCut[i]) out.push(i);
    return out;
  }

  /* For a module pivoting about edge edgeIdx of a face faceIdx of its parent: the face it lands on, and the two faces of the
     parent that touch the ends of the hinge edge. A 126.87 deg roll needs all three empty. */
  function hingeEndFaces(faceIdx, edgeIdx) {
    var e = ADJ[faceIdx][edgeIdx], ends = [], g;
    for (g = 0; g < 12; g++) {
      if (g === faceIdx || g === e.g) continue;
      if (F[g].indexOf(e.a) >= 0 || F[g].indexOf(e.b) >= 0) ends.push(g);
    }
    return { landFace: e.g, endFaces: ends };
  }

  /* Local (parent-only) filter. Uses only the parent's face occupancy; the swept-volume test is still required globally. */
  function localClearanceCheck(adj, parentId, faceOnParent, edgeIdx) {
    var h = hingeEndFaces(faceOnParent, edgeIdx);
    function occ(face) { return adj[parentId].some(function (c) { return c.fi === face; }); }
    var landOccupied = occ(h.landFace), endOccupied = h.endFaces.map(occ);
    if (landOccupied) return { mode: 'handover', landOccupied: true, endOccupied: endOccupied, localClear: true };
    if (endOccupied[0] || endOccupied[1]) return { mode: 'blocked', landOccupied: false, endOccupied: endOccupied, localClear: false };
    return { mode: 'roll', landOccupied: false, endOccupied: endOccupied, localClear: true };
  }

  function identity() { return [1, 0, 0, 0, 1, 0, 0, 0, 1]; }

  /* Golden Rhombus frame: two faces that share an edge have normals at 63.43 deg, so corner cells spaced 4*RIN apart along them,
     with one edge cell between each neighbouring pair, close with zero gap. Returns M x N rhombi of 8-cell loops. */
  function buildGoldenFrameLattice(M, Ncount, cornerR) {
    var R = cornerR || identity(), f1 = 0, f2 = ADJ[0][0].g;
    var n1 = mv(R, N[f1]), n2 = mv(R, N[f2]);
    var E1 = scl(n1, 4 * RIN), E2 = scl(n2, 4 * RIN), st = makeState(), corners = {}, edges = [], a, b;
    for (a = 0; a <= M; a++) for (b = 0; b <= Ncount; b++) {
      var t = add(scl(E1, a), scl(E2, b));
      corners[a + ',' + b] = addModule(st, R.slice(), t);
    }
    for (a = 0; a <= M; a++) for (b = 0; b <= Ncount; b++) {
      var base = st.mods[corners[a + ',' + b]];
      if (a < M) { var p1 = attachPose(base, faceToward(base, n1)); edges.push(addModule(st, p1.R, p1.t)); }
      if (b < Ncount) { var p2 = attachPose(base, faceToward(base, n2)); edges.push(addModule(st, p2.R, p2.t)); }
    }
    return { st: st, corners: corners, edges: edges, E1: E1, E2: E2 };
  }

  /* Golden Rhombohedron lattice: the three faces meeting at vertex 0 have pairwise normal angle 63.43 deg. */
  function buildGoldenRhombohedron3D(L, Mc, Nc, cornerR) {
    var R = cornerR || identity(), fs = [], f, i;
    for (f = 0; f < 12; f++) if (F[f].indexOf(0) >= 0) fs.push(f);
    var ns = fs.map(function (g) { return mv(R, N[g]); });
    var E = ns.map(function (n) { return scl(n, 4 * RIN); }), st = makeState(), ids = {}, a, b, c, lim = [L, Mc, Nc];
    for (a = 0; a <= L; a++) for (b = 0; b <= Mc; b++) for (c = 0; c <= Nc; c++) {
      ids[a + ',' + b + ',' + c] = addModule(st, R.slice(), add(add(scl(E[0], a), scl(E[1], b)), scl(E[2], c)));
    }
    for (a = 0; a <= L; a++) for (b = 0; b <= Mc; b++) for (c = 0; c <= Nc; c++) {
      var idx = [a, b, c], base = st.mods[ids[a + ',' + b + ',' + c]];
      for (i = 0; i < 3; i++) if (idx[i] < lim[i]) { var p = attachPose(base, faceToward(base, ns[i])); addModule(st, p.R, p.t); }
    }
    return { st: st, E1: E[0], E2: E[1], E3: E[2] };
  }

  var api = {
    RMID: RMID, HANDOVER: HANDOVER, articulationPoints: articulationPoints, hingeEndFaces: hingeEndFaces,
    localClearanceCheck: localClearanceCheck, buildGoldenFrameLattice: buildGoldenFrameLattice, buildGoldenRhombohedron3D: buildGoldenRhombohedron3D,
    identity: identity,
    PHI: PHI, V: V, N: N, F: F, ADJ: ADJ, OPP: OPP, EDGES: EDGES, RIN: RIN, RC: RC, EDGE: EDGE, ROLL: ROLL, DIHEDRAL: DIHEDRAL,
    sub: sub, add: add, scl: scl, dot: dot, cross: cross, len: len, nrm: nrm, mv: mv, mm: mm, axisAngle: axisAngle,
    worldVerts: worldVerts, collide: collide, makeState: makeState, addModule: addModule, cloneState: cloneState,
    attachPose: attachPose, faceToward: faceToward, flush: flush, contacts: contacts, sideOf: sideOf, hingeMove: hingeMove,
    posedAt: posedAt, commit: commit, sweepClear: sweepClear, anyOverlap: anyOverlap, connected: connected, parents: parents
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.DodecaCore = api;
})(typeof window !== 'undefined' ? window : this);
