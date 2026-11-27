# Edge-Pivoting Dodecahedral In-Space Self-Assembly

[![Verify Proofs](https://github.com/hadijannat/in-space-dodeca-assembly/actions/workflows/verify.yml/badge.svg)](https://github.com/hadijannat/in-space-dodeca-assembly/actions/workflows/verify.yml)
[![Live 3D Demos](https://img.shields.io/badge/3D%20Demos-GitHub%20Pages-D9481F)](https://hadijannat.github.io/in-space-dodeca-assembly/)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

An engineering and mathematical repository formalizing **arm-free, free-flyer-free in-space self-assembly** using identical regular dodecahedral cells that deploy and reconfigure solely by pivoting across shared pentagonal edges.

---

## Core Idea

Instead of deploying passive trusses from single-use hinges, relying on free-flying spacecraft rendezvous per tile, or dedicating external multi-DoF robotic manipulators, structural modules stay **mechanically connected at every instant**. Each transition uses two deterministic angles forced by regular dodecahedral geometry:

- **Face-to-face roll (`126.87°`):** A module pivots on an unoccupied shared edge of its parent until its leading face lands flat on the parent's neighbouring face ($\theta_{\text{roll}} = 2\pi - 2\theta_D = \arccos(-3/5)$).
- **Three-module hand-over (`10.30°`):** When a third module already sits on that neighbouring face around the shared edge, pivoting closes the $2\pi - 3\theta_D = \arccos(11\sqrt{5}/25)$ wedge and transfers the module smoothly to the neighbour.

---

## The Eight-Action Interlocked Protocol

Every physical move is executed as a fault-tolerant transaction implemented in [src/state-machine.js](src/state-machine.js) and detailed in [docs/01-concept-and-architecture.md](docs/01-concept-and-architecture.md):

| Action | Role | Key Safety Invariant / Mechanism |
|---|---|---|
| **1. Hold** | Keep two faces locked together with zero holding power | Passive over-center latch / electropermanent magnet (`HELD_ZERO_POWER`) |
| **2. Hinge** | Form a temporary pivot on a shared edge, then let go afterward | Dual-redundant hinge capture sensors (`hingeSensors[0] && hingeSensors[1]`) |
| **3. Release** | Open the mating face latch only after the hinge is confirmed | **Hard interlock:** rejects unlatch (`HINGE_LOST`) if either hinge sensor disagrees |
| **4. Drive** | Rotate by $126.87^\circ$ or $10.30^\circ$ and brake smoothly to rest | Minimum-jerk S-curve ($\dot{\theta}=0,\ddot{\theta}=0$ at landing); bilateral failover |
| **5. Align & Capture** | Guide the incoming face into place and latch it | $C_5$ kinematic alignment + flush check (`NEW_FACE_LOCKED`) before releasing hinge |
| **6. Sense** | Know hinge angle, latch state, and occupied neighbour faces | Dual-channel rotary angle, latch seating telemetry, face contact graph |
| **7. Check & Plan** | Confirm landing face + both hinge-end faces free and graph connected | Local 3-face filter + Tarjan cut-vertex guard + 3D swept SAT check |
| **8. Power & Talk** | Pass power and data across faces so either module can drive | $C_5$-symmetric power/data link enabling automatic parent/child motor failover |

---

## Verified Theorems & Prototype Evidence

All geometric and kinematic proofs run directly against the unmodified interactive 3D WebGL demos via `npm run verify`:

- **Golden Frame Deployment ([demos/self-assembling-golden-frame.html](demos/self-assembling-golden-frame.html)):**
  - `21` identical cells deploy from a compact stowed bundle (`9.780 × 10.055 × 12.167`) into a rigid $2 \times 2$ planar Golden Rhombus frame (`3.236 × 13.251 × 18.688`, exact uniform slab thickness $2\varphi = 3.236$).
  - `174` single-cell moves (`100` rolls of `126.87°` + `74` hand-overs of `10.30°`), **all 174 swept-clear at 1° SAT resolution**, overlap-free, and connected at every step (`max slot error = 3.11e-14`).
  - Closes four 8-cell loops at moves `54, 120, 133, 174` via corner-cell rolls; final graph has `24` contacts, minimum degree `2`, and `0` articulation points (**2-connected**).
- **Synchronous Flower-to-Tower ([demos/rolling-dodecahedra.html](demos/rolling-dodecahedra.html)):**
  - `20` cells transform across `39` parallel steps of `5` simultaneous moves (`195` total moves: `105` rolls + `90` hand-overs), all swept-clear at 1° and continuously connected.
- **Exact Closure Beyond $2 \times 2$:** Verified zero-gap, overlap-free, 2-connected Golden Rhombus planar lattices up to $4 \times 4$ (`65` cells, `80` contacts, `16` closed loops) and 3D Golden Rhombohedron space frames up to $2 \times 2 \times 2$ (`81` cells, `108` contacts).
- **Local 3-Face Blocking & Insertion Obstruction:** Exhaustively verified that exactly 3 of 11 remaining faces block a `126.87°` roll (`landFace` + 2 hinge-end faces), `0` of 10 remaining faces locally block a `10.30°` hand-over, and swinging an edge cell between two already-placed corners always collides at `55.1°` (`5/5` faces blocked).
- **Microgravity Inertia & Dynamics Scaling ([proofs/dynamics_analysis.py](proofs/dynamics_analysis.py)):** Exact closed-form solid ($I_{\text{cm}}^{\text{solid}} = m a^2 \frac{95+39\sqrt{5}}{300}$) and thin-shell ($I_{\text{hinge}}^{\text{shell}} \approx 2.725785\, m a^2$) inertia verified against 60-tetrahedron / 60-triangle integration (`< 1e-13`), yielding `0.44 J` (CubeSat-class) to `46.44 J` (Structural-bay-class) total rigid-body mechanical work across 174 moves.

---

## Interactive 3D Demos & Quick Start

- **Live Online (GitHub Pages):** **[https://hadijannat.github.io/in-space-dodeca-assembly/](https://hadijannat.github.io/in-space-dodeca-assembly/)**
- **Local Browser:** Open [demos/index.html](demos/index.html) in any WebGL-capable browser.

```bash
# Run all geometry, lattice closure, swept collision, safety interlock, dynamics, and link checks
npm run verify

# Run individual verification suites (zero external dependencies)
npm run verify:geometry
npm run verify:dynamics
npm run verify:links

# Verify registered DOIs in citations/references.bib against Crossref, DataCite, and Handle APIs (requires internet)
npm run verify:citations
```

---

## Repository Structure

| Path | Purpose |
|---|---|
| [demos/index.html](demos/index.html) | Launcher and overview for both interactive 3D WebGL prototypes |
| [demos/self-assembling-golden-frame.html](demos/self-assembling-golden-frame.html) | 21-cell $2 \times 2$ Golden Rhombus frame deployment (174 moves, $4 \times 4$ scale preview) |
| [demos/rolling-dodecahedra.html](demos/rolling-dodecahedra.html) | 20-cell synchronous Flower-to-Tower reshape + interactive click-to-roll mode |
| [src/dodeca-core.js](src/dodeca-core.js) | Canonical dodecahedral geometry, Householder attach rule, SAT swept checks, Tarjan cut-vertex check, and 2D/3D lattice builders |
| [src/state-machine.js](src/state-machine.js) | Executable 8-action safety-interlock state machine with dual hinge sensors and bilateral motor failover |
| [proofs/verify-all.js](proofs/verify-all.js) | 8 verification suites (32 executable checks) testing proofs against exact demo payloads |
| [proofs/dynamics_analysis.py](proofs/dynamics_analysis.py) | Closed-form inertia verification, minimum-jerk trajectories, illustrative sizing, and attitude reaction coupling |
| [proofs/verify-links.js](proofs/verify-links.js) | Relative Markdown/HTML link integrity, BibTeX key matching, and path hygiene check |
| [proofs/check-citations.js](proofs/check-citations.js) | Crossref, DataCite, and Handle API DOI verification script |
| [citations/references.bib](citations/references.bib) | 35 academic, space-agency, industrial, and standards BibTeX references |
| [citations/evidence-matrix.csv](citations/evidence-matrix.csv) | Action-by-action traceability matrix linking claims to citations and maturity status |
| [docs/01-concept-and-architecture.md](docs/01-concept-and-architecture.md) | System architecture, formal 8-action definitions, state/sequence diagrams, and $C_5$ symmetry |
| [docs/02-mathematical-proofs.md](docs/02-mathematical-proofs.md) | Formal derivations and proofs of Theorems 1–7 |
| [docs/03-hardware-and-action-matrix.md](docs/03-hardware-and-action-matrix.md) | Engineering mechanism trade study, closed-loop tolerance stack-up, and space standards alignment |
| [docs/04-literature-and-industrial-evidence.md](docs/04-literature-and-industrial-evidence.md) | Review of prior robotics/space programs and comparative positioning matrix |
| [docs/05-roadmap-and-open-problems.md](docs/05-roadmap-and-open-problems.md) | Engineering gap analysis and TRL 2 → TRL 6 maturation roadmap |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Contribution guidelines and verification checklist |
| [CITATION.cff](CITATION.cff) | Machine-readable repository citation metadata |

---

## How to Cite

Citation metadata is provided in [CITATION.cff](CITATION.cff) (supported natively by GitHub's **"Cite this repository"** button) and the complete literature bibliography is available in [citations/references.bib](citations/references.bib).

## License

Released under the [MIT License](LICENSE).
