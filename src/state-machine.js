/*
 * state-machine.js - executable model of the interlocked assembly protocol.
 *
 * One move (a roll of 126.87 deg or a hand-over of 10.30 deg) is a transaction through these states:
 *
 *   HELD_ZERO_POWER -> PRECHECK_CLEARED -> HINGE_CONFIRMED -> FACE_RELEASED -> (DRIVING) -> BRAKED_AT_LANDING
 *        ^                                                                                        |
 *        +------------- (release hinge) ------------ NEW_FACE_LOCKED <---- (align and capture) ---+
 *
 * The eight actions map onto it: Sense and Check/Plan (checkAndPlan), Power/Talk (link flag, checked at every step),
 * Hinge (engageHinge), Release (releaseFaceLatch), Drive (driveAndBrake), Align/Capture (alignAndCapture),
 * Hold (zero-power state at both ends). Hardware is abstracted to flags; the geometry is the real engine.
 */
'use strict';

class InterlockError extends Error {
  constructor(code, message) { super(message); this.name = 'InterlockError'; this.code = code; }
}

const S = Object.freeze({
  HELD: 'HELD_ZERO_POWER', PRECHECK: 'PRECHECK_CLEARED', HINGED: 'HINGE_CONFIRMED', RELEASED: 'FACE_RELEASED',
  DRIVING: 'DRIVING', BRAKED: 'BRAKED_AT_LANDING', LOCKED: 'NEW_FACE_LOCKED', ABORTED: 'ABORTED_SAFE_HOLD'
});

function inducedConnected(adj, set) {
  if (set.length <= 1) return true;
  const inSet = new Set(set), seen = new Set([set[0]]), queue = [set[0]];
  while (queue.length) {
    const u = queue.pop();
    for (const c of adj[u]) if (inSet.has(c.j) && !seen.has(c.j)) { seen.add(c.j); queue.push(c.j); }
  }
  return seen.size === set.length;
}

class AssemblyController {
  constructor(state, core) {
    this.st = state;
    this.C = core;
    this.trace = [];
    this.reset();
  }

  reset() {
    this.state = S.HELD;
    this.txn = null;
    this.hingeSensors = [false, false];     // two independent hinge-capture sensors
    this.faceLatchLocked = true;            // original face latch (zero power when locked)
    this.newFaceLatchLocked = false;
    this.newFaceAlignmentOk = false;
    this.powerDataLinkOk = true;            // power and data across the shared face
    this.hingeAngleRad = 0;
    this.driverOwner = null;                // 'moving' or 'parent': either module can drive
    this.motorFaults = { moving: false, parent: false };
    this.profile = null;
  }

  log(action, detail) { this.trace.push({ action, state: this.state, detail: detail || '' }); }

  need(state, what) {
    if (this.state !== state) throw new InterlockError('BAD_STATE', what + ' requires state ' + state + ' but controller is in ' + this.state);
  }

  /* Sense: neighbours and contact graph. */
  sense() {
    const adj = this.C.contacts(this.st);
    return { adj, connected: this.C.connected(adj), neighbours: adj.map((a) => a.map((c) => c.j)) };
  }

  /* Check and plan: landing face and both hinge-end faces free, swept volume clear, structure stays connected. */
  checkAndPlan(x, p, edgeIdx, opts) {
    opts = opts || {};
    this.need(S.HELD, 'checkAndPlan');
    const C = this.C, snapshot = this.sense();
    this.log('Sense', 'connected=' + snapshot.connected);
    if (!snapshot.connected) throw new InterlockError('NOT_CONNECTED', 'structure is already disconnected');
    if (!this.powerDataLinkOk) throw new InterlockError('LINK_DOWN', 'power/data link across the shared face is down');
    const adj = snapshot.adj, contact = adj[x].find((c) => c.j === p);
    if (!contact) throw new InterlockError('NO_CONTACT', 'module ' + x + ' is not attached to module ' + p);
    const mv = C.hingeMove(this.st, adj, x, p, edgeIdx, !!opts.solo);
    if (!mv) throw new InterlockError('NO_LANDING', 'no landing face for this hinge, or x and p are joined another way');
    const local = C.localClearanceCheck(adj, p, contact.fj, edgeIdx);
    if (!local.localClear) throw new InterlockError('LOCAL_BLOCKED', 'a face at the end of the hinge edge on the parent is occupied');
    const moving = new Set(mv.ids), rest = [];
    for (let i = 0; i < adj.length; i++) if (!moving.has(i)) rest.push(i);
    if (!inducedConnected(adj, rest)) throw new InterlockError('DISCONNECTS_DURING', 'the modules left behind would be cut apart while x hinges');
    if (!C.sweepClear(this.st, [mv], 2, 1e-6)) throw new InterlockError('SWEPT_COLLISION', 'swept volume hits another module');
    const after = C.cloneState(this.st);
    C.commit(after, mv, 1);
    if (!C.connected(C.contacts(after)) || C.anyOverlap(after, 1e-6)) throw new InterlockError('BAD_END_STATE', 'end state is disconnected or overlapping');
    this.txn = { x, p, edgeIdx, mv, local, mode: Math.abs(mv.th) > 0.5 ? 'roll' : 'handover' };
    this.state = S.PRECHECK;
    this.log('CheckAndPlan', this.txn.mode + ' ' + (Math.abs(mv.th) * 180 / Math.PI).toFixed(2) + ' deg, hinge-end faces free');
    return this.txn;
  }

  /* Hinge: needs both sensors to confirm before anything is released. */
  engageHinge(sensorA, sensorB) {
    this.need(S.PRECHECK, 'engageHinge');
    if (!this.powerDataLinkOk) throw new InterlockError('LINK_DOWN', 'cannot engage hinge without power/data link');
    this.hingeSensors = [!!sensorA, !!sensorB];
    if (!(sensorA && sensorB)) throw new InterlockError('HINGE_NOT_CONFIRMED', 'both hinge sensors must confirm capture; face latch stays closed');
    this.state = S.HINGED;
    this.log('Hinge', 'both sensors confirm; face latch still closed');
    return this.state;
  }

  injectHingeSensorFault(index) { this.hingeSensors[index] = false; }

  /* Release: the face latch opens only after the hinge is confirmed, and only while both sensors still agree. */
  releaseFaceLatch() {
    this.need(S.HINGED, 'releaseFaceLatch');
    if (!(this.hingeSensors[0] && this.hingeSensors[1])) throw new InterlockError('HINGE_LOST', 'hinge sensors disagree; face latch must not open');
    if (!this.powerDataLinkOk) throw new InterlockError('LINK_DOWN', 'cannot release without link');
    this.faceLatchLocked = false;
    this.state = S.RELEASED;
    this.log('Release', 'face latch opened after hinge confirmed');
    return this.state;
  }

  /* Drive and brake: either module can drive. Minimum-jerk profile, so rate and acceleration are both zero at landing. */
  driveAndBrake(preference, durationS) {
    this.need(S.RELEASED, 'driveAndBrake');
    if (!this.powerDataLinkOk) throw new InterlockError('LINK_DOWN', 'cannot coordinate drive without link');
    const pref = preference === 'parent' ? 'parent' : 'moving', other = pref === 'moving' ? 'parent' : 'moving';
    let driver = null;
    if (!this.motorFaults[pref]) driver = pref; else if (!this.motorFaults[other]) driver = other;
    if (!driver) {
      this.faceLatchLocked = true;        // nothing has moved yet: re-close the original face latch
      this.state = S.ABORTED;
      this.log('Drive', 'both actuators faulted; face latch re-closed, nothing moved');
      return { ok: false, aborted: true, state: this.state };
    }
    this.driverOwner = driver;
    this.state = S.DRIVING;
    const th = this.txn.mv.th, T = durationS || 20, steps = 2000;
    let peakRate = 0, peakAcc = 0, rate = 0, acc = 0, u;
    for (let k = 0; k <= steps; k++) {
      u = k / steps;
      rate = (th / T) * (30 * u * u - 60 * u * u * u + 30 * u * u * u * u);
      acc = (th / (T * T)) * (60 * u - 180 * u * u + 120 * u * u * u);
      peakRate = Math.max(peakRate, Math.abs(rate)); peakAcc = Math.max(peakAcc, Math.abs(acc));
    }
    this.profile = { durationS: T, peakRate, peakAcc, endRate: rate, endAcc: acc };
    this.hingeAngleRad = th;
    this.state = S.BRAKED;
    this.log('Drive', 'driven by ' + driver + ' module; braked to zero rate at ' + (th * 180 / Math.PI).toFixed(2) + ' deg');
    return { ok: true, driver, state: this.state, profile: this.profile };
  }

  recoverFromAbort() {
    this.need(S.ABORTED, 'recoverFromAbort');
    this.hingeSensors = [false, false];
    this.txn = null;
    this.state = S.HELD;
    this.log('Hold', 'recovered to zero-power hold');
  }

  /* Align and capture: commit the pose only when alignment and latch both confirm and the faces really lie flush. */
  alignAndCapture(alignmentConfirmed, latchConfirmed) {
    this.need(S.BRAKED, 'alignAndCapture');
    this.newFaceAlignmentOk = !!alignmentConfirmed;
    if (!(alignmentConfirmed && latchConfirmed)) throw new InterlockError('CAPTURE_NOT_CONFIRMED', 'alignment and latch must both confirm; hinge stays engaged');
    this.C.commit(this.st, this.txn.mv, 1);
    const adj = this.C.contacts(this.st), flush = adj[this.txn.x].some((c) => c.j === this.txn.mv.land);
    if (!flush) throw new InterlockError('NOT_FLUSH', 'landing face is not flush after commit');
    this.newFaceLatchLocked = true;
    this.state = S.LOCKED;
    this.log('AlignAndCapture', 'new face flush and latched');
    return this.state;
  }

  /* Let go of the temporary hinge, but only once the new face is latched. */
  releaseHinge() {
    this.need(S.LOCKED, 'releaseHinge');
    if (!this.newFaceLatchLocked || !this.newFaceAlignmentOk) throw new InterlockError('NEW_FACE_NOT_LOCKED', 'new face must be latched before the hinge is released');
    const t = this.txn;
    this.hingeSensors = [false, false];
    this.faceLatchLocked = true;
    this.newFaceLatchLocked = false;
    this.newFaceAlignmentOk = false;
    this.txn = null;
    this.state = S.HELD;
    this.log('Hold', 'hinge released; held with no power');
    return t;
  }

  /* Whole cycle. Returns an audit trace; a refused move throws InterlockError, an aborted drive returns ok: false. */
  executeMove(x, p, edgeIdx, opts) {
    opts = opts || {};
    this.trace = [];
    if (opts.motorFaults) this.motorFaults = Object.assign({ moving: false, parent: false }, opts.motorFaults);
    const sensors = opts.sensors || [true, true];
    this.checkAndPlan(x, p, edgeIdx, opts);
    const mode = this.txn.mode, angleDeg = Math.abs(this.txn.mv.th) * 180 / Math.PI;
    this.engageHinge(sensors[0], sensors[1]);
    this.releaseFaceLatch();
    const drive = this.driveAndBrake(opts.driverPreference, opts.durationS);
    if (!drive.ok) return { ok: false, aborted: true, mode, angleDeg, trace: this.trace, state: this.state };
    this.alignAndCapture(opts.alignOk !== false, opts.latchOk !== false);
    this.releaseHinge();
    return { ok: true, mode, angleDeg, driver: drive.driver, profile: drive.profile, trace: this.trace, state: this.state };
  }
}

module.exports = { AssemblyController, InterlockError, STATES: S, inducedConnected };
