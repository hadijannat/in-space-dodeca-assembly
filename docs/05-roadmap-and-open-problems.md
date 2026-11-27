# Engineering Gap Analysis and Maturation Roadmap

While the geometry, collision avoidance, connectivity safety invariants, and rigid-body scaling laws of edge-pivoting dodecahedral assembly are verified in this repository, transitioning from mathematical proofs and 3D kinematics (TRL 2) to orbital flight hardware (TRL 6+) requires closing five open engineering challenges.

---

## 1. Open Engineering Problems

### 1.1 Closed-Loop Tolerance Stack-Up and Compliance
- **Gap:** When a corner cell closes an 8-cell Golden Rhombus loop (e.g., moves 54, 120, 133, 174 in [self-assembling-golden-frame.html](../demos/self-assembling-golden-frame.html)), two faces must seat simultaneously at $63.43^\circ / 116.57^\circ$ angles. Manufacturing tolerances across eight modules and orbital thermal distortion ($\Delta T \sim \pm 100\text{ K}$) will create sub-millimeter misalignment at the second mating face.
- **Mitigation Path:** Incorporate compliant guide petals and a two-stage soft-to-hard capture sequence (drawing on `IDSS Rev D`, `letier2023hotdock`, and `sirom2016h2020`) plus deliberate radial float prior to over-center hard-latching.

### 1.2 Actuator Packaging Across 12 Faces and 30 Edges
- **Gap:** Putting active latches on all 12 faces, 5-fold symmetric power/data contacts on every face, and retractable geared hinges on all 30 edges drives mass, harness complexity, and failure surface area.
- **Mitigation Path:** Exploit **heterogeneous or sparse edge actuation**: in both the Golden Frame and Flower-to-Tower assemblies, not all 12 faces or 30 edges of every cell ever hinge or carry load. Future work should determine the **minimal active face/edge subset** per cell role (`corner` vs. `edge` vs. `stem`/`petal`) while preserving modularity and bilateral motor failover.

### 1.3 Free-Floating Attitude Disturbance and Multi-Body Momentum Coupling
- **Gap:** [dynamics_analysis.py](../proofs/dynamics_analysis.py) analyzes reaction coupling using a simplified fixed-axis two-body model ($\Delta\theta_{\text{parent}} = \theta / (1 + K)$) and ignores center-of-mass translation and cross-axis inertia products. On a free-floating spacecraft, swinging a large module cluster shifts the overall center of mass and transiently perturbs pointing.
- **Mitigation Path:**
  1. Model full multi-body 6-DoF Kane/Lagrange dynamics in free space.
  2. Schedule symmetric counter-rotating pairs or 5-fold balanced steps (extending the transverse cancellation pattern seen in [rolling-dodecahedra.html](../demos/rolling-dodecahedra.html)) or schedule assembly moves while host ADCS reaction wheels hold attitude within deadband.

### 1.4 Automated Distributed Planning and Parallel Deadlock Avoidance
- **Gap:** The 174-move Golden Frame sequence and 39-step Flower-to-Tower sequence in `demos/` are precomputed verified plans. A general decentralized planner capable of scaling arbitrarily sized $M \times N$ or 3D $L \times M \times N$ structures online — including avoiding Theorem 5 edge-insertion traps and handling mid-assembly actuator faults — is not yet implemented.
- **Mitigation Path:** Combine the fast local 3-face filter (`localClearanceCheck`) and Tarjan connectivity guard (`articulationPoints`) with hierarchical macro-primitives (e.g., *corner-first-then-edge* vs *edge-before-closing-corner* constructive grammars and pivot-reconfiguration theorems from `sung2015pivoting` and `akitaya2021musketeers`).

### 1.5 Thermal, Vacuum Tribology, and Electrical Contact Reliability
- **Gap:** Sliding or pogo electrical pins (`Power and Talk`) and high-ratio rotary edge drives face cold welding, fretting, and arcing under vacuum cycling (`nasastd5017b`, `ecss3301c`).
- **Mitigation Path:** Evaluate non-contact resonant inductive power + optical/RF short-range data links across faces (`tosun2016epface`-style wireless/capacitive transfer or qualified `iSSI`-class contacts `kreisel2023issi`) and solid-lubricated (`MoS2` / `TiC`) harmonic or piezo-ultrasonic edge drives.

---

## 2. Staged Validation Roadmap (TRL 2 → TRL 6)

| Phase | Target TRL | Key Deliverables | Exit Criteria |
|---|---|---|---|
| **Phase 0 (Complete)** | **TRL 2** | Formal 8-action interlock model, 7 mathematical theorems, executable geometry/swept-SAT verifier (`verify-all.js`), dynamics scaling (`dynamics_analysis.py`), 35-entry citation base. | 32/32 geometry & safety checks pass; 174-move and 39-step demos verified overlap-free at $1^\circ$ sweep resolution. |
| **Phase 1: Full Multi-Body Sim & Planner** | **TRL 2–3** | 6-DoF free-floating multi-body simulator (Mujoco/Bullet/Simscape) + automated $M \times N$ / 3D planner respecting Theorem 5 ordering & closed-loop structural compliance. | Simulated free-floating $2 \times 2$ deployment closes all 4 loops under $\pm 0.5\text{ mm}$ face misalignment and $10\%$ actuator asymmetry. |
| **Phase 2: Brassboard Face & Edge Pair** | **TRL 3–4** | Two $a \approx 0.15\text{ m}$–$0.25\text{ m}$ engineering faces + one active edge hinge executing all 8 actions on a flat-floor air-bearing table. | 1,000 automated $126.87^\circ$ rolls and $10.30^\circ$ hand-overs with fault-injected bilateral motor failover and zero premature unlatches. |
| **Phase 3: 8-Cell Closed Loop (Air Bearing / Sub-Orbital)** | **TRL 4–5** | 8 physical cells closing one full planar Golden Rhombus loop on a precision granite air-bearing floor, followed by parabolic-flight 3D microgravity validation (following `nisser2022electrovoxel` and `ekblaw2022tesserae`). | Unassisted zero-g loop closure in parabolic flight; thermal-vacuum qualification of single face/hinge pair per `NASA-STD-5017B` / `ECSS-E-ST-33-01C`. |
| **Phase 4: Orbital Hosted Demonstration** | **TRL 6** | 4- to 8-cell CubeSat/SmallSat-class technology demonstrator hosted on an orbital platform (analogous to `iSSI` on ISS Kibo/iSEEP `kreisel2023issi` and `TESSERAE` ISS flight tests `ekblaw2022tesserae`). | Demonstrated on-orbit edge deployment, zero-power hold, bilateral power/data transfer, and reversible reconfiguration. |
