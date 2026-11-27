#!/usr/bin/env python3
"""
dynamics_analysis.py - inertia, torque, energy and reaction-disturbance numbers for one dodecahedral module.

Standard library only. Run: python3 proofs/dynamics_analysis.py

What is verified: closed-form dodecahedron inertia constants against direct integration over the 60 congruent tetrahedra
and 60 congruent surface triangles; the minimum-jerk profile constants. What is NOT verified: the sizing tables use
assumed masses and move times (stated below). They show scaling, not a design.
"""
import math
import sys

PHI = (1 + math.sqrt(5)) / 2
S5 = math.sqrt(5)
fails = 0


def check(label, ok, detail=""):
    global fails
    print(("  PASS  " if ok else "  FAIL  ") + label + (("  " + detail) if detail else ""))
    if not ok:
        fails += 1


def sub(a, b): return (a[0] - b[0], a[1] - b[1], a[2] - b[2])
def dot(a, b): return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
def cross(a, b): return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])
def norm(a): return math.sqrt(dot(a, a))
def scl(a, s): return (a[0] * s, a[1] * s, a[2] * s)


# ---------------------------------------------------------------- canonical dodecahedron
V = [(x, y, z) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]
for a in (-1, 1):
    for b in (-1, 1):
        V += [(0.0, a / PHI, b * PHI), (a / PHI, b * PHI, 0.0), (a * PHI, 0.0, b / PHI)]
normals = []
for a in (-1, 1):
    for b in (-1, 1):
        for v in ((0, a * PHI, b), (a, 0, b * PHI), (a * PHI, b, 0)):
            normals.append(scl(v, 1 / norm(v)))
R_IN = PHI * PHI / math.sqrt(PHI * PHI + 1)
EDGE = 2 / PHI
R_MID = PHI
faces = []
for n in normals:
    idx = [i for i, v in enumerate(V) if dot(v, n) > R_IN - 1e-9]
    c = scl(n, R_IN)
    u = scl(sub(V[idx[0]], c), 1 / norm(sub(V[idx[0]], c)))
    w = cross(n, u)
    idx.sort(key=lambda i: math.atan2(dot(sub(V[i], c), w), dot(sub(V[i], c), u)))
    faces.append(idx)

print("== Inertia of the regular dodecahedron (edge a = 2/phi, isotropic by icosahedral symmetry)")
vol = area = r2_vol = r2_area = 0.0
n_tet = n_tri = 0
for face in faces:
    cf = scl(tuple(sum(V[i][d] for i in face) for d in range(3)), 1 / 5.0)
    for k in range(5):
        p1, p2, p3 = cf, V[face[k]], V[face[(k + 1) % 5]]
        q = dot(p1, p1) + dot(p2, p2) + dot(p3, p3) + dot(p1, p2) + dot(p2, p3) + dot(p3, p1)
        vt = abs(dot(p1, cross(p2, p3))) / 6.0                       # tetrahedron (origin, p1, p2, p3)
        vol += vt; r2_vol += vt / 10.0 * q; n_tet += 1
        at = 0.5 * norm(cross(sub(p2, p1), sub(p3, p1)))             # surface triangle (p1, p2, p3)
        area += at; r2_area += at / 6.0 * q; n_tri += 1

I_solid_num = (2.0 / 3.0) * r2_vol / vol / EDGE ** 2                 # I_axis / (m a^2)
I_shell_num = (2.0 / 3.0) * r2_area / area / EDGE ** 2
vol_cf = (15 + 7 * S5) / 4 * EDGE ** 3
area_cf = 3 * math.sqrt(25 + 10 * S5) * EDGE ** 2
I_solid_cf = (95 + 39 * S5) / 300
I_shell_cf = (95 + 39 * S5) / 180
check("integration used 60 tetrahedra and 60 surface triangles", n_tet == 60 and n_tri == 60)
check("volume = (15+7*sqrt5)/4 * a^3", abs(vol - vol_cf) < 1e-13, "%.12f" % vol)
check("surface area = 3*sqrt(25+10*sqrt5) * a^2", abs(area - area_cf) < 1e-13, "%.12f" % area)
check("solid inertia I/(m a^2) = (95+39*sqrt5)/300", abs(I_solid_num - I_solid_cf) < 1e-13, "%.10f" % I_solid_num)
check("thin-shell inertia I/(m a^2) = (95+39*sqrt5)/180 = 5/3 of solid", abs(I_shell_num - I_shell_cf) < 1e-13 and abs(I_shell_num / I_solid_num - 5 / 3) < 1e-12, "%.10f" % I_shell_num)

rmid_over_a = R_MID / EDGE
check("midradius / edge = phi^2/2", abs(rmid_over_a - PHI ** 2 / 2) < 1e-14, "%.6f" % rmid_over_a)
Ih_solid = I_solid_cf + rmid_over_a ** 2     # parallel-axis: hinge is an edge, distance from centre = midradius
Ih_shell = I_shell_cf + rmid_over_a ** 2
check("hinge inertia (solid) = 2.320881 m a^2", abs(Ih_solid - 2.320881) < 1e-6, "%.6f" % Ih_solid)
check("hinge inertia (thin shell) = 2.725785 m a^2", abs(Ih_shell - 2.725785) < 1e-6, "%.6f" % Ih_shell)

# ---------------------------------------------------------------- motion profiles
print("\n== Motion profiles for a rotation theta in time T about the hinge")
STEPS = 20000


def profile_stats(kind):
    """Return peak rate, peak acceleration, peak power, positive work, all per unit (I, theta=1, T=1)."""
    wmax = amax = pmax = work = 0.0
    for k in range(STEPS + 1):
        u = k / STEPS
        if kind == "mj":
            w = 30 * u ** 2 - 60 * u ** 3 + 30 * u ** 4
            a = 60 * u - 180 * u ** 2 + 120 * u ** 3
        else:   # triangular rate: accelerate for T/2, brake for T/2
            w = 4 * u if u <= 0.5 else 4 * (1 - u)
            a = 4 if u <= 0.5 else -4
        wmax = max(wmax, abs(w)); amax = max(amax, abs(a)); pmax = max(pmax, abs(a * w))
        work += abs(a * w) / STEPS
    return wmax, amax, pmax, work


mj = profile_stats("mj")
bb = profile_stats("bang")
check("minimum-jerk peak rate = 15/8 * theta/T", abs(mj[0] - 15 / 8) < 1e-6, "%.6f" % mj[0])
check("minimum-jerk peak acceleration = 10/sqrt3 * theta/T^2", abs(mj[1] - 10 / math.sqrt(3)) < 1e-4, "%.5f" % mj[1])
def _mj_rate(u): return 30 * u ** 2 - 60 * u ** 3 + 30 * u ** 4
def _mj_acc(u): return 60 * u - 180 * u ** 2 + 120 * u ** 3
check("minimum-jerk rate and acceleration are zero at both ends",
      all(abs(f(u)) < 1e-12 for f in (_mj_rate, _mj_acc) for u in (0.0, 1.0)))
check("bang-brake peak rate = 2 theta/T and acceleration = 4 theta/T^2", abs(bb[0] - 2) < 1e-9 and abs(bb[1] - 4) < 1e-9)
check("positive work (no regeneration) = 2 x peak kinetic energy, both profiles", abs(bb[3] - 2 * 0.5 * bb[0] ** 2) < 1e-3 and abs(mj[3] - 2 * 0.5 * mj[0] ** 2) < 1e-3,
      "bang %.4f, min-jerk %.4f (units I theta^2/T^2)" % (bb[3], mj[3]))

# ---------------------------------------------------------------- sizing tables (ASSUMED masses and times)
print("\n== Sizing tables (ASSUMED thin-shell modules; masses and move times are illustrative inputs, not requirements)")
classes = [
    ("CubeSat-class", 0.10, 2.0, 15.0, 5.0),
    ("SmallSat-class", 0.25, 15.0, 25.0, 8.0),
    ("Structural-bay-class", 0.50, 60.0, 40.0, 12.0),
]
ROLL = math.acos(-0.6)
HAND = 2 * math.pi - 3 * math.acos(-1 / S5)
N_ROLL, N_HAND = 100, 74    # Golden Frame demo, verified in proofs/verify-all.js (every move moves exactly one cell)
print("  move set: %d rolls (%.2f deg) + %d hand-overs (%.2f deg); one cell moves at a time" % (N_ROLL, math.degrees(ROLL), N_HAND, math.degrees(HAND)))
hdr = "  %-22s %6s %7s %9s %9s %10s %10s %10s %10s" % ("class", "a [m]", "m [kg]", "I_h[kg m2]", "T_roll[s]", "tau_roll[Nm]", "P_roll[W]", "E_roll[J]", "E_hand[J]")
print(hdr)
total_time_all = {}
for name, a, m, Tr, Th in classes:
    Ih = Ih_shell * m * a * a
    out = []
    for theta, T in ((ROLL, Tr), (HAND, Th)):
        tau = Ih * mj[1] * theta / T ** 2
        P = Ih * mj[2] * theta ** 2 / T ** 3
        E = Ih * mj[3] * theta ** 2 / T ** 2        # positive work, braking energy not recovered
        out.append((tau, P, E))
    total_E = N_ROLL * out[0][2] + N_HAND * out[1][2]
    total_T = N_ROLL * Tr + N_HAND * Th
    total_time_all[name] = (total_E, total_T)
    print("  %-22s %6.2f %7.1f %9.4f %9.0f %10.4f %10.4f %10.4f %10.5f" % (name, a, m, Ih, Tr, out[0][0], out[0][1], out[0][2], out[1][2]))
print()
for name, (E, T) in total_time_all.items():
    print("  %-22s 174 moves: mechanical work %.2f J (no regeneration), motion time %.1f min (%.2f h), excluding latch/hinge/check overhead" % (name, E, T / 60, T / 3600))
_E = [v[0] for v in total_time_all.values()]
check("sizing totals are positive and grow with module size", all(e > 0 for e in _E) and _E == sorted(_E))
print("  NOTE: actuator, electronics and latch energy and the time spent on sensing/checks are not included; they will dominate.")

# ---------------------------------------------------------------- reaction on a free-floating parent
print("\n== Counter-rotation of a free-floating parent (simplified two-body model about one fixed hinge axis)")
print("  theta_parent = theta / (1 + K), K = I_parent / I_hinge.  Neglects centre-of-mass shift and translation coupling.")
for K in (5, 10, 20, 100, 1000):
    print("  K=%-5d roll: %6.2f deg   hand-over: %6.3f deg" % (K, math.degrees(ROLL) / (1 + K), math.degrees(HAND) / (1 + K)))
check("K=20 roll counter-rotation = 6.04 deg", abs(math.degrees(ROLL) / 21 - 6.04) < 0.01, "%.3f" % (math.degrees(ROLL) / 21))

print("\n%s" % ("All dynamics checks passed." if not fails else "%d FAILURES" % fails))
sys.exit(1 if fails else 0)
