<div align="center">

<a href="https://hadijannat.github.io/in-space-dodeca-assembly/">
  <img src="assets/hero-banner.svg" alt="Edge-Pivoting Dodecahedral In-Space Self-Assembly" width="100%">
</a>

<br>

[![Verify Proofs](https://github.com/hadijannat/in-space-dodeca-assembly/actions/workflows/verify.yml/badge.svg)](https://github.com/hadijannat/in-space-dodeca-assembly/actions/workflows/verify.yml)
[![Live 3D Demos](https://img.shields.io/badge/3D%20Demos-GitHub%20Pages-D9481F)](https://hadijannat.github.io/in-space-dodeca-assembly/)
[![Checks Passing](https://img.shields.io/badge/Proof%20Suites-32%2F32%20Passing-2E7D83)](proofs/verify-all.js)
[![Evidence Base](https://img.shields.io/badge/Cited%20Sources-35%20Verified-2B4A73)](citations/references.bib)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Citation](https://img.shields.io/badge/Cite-CITATION.cff-informational)](CITATION.cff)

<p>
  <strong><a href="https://hadijannat.github.io/in-space-dodeca-assembly/">Launch Live 3D Demos</a></strong>
  &nbsp;·&nbsp;
  <strong><a href="docs/01-concept-and-architecture.md">8-Action Protocol</a></strong>
  &nbsp;·&nbsp;
  <strong><a href="docs/02-mathematical-proofs.md">Mathematical Proofs</a></strong>
  &nbsp;·&nbsp;
  <strong><a href="docs/03-hardware-and-action-matrix.md">Hardware Matrix</a></strong>
  &nbsp;·&nbsp;
  <strong><a href="docs/04-literature-and-industrial-evidence.md">Literature &amp; Citations</a></strong>
</p>

</div>

---

## Watch It Self-Assemble in 3D

Every move below runs **strictly by pivoting across shared edges** — no robotic arm, no free-flying thrusters, and no single-use deployment hinges. Both animations are rendered directly from the verified kinematics in [`src/dodeca-core.js`](src/dodeca-core.js) and the live WebGL demos.

<table>
  <tr>
    <td width="50%" align="center" valign="top">
      <a href="https://hadijannat.github.io/in-space-dodeca-assembly/self-assembling-golden-frame.html">
        <img src="assets/golden-frame-assembly.gif" alt="21-cell Golden Frame self-assembly animation" width="100%">
      </a>
      <br>
      <strong><a href="https://hadijannat.github.io/in-space-dodeca-assembly/self-assembling-golden-frame.html">Self-Assembling Golden Frame (Interactive 3D)</a></strong>
      <br>
      <sub><code>21 cells</code> · <code>174 moves</code> (100 rolls + 74 hand-overs) · closes <strong>4 rigid 8-cell loops</strong> from a compact stowed bundle</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <a href="https://hadijannat.github.io/in-space-dodeca-assembly/rolling-dodecahedra.html">
        <img src="assets/rolling-dodecahedra.gif" alt="20-cell synchronous Flower-to-Tower animation" width="100%">
      </a>
      <br>
      <strong><a href="https://hadijannat.github.io/in-space-dodeca-assembly/rolling-dodecahedra.html">Rolling Dodecahedra: Flower → Tower (Interactive 3D)</a></strong>
      <br>
      <sub><code>20 cells</code> · <code>39 × 5 sync steps</code> (105 rolls + 90 hand-overs) · click any module in the browser to roll it by hand</sub>
    </td>
  </tr>
</table>

---

## Why This Works (And Why Regular Dodecahedra Are Surprising)

- **Zero free-flying debris or RPO collision risk:** Every cell holds a locked face, a confirmed edge hinge, or both at every instant — eliminating plume impingement, propellant limits, and free-flyer capture failures.
- **No dedicated assembly arm bottleneck:** Locomotion lives symmetrically in the modules themselves; either cell on a shared edge can drive, giving built-in actuator failover over the inter-face bus.
- **Regular dodecahedra do not tile solid space — yet close exact zero-gap frames:** Two adjacent faces meet at $\theta_D = \arccos(-1/\sqrt{5}) \approx 116.57^\circ$, forcing every assembly step into exactly two deterministic angles and producing exact $63.43^\circ / 116.57^\circ$ **Golden Rhombus** (2D) and **Golden Rhombohedron** (3D) structural loops via the Householder involution $H_n = 2nn^T - I$ ($H_n^2 = I$).

<div align="center">
  <img src="assets/pivot-geometry.svg" alt="Exact 126.87 degree face-to-face roll and 10.30 degree three-cell hand-over geometry" width="100%">
</div>

---

## The Eight-Action Interlocked Protocol

Every `126.87°` roll and `10.30°` hand-over executes as a guarded state-machine transaction ([`src/state-machine.js`](src/state-machine.js)) ensuring **no face latch ever opens before its temporary edge hinge is doubly confirmed**, and **no hinge ever releases until the landing face locks flush**.

```mermaid
stateDiagram-v2
    [*] --> HELD_ZERO_POWER
    HELD_ZERO_POWER --> PRECHECK_CLEARED : "7. Check & Plan (6. Sense + 3-face + SAT)"
    PRECHECK_CLEARED --> HINGE_CONFIRMED : "2. Hinge (Dual Sensor A & B confirmed)"
    HINGE_CONFIRMED --> FACE_RELEASED : "3. Release (Hard sensor interlock)"
    FACE_RELEASED --> DRIVING : "4. Drive + 8. Power & Talk (Bilateral failover)"
    FACE_RELEASED --> ABORTED_SAFE_HOLD : "Dual motor fault (re-close latch)"
    DRIVING --> BRAKED_AT_LANDING : "Zero-rate S-curve brake"
    BRAKED_AT_LANDING --> NEW_FACE_LOCKED : "5. Align & Capture (Flush + latch)"
    NEW_FACE_LOCKED --> HELD_ZERO_POWER : "1. Hold (Release hinge, zero power)"
    ABORTED_SAFE_HOLD --> HELD_ZERO_POWER : "Recover safely"
```

| # | Action | Role in Assembly | Safety Invariant / Mechanism |
|---|---|---|---|
| **1** | **Hold** | Lock two mating pentagonal faces with zero holding power | Passive over-center mechanical latch / electropermanent magnet (`HELD_ZERO_POWER`) |
| **2** | **Hinge** | Form a temporary pivot on a shared edge, then let go afterward | Dual independent capture sensors (`hingeSensors[0] && hingeSensors[1]`) |
| **3** | **Release** | Open the mating face latch only after the hinge is confirmed | **Hard interlock:** throws `HINGE_LOST` if either hinge sensor disagrees |
| **4** | **Drive** | Rotate $\pm 126.87^\circ$ or $\pm 10.30^\circ$ and brake smoothly to rest | Minimum-jerk quintic S-curve ($\dot{\theta}=0,\ddot{\theta}=0$ at landing); parent/child failover |
| **5** | **Align & Capture** | Guide the incoming face into place and latch it | $C_5$ kinematic alignment + flush contact check (`NEW_FACE_LOCKED`) before hinge release |
| **6** | **Sense** | Measure hinge angle, latch state, and occupied neighbour faces | Dual-channel angle encoders, latch-seated telemetry, live contact graph |
| **7** | **Check & Plan** | Confirm landing face + both hinge-end faces free and graph connected | Local 3-face filter + Tarjan articulation-point check + 3D swept SAT check |
| **8** | **Power & Talk** | Pass power and data across faces so either module can drive | $C_5$-symmetric power/data interface enabling automatic actuator failover |

---

## Verified Theorems & Numbers at a Glance

Every result below is verified against the unmodified demo payloads (`node proofs/verify-all.js` and `python3 proofs/dynamics_analysis.py`):

| Result | Exact Value / Scope | Proof & Verification |
|---|---|---|
| **Exact Roll & Hand-Over Angles** | $\theta_{\text{roll}} = \arccos(-3/5) = 126.8699^\circ$; $\theta_{\text{hand}} = \arccos(11\sqrt{5}/25) = 10.3048^\circ$ | [Theorem 2](docs/02-mathematical-proofs.md#theorem-2--exact-kinematic-pivot-angles-12687circ-and-1030circ) · Suite 1 |
| **Golden Frame Replay (21 cells)** | `174` moves (`100` rolls, `74` hand-overs), 100% swept-clear at $1^\circ$ SAT, `max error = 3.11e-14`, `0` cut vertices | [Theorem 3](docs/02-mathematical-proofs.md#theorem-3--zero-gap-closure-of-2d-golden-rhombus-and-3d-golden-rhombohedron-lattices) · Suite 3 |
| **Rolling Dodecahedra (20 cells)** | `39` synchronous 5-petal steps (`195` moves: `105` rolls, `90` hand-overs), 100% swept-clear & connected | [Theorem 6](docs/02-mathematical-proofs.md#theorem-6--microgravity-inertia-minimum-jerk-braking-and-reaction-coupling) · Suite 4 |
| **Multi-Scale 2D & 3D Closure** | Planar frames up to $4\times 4$ (`65` cells, `80` contacts, `16` loops); 3D rhombohedra up to $2\times 2\times 2$ (`81` cells, `108` contacts) | Suite 2 (`< 1e-14`) |
| **Local 3-Face Blocking Rule** | Exact `3/11` parent faces block a $126.87^\circ$ roll (`landFace` + 2 hinge-end faces); `0/10` locally block a $10.30^\circ$ hand-over | [Theorem 4](docs/02-mathematical-proofs.md#theorem-4--local-3-face-blocking-rule-rolls-vs-hand-overs) · Suite 5 |
| **Edge-Insertion Obstruction** | Swinging an edge cell between two placed corners collides at **`55.1°`** across all `5/5` faces — corners must close loops (`54, 120, 133, 174`) | [Theorem 5](docs/02-mathematical-proofs.md#theorem-5--edge-cell-insertion-obstruction-and-corner-cell-loop-closure) · Suite 6 |
| **Exact Isotropic Inertia & Work** | $I_{\text{cm}}^{\text{solid}} = m a^2 \frac{95+39\sqrt{5}}{300}$; $I_{\text{hinge}}^{\text{shell}} \approx 2.7258\, m a^2$; `0.44 J` (CubeSat) to `46.44 J` (Structural-bay) rigid-body work over 174 moves | [`dynamics_analysis.py`](proofs/dynamics_analysis.py) |

---

## Deep Dives

<details>
<summary><strong>Compare against NASA ARMADAS, MIT TESSERAE, ElectroVoxel, HOTDOCK, iSSI &amp; M-Blocks</strong></summary>

| System | Assembly Mechanism | External Arm? | Free-Flying Risk? | Key Difference vs. This Concept |
|---|---|---|---|---|
| **This Concept** | Edge-pivoting regular dodecahedra ($126.87^\circ$ / $10.30^\circ$) | **No** | **None** | Continuously connected, deterministic 2-angle kinematics, zero-gap 2D/3D open-cell loops |
| **MIT / Aurelia TESSERAE** | Free-flying buckyball tiles with EPM faces | No | Yes | Relies on unconnected microgravity docking rather than tethered edge pivots |
| **NASA ARMADAS** | Inchworm robots assemble passive lattice voxels | Uses walkers | Minimal | Separates passive voxels from specialized walking assemblers |
| **MOSAR / HOTDOCK &amp; iBOSS / iSSI** | 6/7-DoF manipulator relocates modular boxes | Yes | None | High-TRL space interconnects (ISS heritage on iSSI), gated by arm mass and reach |
| **MIT ElectroVoxel &amp; M-Blocks** | Edge-pivoting cubes (electromagnets / flywheels) | No | M-Blocks can jump | Orthogonal cubic grid; validated untethered electromagnetic pivoting in parabolic flight |
| **Xerox PARC Proteo &amp; EPFL Mori3** | Rhombic dodecahedra / origami polygon meshes | No | None | Closest morphological precursors (`Proteo` tiles solid space; `Mori3` folds flat polygons) |

Full 35-source synthesis & action traceability matrix: [docs/04-literature-and-industrial-evidence.md](docs/04-literature-and-industrial-evidence.md) and [`citations/evidence-matrix.csv`](citations/evidence-matrix.csv).

</details>

<details>
<summary><strong>Quick Start &amp; Local Verification Commands (Zero External Dependencies)</strong></summary>

Requires **Node.js 18+** and **Python 3.10+** (no third-party packages required):

```bash
# Run all geometry, lattice closure, swept SAT collision, interlock, dynamics, and link checks
npm run verify

# Run individual verification suites
npm run verify:geometry     # 8 suites, 32 checks in proofs/verify-all.js
npm run verify:dynamics     # Exact 60-tet/60-tri inertia & sizing in proofs/dynamics_analysis.py
npm run verify:links        # Link integrity, BibTeX key matching, and path hygiene

# Verify registered DOIs against Crossref, DataCite & Handle APIs (requires internet)
npm run verify:citations
```

To re-render the 3D GIF animations from the demo payloads (requires Python `numpy`, `pillow`, and `ffmpeg`):

```bash
python3 scripts/render_animations.py
```

</details>

<details>
<summary><strong>Complete Repository Map (Code, Proofs, Docs, Citations &amp; Demos)</strong></summary>

| Path | Purpose |
|---|---|
| [`demos/index.html`](demos/index.html) | Launcher and overview for both interactive 3D WebGL prototypes ([live site](https://hadijannat.github.io/in-space-dodeca-assembly/)) |
| [`demos/self-assembling-golden-frame.html`](demos/self-assembling-golden-frame.html) | 21-cell $2 \times 2$ Golden Rhombus frame deployment (174 moves, $4 \times 4$ scale preview) |
| [`demos/rolling-dodecahedra.html`](demos/rolling-dodecahedra.html) | 20-cell synchronous Flower-to-Tower reshape + interactive click-to-roll mode |
| [`src/dodeca-core.js`](src/dodeca-core.js) | Canonical dodecahedral geometry, Householder attach rule, SAT swept checks, Tarjan cut-vertex check, 2D/3D lattice builders |
| [`src/state-machine.js`](src/state-machine.js) | Executable 8-action safety-interlock state machine with dual hinge sensors and bilateral motor failover |
| [`proofs/verify-all.js`](proofs/verify-all.js) | 8 verification suites (32 executable checks) testing proofs against exact demo payloads |
| [`proofs/dynamics_analysis.py`](proofs/dynamics_analysis.py) | Closed-form inertia verification, minimum-jerk trajectories, illustrative sizing, and attitude reaction coupling |
| [`proofs/verify-links.js`](proofs/verify-links.js) | Relative Markdown/HTML link integrity, BibTeX key matching, and path hygiene check |
| [`proofs/check-citations.js`](proofs/check-citations.js) | Crossref, DataCite, and Handle API DOI verification script |
| [`scripts/render_animations.py`](scripts/render_animations.py) | Reproducible 2×-supersampled 3D GIF renderer driven by exact demo payloads |
| [`citations/references.bib`](citations/references.bib) | 35 academic, space-agency, industrial, and standards BibTeX references |
| [`citations/evidence-matrix.csv`](citations/evidence-matrix.csv) | Action-by-action traceability matrix linking claims to citations and maturity status |
| [`docs/01-concept-and-architecture.md`](docs/01-concept-and-architecture.md) | System architecture, formal 8-action definitions, state/sequence diagrams, and $C_5$ symmetry |
| [`docs/02-mathematical-proofs.md`](docs/02-mathematical-proofs.md) | Formal derivations and proofs of Theorems 1–7 |
| [`docs/03-hardware-and-action-matrix.md`](docs/03-hardware-and-action-matrix.md) | Engineering mechanism trade study, closed-loop tolerance stack-up, and space standards alignment |
| [`docs/04-literature-and-industrial-evidence.md`](docs/04-literature-and-industrial-evidence.md) | Review of prior robotics/space programs and comparative positioning matrix |
| [`docs/05-roadmap-and-open-problems.md`](docs/05-roadmap-and-open-problems.md) | Engineering gap analysis and TRL 2 → TRL 6 maturation roadmap |
| [`CONTRIBUTING.md`](CONTRIBUTING.md) | Contribution guidelines and verification checklist |
| [`CITATION.cff`](CITATION.cff) | Machine-readable repository citation metadata |

</details>

<details>
<summary><strong>How to Cite (CITATION.cff &amp; BibTeX)</strong></summary>

Citation metadata is provided in [`CITATION.cff`](CITATION.cff) (supported natively by GitHub's **"Cite this repository"** button):

```bibtex
@software{jannatabaadi2026dodeca,
  author  = {Jannatabaadi, MHadi},
  title   = {Edge-Pivoting Dodecahedral In-Space Self-Assembly},
  year    = {2026},
  version = {1.0.0},
  url     = {https://github.com/hadijannat/in-space-dodeca-assembly}
}
```

</details>

---

<div align="center">
  <sub>Released under the <a href="LICENSE">MIT License</a> · Verified automatically on every push via <a href=".github/workflows/verify.yml">GitHub Actions</a></sub>
</div>
