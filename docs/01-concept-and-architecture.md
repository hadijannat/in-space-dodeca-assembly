# Concept and Eight-Action Assembly Architecture

## 1. Concept Thesis

This repository formalizes an **arm-free, free-flyer-free in-space self-assembly architecture** built from identical regular dodecahedral structural cells. Modules launch in a compact, face-latched bundle and reconfigure into rigid planar or 3D space frames strictly by **pivoting across shared pentagonal edges**. Every module remains mechanically attached to the parent structure at every instant of deployment: no external manipulator arm is required, and no cell ever detaches into free flight.

Two interactive 3D WebGL prototypes in this repository motivate and demonstrate the kinematics:

- [Self-Assembling Golden Frame](../demos/self-assembling-golden-frame.html): 21 identical dodecahedral cells deploy sequentially from a stowed launch bundle into a rigid $2 \times 2$ planar Golden Rhombus frame across 174 single-cell edge pivots (100 rolls and 74 hand-overs), closing four 8-cell structural loops.
- [Rolling Dodecahedra](../demos/rolling-dodecahedra.html): 20 identical dodecahedra reshape synchronously from an open 5-petal Flower into a braced 5-legged Tower across 39 parallel steps (5 concurrent moves per step; 195 individual moves).

---

## 2. The Eight Primitive Actions

Every elementary motion — either a $126.87^\circ$ face-to-face **roll** onto an adjacent face of the same parent or a $10.30^\circ$ **hand-over** onto an adjacent third module sharing the hinge edge — is executed as a strictly interlocked transaction composed of eight primitive actions. The executable model of this protocol lives in [state-machine.js](../src/state-machine.js).

| # | Action | Operational Definition | Preconditions | Postconditions & Safety Invariant | Software / Hardware Mapping |
|---|---|---|---|---|---|
| 1 | **Hold** | Keep two mating pentagonal faces locked together with zero holding power (`HELD_ZERO_POWER`). | Faces flush and aligned; latch mechanically seated or EPM flux latched. | Passive structural load path maintained with zero quiescent actuator power. | `STATES.HELD` in [state-machine.js](../src/state-machine.js) |
| 2 | **Hinge** | Form a temporary rotational pivot along the selected shared pentagonal edge (`engageHinge`), and release it only after landing (`releaseHinge`). | `PRECHECK_CLEARED` and bilateral `powerDataLinkOk`. | Dual-redundant hinge sensors (`hingeSensors[0] && hingeSensors[1]`) must independently confirm capture (`HINGE_CONFIRMED`). | `engageHinge()`, `releaseHinge()` |
| 3 | **Release** | Open the mating face latch ONLY after the shared-edge hinge is positively confirmed (`releaseFaceLatch`). | State is `HINGE_CONFIRMED`; both hinge sensors agree; link healthy. | **Hard interlock:** throws `InterlockError` (`HINGE_LOST` / `BAD_STATE`) on single-sensor disagreement; zero free-flying window. | `releaseFaceLatch()` |
| 4 | **Drive** | Rotate the moving module (and any carried subtree) by $\pm 126.87^\circ$ or $\pm 10.30^\circ$ about the edge axis and brake smoothly to rest before landing (`driveAndBrake`). | State is `FACE_RELEASED`; at least one of `{moving, parent}` actuators healthy. | Minimum-jerk S-curve brings terminal angular velocity and acceleration to zero; automatic bilateral failover if one motor faults, or safe latch re-closure (`ABORTED_SAFE_HOLD`) if both fault. | `driveAndBrake()` |
| 5 | **Align and Capture** | Guide the incoming leading face into registration with the target face, verify seating, and engage the new zero-power face latch (`alignAndCapture`). | State is `BRAKED_AT_LANDING`; both alignment and latch sensors confirm. | Geometric pose committed only after capture confirmation and verified flush contact (`flush()`); transitions to `NEW_FACE_LOCKED`. | `alignAndCapture()`, `flush()` |
| 6 | **Sense** | Measure hinge rotation angle, latch state, hinge engagement, alignment, and local face-by-face neighbour occupancy (`sense`). | Active power/telemetry bus across connected structure. | Provides real-time contact graph `adj`, dual hinge sensor state, and end-of-travel status per mechanism standards. | `sense()`, `contacts()` |
| 7 | **Check and Plan** | Verify before releasing any face latch that the landing face and both hinge-end faces are free (for a roll), the swept trajectory is collision-free, and the structure stays connected (`checkAndPlan`). | State is `HELD_ZERO_POWER`; global graph connected; link active. | Rejects blocked hinge-end moves (`LOCAL_BLOCKED`), cut-vertex breaks (`DISCONNECTS_DURING`), or swept collisions (`SWEPT_COLLISION`). | `checkAndPlan()`, `localClearanceCheck()`, `sweepClear()` |
| 8 | **Power and Talk** | Conduct electrical power and bidirectional command/telemetry across mated faces (and across the edge hinge during motion) so either module can drive (`powerDataLinkOk`). | Mated face or active edge bridge intact. | Enables bilateral actuation ownership (`moving` or `parent` failover) and coordinated multi-module step synchronization. | `powerDataLinkOk`, `driverOwner` failover |

---

## 3. Interlocked Transaction State Machine

To prevent accidental detachment in orbit, no single sensor fault or premature command may open a face latch without a mechanically confirmed pivot, and no temporary hinge may open until the newly mated face is positively latched.

```mermaid
stateDiagram-v2
    [*] --> HELD_ZERO_POWER
    HELD_ZERO_POWER --> PRECHECK_CLEARED : "checkAndPlan (Sense + Check)"
    PRECHECK_CLEARED --> HINGE_CONFIRMED : "engageHinge (Sensor A and B)"
    HINGE_CONFIRMED --> FACE_RELEASED : "releaseFaceLatch (Interlock)"
    FACE_RELEASED --> DRIVING : "driveAndBrake (Primary or Failover)"
    FACE_RELEASED --> ABORTED_SAFE_HOLD : "Both actuators faulted (re-latch)"
    DRIVING --> BRAKED_AT_LANDING : "Zero-rate S-curve landing"
    BRAKED_AT_LANDING --> NEW_FACE_LOCKED : "alignAndCapture (Align + Latch)"
    NEW_FACE_LOCKED --> HELD_ZERO_POWER : "releaseHinge (New face locked)"
    ABORTED_SAFE_HOLD --> HELD_ZERO_POWER : "recoverFromAbort"
```

### Key Safety Invariants (Verified in [verify-all.js](../proofs/verify-all.js) Suite 7)

1. **Zero Free-Flying Interval**: Because `HELD_ZERO_POWER -> ... -> HINGE_CONFIRMED` precedes `releaseFaceLatch()`, and `alignAndCapture()` (`NEW_FACE_LOCKED`) precedes `releaseHinge()`, the two modules share either a locked face, a locked edge hinge, or both at every instant.
2. **Dual-Sensor Hinge Gate**: `releaseFaceLatch()` re-checks both `hingeSensors[0]` and `hingeSensors[1]` immediately prior to unlatching; losing either sensor aborts with `HINGE_LOST` while `faceLatchLocked` remains `true`.
3. **Bilateral Actuator Redundancy**: If the moving cell's edge/hinge drive faults while the link is healthy, `driveAndBrake()` transparently transfers drive authority to the stationary parent module (`driverOwner = 'parent'`). If both fail prior to unlatching motion, the controller re-engages the original face latch and enters `ABORTED_SAFE_HOLD`.

---

## 4. Bilateral Coordination Sequence ("Either One Can Drive")

```mermaid
sequenceDiagram
    participant Planner as "Check and Plan (Host / Cluster)"
    participant Parent as "Parent Module P"
    participant Moving as "Moving Module X"

    Planner->>Parent: "Sense face occupancy & link health"
    Planner->>Moving: "Compute hingeMove + swept SAT check"
    Moving->>Parent: "Power & Talk: request edge hinge"
    Parent-->>Moving: "Engage shared edge hinge"
    Parent->>Planner: "Hinge Sensor A = LOCKED"
    Moving->>Planner: "Hinge Sensor B = LOCKED"
    Planner->>Parent: "Both confirmed -> Release face latch"
    alt Primary motor healthy
        Moving->>Moving: "Drive S-curve and brake to zero"
    else Moving motor faulted (Power & Talk failover)
        Moving-->>Parent: "Fault flag over shared bus"
        Parent->>Moving: "Parent drives hinge S-curve and brakes"
    end
    Moving->>Parent: "Align & Capture new landing face"
    Parent-->>Moving: "Confirm flush contact & zero-power latch"
    Moving->>Parent: "Release temporary edge hinge -> Hold"
```

---

## 5. Pentagonal Symmetry and Edge-Sharing Topology

A regular dodecahedron has **12 congruent regular pentagonal faces**, **30 edges** (5 bounding each face), and **20 vertices** (3 edges meeting at each vertex).

1. **Five-Fold Face Androgyny ($C_5$ Symmetry)**: Because Householder-inversion attachment (Theorem 3 in [02-mathematical-proofs.md](02-mathematical-proofs.md)) and arbitrary sequence rolls can mate any pentagonal face to another in any of the 5 rotational alignments spaced by $72^\circ$, every face interface must be **$C_5$-symmetric and genderless (androgynous)** across mechanical latching, alignment features, power transfer, and data channels.
2. **Three-Way Edge Meeting**: Around any single edge of a regular dodecahedron, two attached cells span $2 \times 116.565^\circ = 233.130^\circ$, leaving a $126.870^\circ$ exterior sector for a **roll**; three cells around one edge span $3 \times 116.565^\circ = 349.695^\circ$, leaving a $10.305^\circ$ wedge closed by a **hand-over**. Never can four regular dodecahedra share an edge without overlap.
3. **Graph Connectivity**: All cells in a valid structure form a contact graph $G(t) = (V, E(t))$ whose edges represent flush latched faces. Planning guarantees $G(t)$ stays connected throughout deployment and converges to a **2-connected** frame (`articulationPoints(adj) == []`) once loops close.
