#!/usr/bin/env python3
"""
render_animations.py - render smooth 3D GIF animations directly from the verified
data embedded in demos/self-assembling-golden-frame.html and demos/rolling-dodecahedra.html.

Outputs:
  assets/golden-frame-assembly.gif
  assets/rolling-dodecahedra.gif
Plus diagnostic PNG preview frames in --preview-dir (optional).
"""
import argparse
import json
import math
import os
import subprocess
import tempfile
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
W_OUT, H_OUT = 560, 360
SS = 2
W, H = W_OUT * SS, H_OUT * SS

NODE_EXPORT_JS = r"""
const fs = require('fs');
const path = require('path');
const C = require(process.argv[1]);

function extract(file, rx) {
  const html = fs.readFileSync(file, 'utf8');
  return JSON.parse(html.match(rx)[1]);
}

// 1. Golden Frame trajectory
const DATA = extract(process.argv[2], /var DATA = (\{[\s\S]*?\});/);
const gfBundle = DATA.bundle.map(m => ({ R: m.R, t: m.t }));
const gfMoves = [];
{
  const st = { mods: DATA.bundle.map(m => ({ R: m.R.slice(), t: m.t.slice() })) };
  const placedAt = new Array(DATA.bundle.length).fill(0);
  DATA.trips.forEach(tr => { placedAt[tr.x] = tr.end; });
  const slotAt = (a, b) => DATA.slots.findIndex(s => Math.abs(s.ij[0] - a) < 1e-9 && Math.abs(s.ij[1] - b) < 1e-9);
  const rhombi = [];
  for (const a of [0, 1]) for (const b of [0, 1]) {
    rhombi.push({
      a, b,
      cells: [slotAt(a,b), slotAt(a+1,b), slotAt(a+1,b+1), slotAt(a,b+1),
              slotAt(a+0.5,b), slotAt(a+0.5,b+1), slotAt(a,b+0.5), slotAt(a+1,b+0.5)],
      closeAt: 0
    });
  }
  rhombi.forEach(r => { r.closeAt = Math.max(...r.cells.map(id => placedAt[id])); });

  for (let k = 0; k < DATA.moves.length; k++) {
    const [x, p, i] = DATA.moves[k];
    const mv = C.hingeMove(st, C.contacts(st), x, p, i);
    const snapBefore = st.mods.map(m => ({ R: m.R.slice(), t: m.t.slice() }));
    C.commit(st, mv, 1);
    gfMoves.push({
      idx: k + 1, x, p, A: mv.A, B: mv.B, u: mv.u, th: mv.th, ids: mv.ids,
      before: snapBefore
    });
  }
  var gfMeta = { E1: DATA.E1, E2: DATA.E2, roles: DATA.slots.map(s => s.role), placedAt, rhombi, finalMods: st.mods };
}

// 2. Rolling Dodecahedra trajectory
const STEPS = extract(process.argv[3], /var STEPS = (\[\[[\s\S]*?\]\]);/);
function buildFlower() {
  const z = [0, 0, 1], st = C.makeState(), roles = ['base'];
  const n0 = C.N[0];
  C.addModule(st, C.axisAngle(C.nrm(C.cross(n0, z)), Math.acos(C.dot(n0, z))), [0, 0, 0]);
  const put = (parent, f) => { const p = C.attachPose(st.mods[parent], f); return C.addModule(st, p.R, p.t); };
  const away = (child, parent) => C.OPP[C.flush(st.mods[child], st.mods[parent]).fa];
  let top = 0;
  for (let i = 0; i < 4; i++) { top = put(top, C.faceToward(st.mods[top], z)); roles.push(i < 3 ? 'stem' : 'hub'); }
  const hub = top, topFace = C.faceToward(st.mods[hub], z);
  C.ADJ[topFace].forEach(e => { const r = put(hub, e.g), m = put(r, away(r, hub)); put(m, away(m, r)); roles.push('a', 'b', 'c'); });
  return { st, roles };
}
const flower = buildFlower();
const rdStart = flower.st.mods.map(m => ({ R: m.R.slice(), t: m.t.slice() }));
const rdSteps = [];
{
  const st = C.cloneState(flower.st);
  for (let s = 0; s < STEPS.length; s++) {
    const adj = C.contacts(st);
    const moves = STEPS[s].map(([x, p, i]) => C.hingeMove(st, adj, x, p, i));
    const snapBefore = st.mods.map(m => ({ R: m.R.slice(), t: m.t.slice() }));
    moves.forEach(m => C.commit(st, m, 1));
    rdSteps.push({
      idx: s + 1,
      moves: moves.map(m => ({ x: m.x, A: m.A, B: m.B, u: m.u, th: m.th, ids: m.ids })),
      before: snapBefore
    });
  }
  var rdMeta = { roles: flower.roles, finalMods: st.mods };
}

process.stdout.write(JSON.stringify({
  V: C.V, N: C.N, F: C.F, EDGE: C.EDGE,
  gf: { bundle: gfBundle, moves: gfMoves, meta: gfMeta },
  rd: { start: rdStart, steps: rdSteps, meta: rdMeta }
}));
"""


def axis_angle(u, th):
    u = u / np.linalg.norm(u)
    c, s = math.cos(th), math.sin(th)
    t = 1.0 - c
    x, y, z = u
    return np.array([
        [t*x*x + c,   t*x*y - s*z, t*x*z + s*y],
        [t*x*y + s*z, t*y*y + c,   t*y*z - s*x],
        [t*x*z - s*y, t*y*z + s*x, t*z*z + c],
    ], dtype=float)


def ease_cubic(f):
    return 4*f*f*f if f < 0.5 else 1.0 - ((-2*f + 2)**3) / 2.0


def hex_rgb(h):
    h = h.lstrip('#')
    return np.array([int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)], dtype=float)


def load_font(size, bold=False):
    candidates = [
        "/System/Library/Fonts/SFNSMono.ttf",
        "/System/Library/Fonts/Menlo.ttc",
        "/System/Library/Fonts/Supplemental/Arial Bold.ttf" if bold else "/System/Library/Fonts/Supplemental/Arial.ttf",
        "/System/Library/Fonts/Helvetica.ttc",
    ]
    for c in candidates:
        if os.path.exists(c):
            try:
                return ImageFont.truetype(c, size)
            except Exception:
                pass
    return ImageFont.load_default()


FONT_TITLE = load_font(15 * SS, bold=True)
FONT_SUB = load_font(12 * SS, bold=False)
FONT_HUD = load_font(13 * SS, bold=True)


def make_camera(az, pol, r, target, fov_deg=30.0):
    s = math.sin(pol)
    pos = np.array([
        target[0] + r * s * math.cos(az),
        target[1] + r * s * math.sin(az),
        target[2] + r * math.cos(pol),
    ], dtype=float)
    fwd = (target - pos)
    fwd /= np.linalg.norm(fwd)
    up_world = np.array([0.0, 0.0, 1.0])
    right = np.cross(fwd, up_world)
    right /= np.linalg.norm(right)
    up = np.cross(right, fwd)
    f_len = 0.5 * H / math.tan(math.radians(fov_deg) * 0.5)
    # Match Three.js headlight direction (-0.5, 0.9, 1) in camera space
    sun_cam = np.array([-0.45, 0.75, -0.48])
    sun_cam /= np.linalg.norm(sun_cam)
    sun_world = sun_cam[0] * right + sun_cam[1] * up + (-sun_cam[2]) * fwd
    return pos, right, up, fwd, f_len, sun_world


def project(pts, pos, right, up, fwd, f_len):
    rel = pts - pos
    z = rel @ fwd
    x = (rel @ right) * (f_len / np.maximum(z, 0.1)) + W * 0.5
    y = -(rel @ up) * (f_len / np.maximum(z, 0.1)) + H * 0.5
    return x, y, z


def shade_color(base_rgb, n_world, sun_world, highlight=0.0):
    hemi = 0.5 + 0.5 * n_world[2]
    amb = 0.42 + 0.36 * hemi
    diff = max(0.0, float(np.dot(n_world, sun_world))) * 0.54
    intensity = min(1.18, amb + diff)
    col = base_rgb * intensity
    if highlight > 0:
        glow = hex_rgb('#FF6B35')
        col = col * (1.0 - highlight) + glow * highlight
    return tuple(int(max(0, min(255, round(c)))) for c in col)


def render_scene(V_can, N_can, F_can, mods, colors, active_ids, hinges, panels, cam_params, hud):
    pos, right, up, fwd, f_len, sun_world = cam_params
    img = Image.new("RGBA", (W, H), (13, 19, 25, 255))
    draw = ImageDraw.Draw(img, "RGBA")

    # Subtle background blueprint grid
    for gx in range(0, W, 40 * SS):
        draw.line([(gx, 0), (gx, H)], fill=(26, 37, 48, 90), width=1)
    for gy in range(0, H, 40 * SS):
        draw.line([(0, gy), (W, gy)], fill=(26, 37, 48, 90), width=1)

    # Sort modules back-to-front by center depth
    centers = np.array([m['t'] for m in mods])
    _, _, cz = project(centers, pos, right, up, fwd, f_len)
    order = np.argsort(-cz)

    # Draw shaded rhombus panels first if behind, or sort together? Actually panels lie in mid-plane of frame;
    # draw translucent panels onto an overlay sorted cleanly by panel center depth vs modules
    panel_depths = []
    for quad in panels:
        q = np.array(quad)
        _, _, qz = project(q, pos, right, up, fwd, f_len)
        panel_depths.append((float(np.mean(qz)), q))

    # Build combined draw list (modules + panels) sorted back-to-front
    items = [('mod', float(cz[i]), int(i)) for i in order]
    for qz, q in panel_depths:
        items.append(('panel', qz, q))
    items.sort(key=lambda it: -it[1])

    for kind, _, payload in items:
        if kind == 'panel':
            px, py, _ = project(payload, pos, right, up, fwd, f_len)
            pts2 = [(float(px[k]), float(py[k])) for k in range(len(px))]
            draw.polygon(pts2, fill=(255, 90, 31, 88), outline=(255, 122, 77, 170))
        else:
            mid = payload
            R = mods[mid]['R']
            t = mods[mid]['t']
            vw = (V_can @ R.T) + t
            nw = N_can @ R.T
            vx, vy, _ = project(vw, pos, right, up, fwd, f_len)
            base_col = colors[mid]
            hl = 0.24 if mid in active_ids else 0.0
            for f_idx, face in enumerate(F_can):
                n_w = nw[f_idx]
                fc = np.mean(vw[face], axis=0)
                if np.dot(n_w, pos - fc) <= 0:
                    continue
                poly = [(float(vx[v]), float(vy[v])) for v in face]
                fill = shade_color(base_col, n_w, sun_world, hl) + (255,)
                edge_col = (255, 138, 92, 230) if mid in active_ids else (10, 18, 24, 215)
                draw.polygon(poly, fill=fill)
                draw.line(poly + [poly[0]], fill=edge_col, width=max(1, SS))

    # Glowing hinge edge rods drawn on top for clear visual highlight
    for h in hinges:
        A = np.array(h['A'], dtype=float)
        B = np.array(h['B'], dtype=float)
        ext = 0.05 * (B - A)
        pts = np.vstack([A - ext, B + ext])
        hx, hy, _ = project(pts, pos, right, up, fwd, f_len)
        p0 = (float(hx[0]), float(hy[0]))
        p1 = (float(hx[1]), float(hy[1]))
        draw.line([p0, p1], fill=(255, 90, 31, 95), width=9 * SS)
        draw.line([p0, p1], fill=(255, 115, 55, 255), width=4 * SS)
        draw.line([p0, p1], fill=(255, 230, 190, 255), width=1 * SS)

    # HUD Chrome: top-left badge + bottom telemetry bar
    pad = 14 * SS
    draw.rectangle([(0, 0), (W - 1, H - 1)], outline=(38, 52, 68, 255), width=SS)

    # Top-left title pill (sized dynamically to text width)
    title = hud['title']
    subtitle = hud['subtitle']
    box_w = max(draw.textlength(title, font=FONT_TITLE), draw.textlength(subtitle, font=FONT_SUB)) + 24 * SS
    draw.rounded_rectangle([(pad, pad), (pad + box_w, pad + 44 * SS)], radius=6 * SS, fill=(17, 25, 34, 215), outline=(44, 59, 75, 255), width=SS)
    draw.text((pad + 10 * SS, pad + 6 * SS), title, font=FONT_TITLE, fill=(235, 241, 245, 255))
    draw.text((pad + 10 * SS, pad + 24 * SS), subtitle, font=FONT_SUB, fill=(148, 166, 178, 255))

    # Top-right closed-loop indicators (if provided)
    if 'loops' in hud:
        loops_closed = hud['loops']
        lbl = f"LOOPS  {loops_closed}/4"
        rw = max(118 * SS, draw.textlength(lbl, font=FONT_HUD) + 22 * SS)
        bx = W - pad - rw
        draw.rounded_rectangle([(bx, pad), (W - pad, pad + 44 * SS)], radius=6 * SS, fill=(17, 25, 34, 215), outline=(44, 59, 75, 255), width=SS)
        draw.text((bx + 10 * SS, pad + 6 * SS), lbl, font=FONT_HUD, fill=(235, 241, 245, 255))
        for k in range(4):
            cx = bx + (16 + k * 24) * SS
            cy = pad + 31 * SS
            r_pip = 6 * SS
            diamond = [(cx, cy - r_pip), (cx + r_pip + 2 * SS, cy), (cx, cy + r_pip), (cx - r_pip - 2 * SS, cy)]
            if k < loops_closed:
                draw.polygon(diamond, fill=(255, 90, 31, 255), outline=(255, 160, 120, 255))
            else:
                draw.polygon(diamond, fill=(26, 36, 46, 255), outline=(95, 112, 125, 255))

    # Bottom status chip + progress bar
    status_y = H - pad - 30 * SS
    status_text = hud['status']
    tw = draw.textlength(status_text, font=FONT_HUD)
    draw.rounded_rectangle([(pad, status_y), (pad + tw + 30 * SS, status_y + 24 * SS)], radius=5 * SS, fill=(17, 25, 34, 220), outline=(44, 59, 75, 255), width=SS)
    # Indicator dot
    dot_col = (255, 90, 31, 255) if hinges else (63, 154, 147, 255)
    draw.ellipse([(pad + 8 * SS, status_y + 8 * SS), (pad + 15 * SS, status_y + 15 * SS)], fill=dot_col)
    draw.text((pad + 21 * SS, status_y + 4 * SS), status_text, font=FONT_HUD, fill=(235, 241, 245, 255))

    # Progress bar along bottom edge
    prog = max(0.0, min(1.0, hud['progress']))
    bar_y = H - 5 * SS
    draw.rectangle([(0, bar_y), (W, H)], fill=(25, 35, 45, 255))
    if prog > 0:
        draw.rectangle([(0, bar_y), (int(W * prog), H)], fill=(255, 90, 31, 255))

    return img.resize((W_OUT, H_OUT), Image.Resampling.LANCZOS).convert("RGB")


def apply_move(mods_base, mv, frac):
    mods = [{'R': m['R'].copy(), 't': m['t'].copy()} for m in mods_base]
    A = np.array(mv['A'], dtype=float)
    u = np.array(mv['u'], dtype=float)
    Q = axis_angle(u, mv['th'] * frac)
    for mid in mv['ids']:
        mods[mid]['R'] = Q @ mods_base[mid]['R']
        mods[mid]['t'] = A + Q @ (mods_base[mid]['t'] - A)
    return mods


def encode_gif(frames_dir, out_gif, fps=16, max_colors=96):
    palette = os.path.join(frames_dir, "palette.png")
    pattern = os.path.join(frames_dir, "f_%04d.png")
    subprocess.run([
        "ffmpeg", "-y", "-v", "error", "-framerate", str(fps), "-i", pattern,
        "-vf", f"palettegen=max_colors={max_colors}:stats_mode=diff", palette
    ], check=True)
    subprocess.run([
        "ffmpeg", "-y", "-v", "error", "-framerate", str(fps), "-i", pattern, "-i", palette,
        "-lavfi", "paletteuse=dither=sierra2_4a:diff_mode=rectangle", "-loop", "0", out_gif
    ], check=True)


def build_golden_frame(data, out_gif, preview_dir=None):
    V_can = np.array(data['V'], dtype=float)
    N_can = np.array(data['N'], dtype=float)
    F_can = data['F']
    gf = data['gf']
    E1 = np.array(gf['meta']['E1'], dtype=float)
    E2 = np.array(gf['meta']['E2'], dtype=float)
    roles = gf['meta']['roles']
    placed_at = gf['meta']['placedAt']
    rhombi = gf['meta']['rhombi']

    COL_CORNER = hex_rgb('#2B4A73')
    COL_EDGE = hex_rgb('#3F9A93')
    COL_WAIT = hex_rgb('#B4BCC1')

    def colors_at(pos_idx):
        cols = []
        for cid in range(len(roles)):
            if pos_idx >= placed_at[cid]:
                cols.append(COL_CORNER if roles[cid] == 'corner' else COL_EDGE)
            else:
                cols.append(COL_WAIT)
        return cols

    def panels_at(pos_idx):
        ps = []
        for r in rhombi:
            if pos_idx >= r['closeAt']:
                a, b = r['a'], r['b']
                cs = [a*E1 + b*E2, (a+1)*E1 + b*E2, (a+1)*E1 + (b+1)*E2, a*E1 + (b+1)*E2]
                mid = sum(cs) * 0.25
                ps.append([mid + (c - mid) * 0.80 for c in cs])
        return ps

    normal = np.cross(E1, E2)
    normal /= np.linalg.norm(normal)
    az_face = math.atan2(normal[1], normal[0])
    az_start = az_face - 0.72
    az_mid = az_face - 0.44
    pol_start = 1.18
    pol_end = 1.28
    bundle_center = np.mean([np.array(m['t']) for m in gf['bundle']], axis=0)
    frame_center = E1 + E2

    bundle_mods = [{'R': np.array(m['R']).reshape(3, 3), 't': np.array(m['t'])} for m in gf['bundle']]
    final_mods = [{'R': np.array(m['R']).reshape(3, 3), 't': np.array(m['t'])} for m in gf['meta']['finalMods']]
    closing_moves = {54, 120, 133, 174}

    frames = []
    # 1. Intro hold on stowed launch bundle (10 frames)
    for k in range(10):
        s = k / 9.0
        cam = make_camera(az_start - 0.10 + 0.10 * s, pol_start, 38.0, bundle_center)
        frames.append((bundle_mods, colors_at(0), set(), [], panels_at(0), cam, {
            'title': 'SELF-ASSEMBLING GOLDEN FRAME',
            'subtitle': '21 cells · 0 free-flyers · stowed bundle',
            'loops': 0,
            'status': 'STOWED LAUNCH BUNDLE · 21 CELLS READY',
            'progress': 0.0
        }))

    # 2. All 174 moves
    for mv in gf['moves']:
        idx = mv['idx']
        mods_before = [{'R': np.array(m['R']).reshape(3, 3), 't': np.array(m['t'])} for m in mv['before']]
        deg = abs(math.degrees(mv['th']))
        kind = 'ROLL 126.87 deg' if deg > 60 else 'HAND-OVER 10.30 deg'
        n_sub = 4 if idx in closing_moves else 1
        for s in range(1, n_sub + 1):
            frac = ease_cubic(s / n_sub) if n_sub > 1 else 0.72
            mods_cur = apply_move(mods_before, mv, frac)
            prog = (idx - 1 + s / n_sub) / 174.0
            blend = min(1.0, prog * 1.25)
            tgt = bundle_center * (1.0 - blend) + frame_center * blend
            r_cam = 38.0 + 21.0 * blend
            az = az_start * (1.0 - prog) + az_mid * prog
            pol = pol_start * (1.0 - prog) + pol_end * prog
            cam = make_camera(az, pol, r_cam, tgt)
            loops_now = len(panels_at(idx if s == n_sub else idx - 1))
            frames.append((mods_cur, colors_at(idx - 1), set(mv['ids']), [{'A': mv['A'], 'B': mv['B']}],
                           panels_at(idx - 1), cam, {
                'title': 'SELF-ASSEMBLING GOLDEN FRAME',
                'subtitle': '21 cells · 174 edge pivots · 2-connected plate',
                'loops': loops_now,
                'status': f'MOVE {idx:03d}/174 · CELL {mv["x"]+1:02d} · {kind}',
                'progress': prog
            }))
            if idx in closing_moves and s == n_sub:
                for _ in range(3):
                    frames.append((apply_move(mods_before, mv, 1.0), colors_at(idx), set(), [], panels_at(idx), cam, {
                        'title': 'SELF-ASSEMBLING GOLDEN FRAME',
                        'subtitle': '21 cells · 174 edge pivots · 2-connected plate',
                        'loops': len(panels_at(idx)),
                        'status': f'LOOP {len(panels_at(idx))}/4 CLOSED AT MOVE {idx:03d}',
                        'progress': idx / 174.0
                    }))

    # 3. Outro gentle orbit showing finished wafer-thin 2x2 Golden Frame face-on & edge thickness (22 frames)
    for k in range(22):
        s = k / 21.0
        cam = make_camera(az_mid + 0.88 * s, pol_end, 59.0, frame_center)
        frames.append((final_mods, colors_at(174), set(), [], panels_at(174), cam, {
            'title': 'SELF-ASSEMBLING GOLDEN FRAME',
            'subtitle': '21 cells · 174 edge pivots · 2-connected plate',
            'loops': 4,
            'status': 'COMPLETE · 4/4 LOOPS LOCKED · THICKNESS 2*PHI',
            'progress': 1.0
        }))

    with tempfile.TemporaryDirectory() as tmp:
        for i, args in enumerate(frames):
            im = render_scene(V_can, N_can, F_can, *args)
            im.save(os.path.join(tmp, f"f_{i:04d}.png"))
            if preview_dir and i in (0, len(frames) // 2, len(frames) - 1):
                tag = {0: 'start', len(frames) // 2: 'mid', len(frames) - 1: 'end'}[i]
                im.save(os.path.join(preview_dir, f"gf_{tag}.png"))
        encode_gif(tmp, out_gif, fps=16, max_colors=96)
    return len(frames)


def build_rolling_demo(data, out_gif, preview_dir=None):
    V_can = np.array(data['V'], dtype=float)
    N_can = np.array(data['N'], dtype=float)
    F_can = data['F']
    rd = data['rd']
    roles = rd['meta']['roles']
    PALETTE = {
        'base': hex_rgb('#C9A227'), 'stem': hex_rgb('#8D99A5'), 'hub': hex_rgb('#2B4A73'),
        'a': hex_rgb('#2E7D83'), 'b': hex_rgb('#4FA8A0'), 'c': hex_rgb('#A7DACB'),
    }
    cols = [PALETTE[r] for r in roles]
    start_mods = [{'R': np.array(m['R']).reshape(3, 3), 't': np.array(m['t'])} for m in rd['start']]
    final_mods = [{'R': np.array(m['R']).reshape(3, 3), 't': np.array(m['t'])} for m in rd['meta']['finalMods']]

    az0 = -1.02
    pol0 = 1.24
    tgt_start = np.array([0.0, 0.0, 6.6])
    tgt_end = np.array([0.0, 0.0, 4.4])

    frames = []
    # 1. Intro Flower hold (12 frames)
    for k in range(12):
        s = k / 11.0
        cam = make_camera(az0 - 0.14 + 0.14 * s, pol0, 58.0, tgt_start)
        frames.append((start_mods, cols, set(), [], [], cam, {
            'title': 'ROLLING DODECAHEDRA',
            'subtitle': '20 cells · 5 synchronous arms · Flower -> Tower',
            'status': 'FLOWER · 20 CELLS · 19 CONTACTS',
            'progress': 0.0
        }))

    # 2. All 39 synchronous steps (5 concurrent moves per step)
    for stp in rd['steps']:
        idx = stp['idx']
        mods_before = [{'R': np.array(m['R']).reshape(3, 3), 't': np.array(m['t'])} for m in stp['before']]
        deg = abs(math.degrees(stp['moves'][0]['th']))
        is_roll = deg > 60
        kind = '5x ROLL 126.87 deg' if is_roll else '5x HAND-OVER 10.30 deg'
        n_sub = 3 if is_roll else 2
        active = set()
        hinges = []
        for mv in stp['moves']:
            active.update(mv['ids'])
            hinges.append({'A': mv['A'], 'B': mv['B']})
        for s in range(1, n_sub + 1):
            frac = ease_cubic(s / n_sub)
            mods_cur = [{'R': m['R'].copy(), 't': m['t'].copy()} for m in mods_before]
            for mv in stp['moves']:
                A = np.array(mv['A'], dtype=float)
                u = np.array(mv['u'], dtype=float)
                Q = axis_angle(u, mv['th'] * frac)
                for mid in mv['ids']:
                    mods_cur[mid]['R'] = Q @ mods_before[mid]['R']
                    mods_cur[mid]['t'] = A + Q @ (mods_before[mid]['t'] - A)
            prog = (idx - 1 + s / n_sub) / 39.0
            tgt = tgt_start * (1.0 - prog) + tgt_end * prog
            cam = make_camera(az0 + 0.45 * prog, pol0 - 0.05 * math.sin(prog * math.pi), 58.0 + 2.0 * prog, tgt)
            frames.append((mods_cur, cols, active, hinges, [], cam, {
                'title': 'ROLLING DODECAHEDRA',
                'subtitle': '20 cells · 5 synchronous arms · Flower -> Tower',
                'status': f'STEP {idx:02d}/39 · {kind}',
                'progress': prog
            }))

    # 3. Outro Tower orbit (24 frames)
    for k in range(24):
        s = k / 23.0
        cam = make_camera(az0 + 0.45 + 0.45 * s, pol0, 60.0, tgt_end)
        frames.append((final_mods, cols, set(), [], [], cam, {
            'title': 'ROLLING DODECAHEDRA',
            'subtitle': '20 cells · 5 synchronous arms · Flower -> Tower',
            'status': 'TOWER COMPLETE · 5 LEGS · FACE-TO-FACE LOCKED',
            'progress': 1.0
        }))

    with tempfile.TemporaryDirectory() as tmp:
        for i, args in enumerate(frames):
            im = render_scene(V_can, N_can, F_can, *args)
            im.save(os.path.join(tmp, f"f_{i:04d}.png"))
            if preview_dir and i in (0, len(frames) // 2, len(frames) - 1):
                tag = {0: 'start', len(frames) // 2: 'mid', len(frames) - 1: 'end'}[i]
                im.save(os.path.join(preview_dir, f"rd_{tag}.png"))
        encode_gif(tmp, out_gif, fps=16, max_colors=96)
    return len(frames)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--preview-dir", default=None)
    args = ap.parse_args()
    if args.preview_dir:
        os.makedirs(args.preview_dir, exist_ok=True)
    os.makedirs(os.path.join(ROOT, "assets"), exist_ok=True)

    raw = subprocess.check_output([
        "node", "-e", NODE_EXPORT_JS,
        os.path.join(ROOT, "src", "dodeca-core.js"),
        os.path.join(ROOT, "demos", "self-assembling-golden-frame.html"),
        os.path.join(ROOT, "demos", "rolling-dodecahedra.html"),
    ], text=True)
    data = json.loads(raw)

    gf_gif = os.path.join(ROOT, "assets", "golden-frame-assembly.gif")
    rd_gif = os.path.join(ROOT, "assets", "rolling-dodecahedra.gif")
    nf_gf = build_golden_frame(data, gf_gif, args.preview_dir)
    nf_rd = build_rolling_demo(data, rd_gif, args.preview_dir)

    print(f"Rendered {gf_gif} ({nf_gf} frames, {os.path.getsize(gf_gif)/1024:.1f} KiB)")
    print(f"Rendered {rd_gif} ({nf_rd} frames, {os.path.getsize(rd_gif)/1024:.1f} KiB)")


if __name__ == "__main__":
    main()
