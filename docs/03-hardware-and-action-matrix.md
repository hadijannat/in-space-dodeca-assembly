# Hardware Realization and Eight-Action Engineering Matrix

This document maps each of the eight primitive actions onto physical spacecraft mechanisms, heritage hardware, and space-qualification standards. **Important distinction:** existing space interfaces (`HOTDOCK`, `iSSI`, `SIROM`, `IDSS`) and laboratory modular robots (`M-Blocks`, `ElectroVoxel`, `EP-Face`, `Mori3`) validate individual building blocks at various Technology Readiness Levels (TRLs), whereas integrating all eight actions onto a $C_5$-symmetric regular dodecahedral cell remains a **proposed system architecture** at conceptual TRL.

---

## 1. Action-by-Action Mechanism Trade Matrix

| Action | Candidate Mechanisms | Heritage / Cited Precedent | Recommended Architecture Baseline | Key Engineering Risk |
|---|---|---|---|---|
| **1. Hold** (zero-power lock) | (a) Electropermanent magnets (EPMs)<br>(b) Motor-driven over-center mechanical latch / lead screw<br>(c) Hybrid EPM soft hold + mechanical over-center hard lock | EPM: `knaian2010epm`, `gilpin2010pebbles`, `tosun2016epface`, `ekblaw2022tesserae`<br>Mechanical latch: `letier2023hotdock`, `kreisel2021issi`, `sirom2016h2020`, `idss2015revd` | **Hybrid:** EPM array for low-shock capture & light holding; passive over-center mechanical latches for primary structural preload in large frames. | EPM shear/peel capacity decays rapidly with gap ($\sim 0.1\text{ mm}$ debris/misalignment sensitivity); mechanical latches add mass across 12 faces. |
| **2. Hinge** (temporary edge pivot) | (a) Retractable mechanical clevis/hook pin at edge mid-span<br>(b) Dual-coil edge electromagnets<br>(c) Compliant flexure linkage | (a) Mechanical hinges in `belke2023mori3`<br>(b) Edge electromagnets in `nisser2022electrovoxel` | **Mechanical retractable claw/pin pair** per active edge (or shared face-rim claws) to carry axial/shear load without continuous coil heating. | Packaging actuators across 30 edges (or 5-edge subsets per face) while avoiding mechanical interference at vertices. |
| **3. Release** (interlocked unlatch) | Dual-microswitch / optical/Hall series hardware interlock gating latch motor power | Mechanism status & inhibit standards: `nasastd5017b`, `ecss3301c` | **Hardware + software two-fault-tolerant inhibit:** latch unlatch bus physically interrupted unless Hinge Sensor A AND Hinge Sensor B read engaged. | Single-point sensor failure could block deployment (addressed via dual-sensing voting or manual ground override). |
| **4. Drive** (turn & brake) | (a) Direct gearmotor / harmonic drive in edge hinge<br>(b) Internal momentum flywheel<br>(c) Edge magnetic dipole torque | (a) Direct/geared joint drives (`davey2012smores`, `belke2023mori3`)<br>(b) Flywheel (`romanishin2013mblocks`)<br>(c) Dipole (`nisser2022electrovoxel`) | **Direct geared / piezo-ultrasonic micro-drive** inside retractable hinge pin with quintic minimum-jerk control (`singer1990shaping`). | Vacuum tribology & thermal grease degradation in high-ratio gearboxes; backlash across $126.87^\circ$ swings. |
| **5. Align & Capture** | $C_5$-symmetric Kelvin/Maxwell kinematic coupling cones/grooves + capture petals | Kinematic couplings: `slocum2010kinematic`<br>Space petals/pins: `letier2023hotdock`, `sirom2016h2020`, `idss2015revd` | **5-fold symmetric 5-ball / 5-V-groove pseudo-kinematic ring** combined with chamfered guide petals ($\pm 3\dots 5\text{ mm}$ capture range). | Over-constraint across statically indeterminate 8-cell closed loops (requires tuned compliance at capture). |
| **6. Sense** | Magnetic Hall/TMR rotary encoder on hinge + dual latch microswitches + IR/optical face proximity | Standards: `nasastd5017b`, `ecss3301c`<br>Neighbour discovery: `nisser2022electrovoxel`, `kreisel2021issi` | Dual-channel hinge encoder ($\le 0.1^\circ$ resolution), dual-redundant latch-seated switches, and optical neighbour transceiver per face. | Stray magnetic fields from EPM switching perturbing Hall angle encoders if unshielded. |
| **7. Check & Plan** | Local 3-face filter + Tarjan articulation check + swept-volume SAT check | `tarjan1972dfs`, `sung2015pivoting`, `akitaya2021musketeers`, `fitch2008mmm` | Distributed planner running lightweight local 3-face filter first, escalating only passing candidates to swept bounding checks. | Multi-cell parallel coordination deadlocks and onboard CPU budget on CubeSat-class processors. |
| **8. Power & Talk** | 5-fold concentric slip/pogo ring + central optical/inductive data & power link | `letier2023hotdock`, `kreisel2021issi`, `kreisel2023issi`, `sirom2016h2020`, `tosun2016epface` | **Concentric ring pogo contacts** (5-fold rotation invariant) for DC power + full-duplex differential/optical data, plus edge-hinge flex bus for drive failover. | Contact wear, vacuum arcing during hot-mate, and micro-fretting corrosion over hundreds of mate/demate cycles. |

---

## 2. Five-Fold Rotational Symmetry ($C_5$) Constraint

Unlike cubic space modules (`HOTDOCK` on cubical MOSAR spacecraft, `iSSI` on cubic iBOSS blocks, or `ElectroVoxel` cubes) that require 4-fold ($90^\circ$) androgynous symmetry, a regular dodecahedral cell has pentagonal faces with $C_5$ symmetry ($72^\circ$ rotational increments):

1. **Concentric vs. Sectorized Face Contacts:** Placing power/ground rings concentrically around the face normal (or replicating 5 identical $72^\circ$-spaced pads) guarantees electrical continuity regardless of which of the 5 rotational alignments `attachPose` or a sequence of $126.87^\circ / 10.30^\circ$ pivots produces.
2. **Mechanical Hermaphroditism:** Each face must present alternating male/female alignment features at $36^\circ$ offsets (5 guide pins + 5 matching V-sockets around the perimeter, similar in principle to 4-fold `SIROM` petals and 3-groove `Slocum` kinematic couplings `slocum2010kinematic`).

---

## 3. Statically Indeterminate Closed Loops and Tolerance Stack-Up

In a tree structure (such as the initial Flower in [Rolling Dodecahedra](../demos/rolling-dodecahedra.html)), geometric tolerances accumulate in open chain without generating internal stresses. By contrast, closing an 8-cell loop in the Golden Frame (`moves 54, 120, 133, 174`) creates a **simultaneous two-face landing** on a corner cell (`contactsAfter = 2`).

To close cleanly in space under manufacturing tolerances and orbital thermal gradients ($\Delta T \sim \pm 100\text{ K}$):
- **Compliance Budget:** Each face interface requires a controlled elastic compliance zone (or pre-capture float before hard-latching) sufficient to absorb the cumulative 8-cell loop error $\delta_{\text{loop}} \approx \sqrt{8}\,\delta_{\text{face}} + L_{\text{loop}} \alpha_{\text{CTE}} \Delta T$. For a SmallSat-class frame ($a = 0.25\text{ m}$, $\approx 2.2\text{ m}$ loop perimeter) with CFRP/titanium structures ($\alpha_{\text{CTE}} \sim 2\times 10^{-6}\text{ K}^{-1}$, $\Delta T = 100\text{ K}$), thermal distortion across a loop is $\sim 0.44\text{ mm}$ — well within the millimeter-scale capture range of `HOTDOCK`/`SIROM`-style guide petals (`letier2023hotdock`, `sirom2016h2020`).
- **Two-Stage Soft-to-Hard Capture:** Following `IDSS Rev D` (`idss2015revd`), soft magnetic/EPM capture draws the misaligned face within kinematic-coupling seating range before mechanical over-center hooks pull the loop tight.

---

## 4. Alignment with Space Mechanism Standards

Although exact design verification requires tailoring to a flight program, the eight-action protocol is structured around the core principles of:
- **NASA-STD-5017B** (`nasastd5017b`) & **ECSS-E-ST-33-01C Rev. 2** (`ecss3301c`): positive dual-state indication of latch seating and end-of-travel limits (`Sense`), zero-backdrive / passive hold (`Hold`), dual-inhibit safety against premature release (`Release`), and worst-case motor torque/force margins (`Drive`, incorporating vacuum cold-welding and dry-film lubrication penalties).
- **ISO 24330:2022** (`iso24330`): programmatic safety for on-orbit servicing and assembly — notably **eliminating free-flying collision and orbital-debris risk entirely** by keeping every module mechanically tethered to the host spacecraft throughout reconfiguration.
