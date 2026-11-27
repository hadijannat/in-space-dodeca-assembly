# Mathematical Proofs and Quantitative Verification

This document derives the geometric, topological, collision, kinematic, and dynamic proofs underlying the edge-pivoting regular dodecahedral assembly system. Every numerical and structural theorem below is independently verified by the executable scripts [verify-all.js](../proofs/verify-all.js) and [dynamics_analysis.py](../proofs/dynamics_analysis.py), built around the shared engine [dodeca-core.js](../src/dodeca-core.js).

---

## Theorem 1 — Canonical Regular Dodecahedron Metrics

Let $\varphi = \frac{1 + \sqrt{5}}{2} \approx 1.618033988749895$. In the canonical vertex embedding used by [dodeca-core.js](../src/dodeca-core.js) and both WebGL demos (20 vertices comprising $(\pm 1, \pm 1, \pm 1)$ and cyclic permutations of $(0, \pm \varphi^{-1}, \pm \varphi)$), the metric quantities satisfy (Coxeter, 1973, `coxeter1973polytopes`):

$$a = \frac{2}{\varphi} = \sqrt{5} - 1 \approx 1.2360679775$$

$$r_{\text{in}} = \frac{\varphi^2}{\sqrt{\varphi^2 + 1}} = \sqrt{1 + \frac{2}{\sqrt{5}}} = \frac{a}{2}\sqrt{\frac{25 + 11\sqrt{5}}{10}} \approx 1.3763819205$$

$$r_{\text{mid}} = \varphi = \frac{\varphi^2}{2} a \approx 1.6180339887, \qquad R_c = \sqrt{3} \approx 1.7320508076$$

$$V_{\text{vol}} = \frac{15 + 7\sqrt{5}}{4}\, a^3 \approx 14.4721359550, \qquad A_{\text{surf}} = 3\sqrt{25 + 10\sqrt{5}}\, a^2 \approx 31.5438667271$$

**Proof sketch.** Consider the canonical edge connecting $(1, 1, 1)$ and $(0, \varphi^{-1}, \varphi)$. Using $\varphi^{-2} = \frac{3 - \sqrt{5}}{2}$ and $\varphi^{-4} = \frac{7 - 3\sqrt{5}}{2}$, its squared length is:

$$\|e\|^2 = 1 + (1 - \varphi^{-1})^2 + (\varphi - 1)^2 = 1 + \varphi^{-4} + \varphi^{-2} = 6 - 2\sqrt{5} = (\sqrt{5} - 1)^2 = \left(\frac{2}{\varphi}\right)^2 = a^2.$$

The midpoint of the edge joining $(0, \varphi^{-1}, \varphi)$ and $(0, -\varphi^{-1}, \varphi)$ is $(0, 0, \varphi)$, giving exact midradius $r_{\text{mid}} = \varphi$. Every vertex lies at radius $\sqrt{1 + 1 + 1} = \sqrt{3} = R_c$, and each face lies at perpendicular distance $r_{\text{in}} = \frac{\varphi^2}{\sqrt{\varphi^2 + 1}}$ along its outward unit normal.

*Verified computationally in* [verify-all.js](../proofs/verify-all.js) Suite 1 (`< 1e-14`) and [dynamics_analysis.py](../proofs/dynamics_analysis.py) (`< 1e-13`).

---

## Theorem 2 — Exact Kinematic Pivot Angles ($126.87^\circ$ and $10.30^\circ$)

Let $\theta_D$ be the interior dihedral angle between two adjacent pentagonal faces of a regular dodecahedron. Then:

1. **Dihedral angle:**
   $$\theta_D = \arccos\!\left(-\frac{1}{\sqrt{5}}\right) \approx 116.5650511771^\circ$$
2. **Face-to-face roll angle** (pivoting module $X$ about an unoccupied shared edge of parent $P$ onto the neighbouring face of $P$):
   $$\theta_{\text{roll}} = 2\pi - 2\theta_D = \arccos\!\left(-\frac{3}{5}\right) \approx 126.8698976458^\circ$$
   Remarkably, $\cos\theta_{\text{roll}} = -3/5$ and $\sin\theta_{\text{roll}} = 4/5$, matching the exact **3–4–5 Pythagorean triangle** exterior angle.
3. **Three-module hand-over angle** (when a third module $T$ already occupies the neighbouring face of $P$ sharing the hinge edge):
   $$\theta_{\text{handover}} = 2\pi - 3\theta_D = \arccos\!\left(\frac{11\sqrt{5}}{25}\right) \approx 10.3048464688^\circ$$
   satisfying the exact identity $\theta_{\text{roll}} - \theta_D - \theta_{\text{handover}} = 0$.

**Proof.** Take two adjacent outward unit face normals $n_1 = \frac{(0, \varphi, 1)}{\sqrt{\varphi^2 + 1}}$ and $n_2 = \frac{(0, \varphi, -1)}{\sqrt{\varphi^2 + 1}}$. Their dot product is:

$$n_1 \cdot n_2 = \frac{\varphi^2 - 1}{\varphi^2 + 1} = \frac{\varphi}{\varphi + 2} = \frac{1}{\sqrt{5}}$$

because $\frac{\varphi + 2}{\varphi} = 1 + \frac{2}{\varphi} = 1 + (\sqrt{5} - 1) = \sqrt{5}$. Since the interior dihedral angle satisfies $\theta_D = \pi - \arccos(n_1 \cdot n_2)$, we obtain $\cos\theta_D = -1/\sqrt{5}$ and $\sin\theta_D = 2/\sqrt{5}$. Applying double-angle and triple-angle cosine identities:

$$\cos(2\pi - 2\theta_D) = \cos(2\theta_D) = 2\cos^2\theta_D - 1 = 2\left(\frac{1}{5}\right) - 1 = -\frac{3}{5}$$

$$\cos(2\pi - 3\theta_D) = \cos(3\theta_D) = 4\cos^3\theta_D - 3\cos\theta_D = 4\left(-\frac{1}{5\sqrt{5}}\right) + \frac{3}{\sqrt{5}} = \frac{11\sqrt{5}}{25}$$

*Verified computationally in* [verify-all.js](../proofs/verify-all.js) Suite 1 (`< 1e-14`).

---

## Theorem 3 — Zero-Gap Closure of 2D Golden Rhombus and 3D Golden Rhombohedron Lattices

Although regular dodecahedra cannot tile 3D Euclidean space solidly (Torquato & Jiao, 2009, `torquato2009platonic`), they close **exact zero-gap open-cell periodic lattices** in both 2D and 3D via a Householder-inversion face-mating rule.

### 3.1 Householder-Inversion Involution
Define the face-attachment operator `attachPose(P, f)` for a module $P = (R_P, t_P)$ on outward unit face normal $n = R_P N_f$:

$$H_n = 2 n n^T - I, \qquad R_{\text{child}} = H_n R_P, \qquad t_{\text{child}} = t_P + 2 r_{\text{in}} n$$

Because $n$ is a unit vector, $H_n$ is a $\pi$-rotation about axis $n$ (a half-turn in $SO(3)$, with $\det(H_n) = +1$, $H_n^T H_n = I$, and $H_n^2 = I$). It maps $n \mapsto +n$ and reverses all vectors in the face plane $n^\perp$, placing the matching pentagon of the child cleanly on face $f$ of $P$ (an involution: applying $H_{-n} = H_n$ a second time recovers the original parent orientation $H_n^2 R_P = R_P$).

### 3.2 Exact 2D Golden Rhombus Lattice ($M \times N$)
Pick two adjacent faces $f_1, f_2$ on a reference corner orientation $R_0$ with unit normals $n_1, n_2$. From Theorem 2, $n_1 \cdot n_2 = +1/\sqrt{5}$, so the acute angle between them is $\arccos(1/\sqrt{5}) \approx 63.4349^\circ$ (and obtuse complement $116.5651^\circ$) — the exact angles of a **Golden Rhombus** (whose diagonals stand in ratio $\varphi : 1$).

Define primitive lattice vectors $E_1 = 4 r_{\text{in}} n_1$ and $E_2 = 4 r_{\text{in}} n_2$. Placing:
- $(M+1)(N+1)$ corner cells at $t_{a,b} = a E_1 + b E_2$ with identical orientation $R_0$, and
- $M(N+1) + (M+1)N$ edge cells at $t_{a,b} + 2 r_{\text{in}} n_k$ with orientation $H_{n_k} R_0$ ($k \in \{1,2\}$),

produces flush mating along every link because $H_{n_k}^2 = I$ returns the orientation to $R_0$ across every two-step corner–edge–corner hop with exact center spacing $2 r_{\text{in}} + 2 r_{\text{in}} = 4 r_{\text{in}}$. Consequently, the $M \times N$ Golden Frame has:

$$|V| = 3MN + 2M + 2N + 1, \qquad |E| = 4MN + 2M + 2N, \qquad \beta_1 = |E| - |V| + 1 = MN$$

independent closed 8-cell loops, zero articulation points (2-connected for $M, N \ge 1$), and uniform out-of-plane slab thickness $2 r_{\text{mid}} = 2\varphi \approx 3.236068$, because every corner and edge cell lies with a pair of parallel edges (spanning $2 r_{\text{mid}}$) orthogonal to $\text{span}(n_1, n_2)$ (checked in `Suite 3`).

### 3.3 Exact 3D Golden Rhombohedron Extension ($L \times M \times N$)
At any vertex of a regular dodecahedron, **three** pentagonal faces meet with pairwise normal dot products $n_i \cdot n_j = 1/\sqrt{5}$ for all $1 \le i < j \le 3$. Using basis vectors $E_k = 4 r_{\text{in}} n_k$ ($k \in \{1,2,3\}$), the same corner–edge–corner involution constructs an overlap-free, 2-connected 3D Golden Rhombohedron space frame:
- $1 \times 1 \times 1$ unit cell: $20$ cells, $24$ face contacts, $\beta_1 = 5$ independent loops, $0$ articulation points.
- $2 \times 2 \times 2$ lattice: $81$ cells, $108$ face contacts, $\beta_1 = 28$ independent loops, $0$ articulation points.

*Verified computationally in* [verify-all.js](../proofs/verify-all.js) Suite 2 (residual $< 10^{-14}$ for $1\times 1$, $2\times 2$, $3\times 3$, $4\times 4$, $2\times 3$, and 3D $1\times 1\times 1$, $2\times 2\times 2$) and Suite 3 ($2 \times 2$ Golden Frame demo: 21 cells, 24 contacts, degree $2\dots 4$, max slot error $3.11 \times 10^{-14}$, plate thickness $3.236 = 2\varphi$).

---

## Theorem 4 — Local 3-Face Blocking Rule (Rolls vs. Hand-Overs)

Let moving module $X$ be attached to parent $P$ on face $f_0$, pivoting about shared edge $e = (v_a, v_b)$ whose adjacent face on $P$ is $f_{\text{land}}$. Let $f_{\text{end},1}$ and $f_{\text{end},2}$ be the two remaining faces of $P$ that touch vertex $v_a$ or $v_b$, respectively.

1. **For a $126.87^\circ$ roll** ($f_{\text{land}}$ unoccupied): if a single additional cell $O$ is attached to any one of the remaining $11$ faces of $P$, $O$ collides with the swept trajectory of $X$ **if and only if** $O$ occupies $f_{\text{land}}$, $f_{\text{end},1}$, or $f_{\text{end},2}$ ($3$ faces blocked, $8$ faces clear).
2. **For a $10.30^\circ$ hand-over** (a target cell $T$ occupies $f_{\text{land}}$): if a single additional cell $O$ is attached to any of the remaining $10$ faces of $P$, **all $10$ faces** (including both hinge-end faces $f_{\text{end},1}, f_{\text{end},2}$) are locally swept-clear.

*Scope boundary:* This theorem gives a necessary and sufficient **single-hop (parent-local) filter** (`localClearanceCheck`). Multi-hop neighbours attached elsewhere on the graph can still intrude into the swept volume, so full 3D swept Separating Axis Theorem (SAT) collision checks (`sweepClear`) remain mandatory in `checkAndPlan()`.

*Verified exhaustively in* [verify-all.js](../proofs/verify-all.js) Suite 5 (all 11 obstacle faces for rolls; all 10 remaining faces for hand-overs) and validated across all 174 Golden Frame moves in Suite 3 (`{"roll":100,"handover":74,"blocked":0}`).

---

## Theorem 5 — Edge-Cell Insertion Obstruction and Corner-Cell Loop Closure

Suppose two corner cells $C_1$ and $C_2$ are already positioned at lattice separation $E_1 = 4 r_{\text{in}} n_1$ (one golden-rhombus edge apart), leaving the mid-edge slot at $2 r_{\text{in}} n_1$ vacant. Attempting to place the missing edge cell by attaching it to any of the 5 faces of $C_1$ adjacent to face $f_1$ (normal $n_1$) and rolling it by $126.87^\circ$ into the mid-edge slot **always collides with $C_2$ prior to landing**.

Specifically, at $0.1^\circ$ sweep resolution across all 5 adjacent faces of $C_1$, collision occurs at **`55.1°`** (strictly less than $126.87^\circ$, $5/5$ blocked).

**Assembly Ordering Corollary.** Because an edge cell cannot be swung in between two already-placed corners, every closed 8-cell loop in a Golden Frame **must place its edge cells before the closing corner cell**. Indeed, in the 174-move [Self-Assembling Golden Frame](../demos/self-assembling-golden-frame.html) plan, all four loop closures occur at moves **54, 120, 133, and 174**, and every one is a corner cell transitioning from $1$ contact to $2$ contacts via a $126.87^\circ$ roll onto two pre-positioned edge cells.

*Verified exhaustively in* [verify-all.js](../proofs/verify-all.js) Suite 6 (`55.1°`, 5/5 blocked) and Suite 3.

---

## Theorem 6 — Microgravity Inertia, Minimum-Jerk Braking, and Reaction Coupling

### 6.1 Exact Isotropic Rotational Inertia
By icosahedral symmetry ($I_h$), the inertia tensor of a uniform regular dodecahedron about its center of mass is strictly isotropic: $I_{\text{cm}} = I_{\text{axis}} \mathbf{I}_3$. Integrating over all 60 congruent pyramids (solid) and 60 congruent surface triangles (thin uniform shell) gives exact closed forms in edge length $a$ and mass $m$:

$$I_{\text{cm}}^{\text{solid}} = m a^2 \frac{95 + 39\sqrt{5}}{300} \approx 0.6073555037\, m a^2, \qquad I_{\text{cm}}^{\text{shell}} = \frac{5}{3} I_{\text{cm}}^{\text{solid}} = m a^2 \frac{95 + 39\sqrt{5}}{180} \approx 1.0122591729\, m a^2$$

Applying the parallel-axis theorem from the center of mass to a shared edge hinge at distance $r_{\text{mid}} = \frac{\varphi^2}{2} a \approx 1.309017\, a$:

$$I_{\text{hinge}}^{\text{solid}} = I_{\text{cm}}^{\text{solid}} + m r_{\text{mid}}^2 \approx 2.320881\, m a^2, \qquad I_{\text{hinge}}^{\text{shell}} = I_{\text{cm}}^{\text{shell}} + m r_{\text{mid}}^2 \approx 2.725785\, m a^2$$

### 6.2 Minimum-Jerk Rest-to-Rest Braking Profile
Using a quintic minimum-jerk trajectory $\theta(u) = \theta\,(10u^3 - 15u^4 + 6u^5)$ for normalized time $u = t/T \in [0, 1]$ ensures both angular velocity $\dot{\theta}$ and angular acceleration $\ddot{\theta}$ vanish smoothly at start ($u=0$) and landing ($u=1$), avoiding step-torque impact on flexible appendages (Singer & Seering, 1990, `singer1990shaping`):

$$\omega_{\max} = \frac{15}{8}\frac{\theta}{T}, \qquad \alpha_{\max} = \frac{10}{\sqrt{3}}\frac{\theta}{T^2} \approx 5.77350\,\frac{\theta}{T^2}, \qquad E_{\text{no-regen}} = 2 \cdot \frac{1}{2} I_{\text{hinge}} \omega_{\max}^2 = \frac{225}{64} I_{\text{hinge}} \frac{\theta^2}{T^2} \approx 3.5156\, I_{\text{hinge}} \frac{\theta^2}{T^2}$$

### 6.3 Illustrative Thin-Shell Space Module Scaling (174-Move Golden Frame)
Assuming illustrative thin-shell module masses and move durations (mechanical rigid-body work only without regeneration; latch, avionics, and check overhead excluded):

| Module Class (Illustrative) | Edge $a$ [m] | Mass $m$ [kg] | $I_{\text{hinge}}^{\text{shell}}$ [kg·m²] | $T_{\text{roll}}$ [s] | Peak $\tau_{\text{roll}}$ [N·m] | Peak $P_{\text{roll}}$ [W] | 174-Move Mech. Work [J] | Motion Time [min] |
|---|---|---|---|---|---|---|---|---|
| **CubeSat-class** | $0.10$ | $2.0$ | $0.0545$ | $15$ | $0.0031$ | $0.0005$ | $0.44$ | $31.2$ |
| **SmallSat-class** | $0.25$ | $15.0$ | $2.5554$ | $25$ | $0.0523$ | $0.0054$ | $7.38$ | $51.5$ |
| **Structural-bay-class** | $0.50$ | $60.0$ | $40.8868$ | $40$ | $0.3267$ | $0.0210$ | $46.44$ | $81.5$ |

### 6.4 Free-Floating Attitude Reaction Coupling
In a simplified two-body model about a fixed hinge axis (ignoring center-of-mass translation), angular-momentum conservation gives parent counter-rotation:

$$\Delta\theta_{\text{parent}} = \frac{\theta}{1 + K}, \qquad K = \frac{I_{\text{parent}}}{I_{\text{hinge}}}$$

For example, at $K = 20$, a single $126.87^\circ$ roll induces $6.04^\circ$ transient counter-rotation (reversing to zero net rotation once braked at landing if internal angular momentum is conserved, while transiently shifting orientation unless absorbed by reaction wheels or balanced moves). In the 5-fold symmetric [Rolling Dodecahedra](../demos/rolling-dodecahedra.html) demo, transverse $(x,y)$ components cancel across the five petals while axial $z$-components add on coordinated inward/outward steps (`|sum of hinge rotation vectors| < 1e-9` in 15 of 39 steps, max `9.418 rad` in the remaining steps).

*Verified computationally in* [dynamics_analysis.py](../proofs/dynamics_analysis.py) and [verify-all.js](../proofs/verify-all.js) Suite 4.

---

## Theorem 7 — Continuous Connectivity and Interlock Safety Invariant

Let $G_{\text{mech}}(t) = (V, E_{\text{face}}(t) \cup E_{\text{hinge}}(t))$ be the union of latched face contacts and positively confirmed edge hinges at time $t$. Under the transition guards in [state-machine.js](../src/state-machine.js):

1. Prior to opening face latch $(x, p)$, `checkAndPlan()` enforces that $G_{\text{face}} \setminus \{(x,p)\}$ induces connected components on the carried subtree `mv.ids` and the remaining structure `rest` (`DISCONNECTS_DURING` guard), and `releaseFaceLatch()` requires `HINGE_CONFIRMED` with both `hingeSensors` active, adding edge $(x, p) \in E_{\text{hinge}}$ before deleting $(x, p) \in E_{\text{face}}$. Hence $G_{\text{mech}}(t)$ remains connected during every transition.
2. Prior to releasing the temporary hinge, `alignAndCapture()` verifies `alignmentConfirmed && latchConfirmed` and confirms `flush()` landing face contact (`NEW_FACE_LOCKED`), adding $(x, \text{land}) \in E_{\text{face}}$ before `releaseHinge()` removes $(x, p) \in E_{\text{hinge}}$.
3. On dual actuator fault prior to motion (`ABORTED_SAFE_HOLD`), `faceLatchLocked` is restored to `true`, preserving $G_{\text{face}}$.

By induction over any sequence of valid transactions, **no module or subassembly ever becomes disconnected or free-flying**.

*Verified via positive and fault-injected execution tests in* [verify-all.js](../proofs/verify-all.js) Suites 3, 4, and 7.
