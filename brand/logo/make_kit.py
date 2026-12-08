"""QCsaber logo kit masters: symbol, small-size cut, reversed, custom wordmark, lockups. All geometry computed."""
import math, pathlib
OUT = pathlib.Path(r'C:\Users\Manohar Ghosh\OneDrive\Desktop\Website for quantum computing\brand\logo')
OUT.mkdir(parents=True, exist_ok=True)

INK, ORANGE, PAPER = '#111114', '#f65311', '#adaaa5'
TAN15 = math.tan(math.radians(15))
R2 = math.sqrt(2)

def rot(pts, deg, cx, cy):
    a = math.radians(deg); ca, sa = math.cos(a), math.sin(a)
    return [(cx + x * ca - y * sa, cy + x * sa + y * ca) for x, y in pts]

def mv(pts, dx, dy, s=1.0):
    return [(dx + x * s, dy + y * s) for x, y in pts]

def d(pts):
    return 'M' + ' L'.join(f'{x:.2f} {y:.2f}' for x, y in pts) + ' Z'

def svg(body, w, h, title, extra=''):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:g} {h:g}"{extra}>'
            f'<title>{title}</title>{body}</svg>\n')

def path(pts, fill):
    return f'<path fill="{fill}" d="{d(pts)}"/>'

# ---------------------------------------------------------------- symbol geometry
def q_frame(x0, y0, w, h, t, k):
    """A square Q: frame x0..x0+w, y0..y0+h with walls t, cut by a 45-degree channel of half-width k
    (perpendicular) through the inner bottom-right corner. One polygon."""
    x1, y1 = x0 + w, y0 + h
    kk = k * R2
    # channel edges: y - x = (y1 - x1) -/+ kk
    return [(x0, y0), (x1, y0), (x1, y1 - kk), (x1 - t, y1 - t - kk), (x1 - t, y0 + t), (x0 + t, y0 + t),
            (x0 + t, y1 - t), (x1 - t - kk, y1 - t), (x1 - kk, y1), (x0, y1)]

def sabre(L, bh, gw, G, grip, gh):
    """One polygon, local coords: guard centred on x=0, blade to the tip at x=L, grip back to x=-grip."""
    tt = bh / TAN15
    pts = [(-gw - grip, -gh), (-gw, -gh), (-gw, -G), (gw, -G), (gw, -bh), (L - tt, -bh), (L, 0),
           (L - tt, bh), (gw, bh), (gw, G), (-gw, G), (-gw, gh), (-gw - grip, gh)]
    return pts if grip > 0 else [p for p in pts if p[0] >= -gw]

def symbol_parts(small=False, reversed_=False):
    if not small:
        o0, size, t, k = 28, 184, 34, 22
        if reversed_:
            t = 32           # light-on-dark reads heavier: thin the walls
        L, bh, gw, G, grip, gh = 146, 10, 7, 26, 33, 8
    else:  # small-size cut: heavier walls, wider channel, broader blade, short grip
        o0, size, t, k = 24, 192, 44, 34
        if reversed_:
            t = 42
        L, bh, gw, G, grip, gh = 152, 16, 10, 36, 18, 11
    q = q_frame(o0, o0, size, size, t, k)
    c = o0 + size / 2
    s = rot(sabre(L, bh, gw, G, grip, gh), 45, c, c)
    return q, s

def bbox(polys):
    xs = [x for p in polys for x, _ in p]; ys = [y for p in polys for _, y in p]
    return min(xs), min(ys), max(xs), max(ys)

def centred(polys, canvas=256, nudge_up=0.0):
    x0, y0, x1, y1 = bbox(polys)
    dx = (canvas - (x1 - x0)) / 2 - x0
    dy = (canvas - (y1 - y0)) / 2 - y0 - nudge_up
    return [mv(p, dx, dy) for p in polys]

def symbol_svg(q, s, q_fill, s_fill, title):
    q, s = centred([q, s], nudge_up=2)   # optical centre a touch above the geometric centre
    return svg(path(q, q_fill) + path(s, s_fill), 256, 256, title)

# ---------------------------------------------------------------- wordmark: square-cut capitals
H, T = 184, 32
M1, M2 = (H - T) / 2, (H + T) / 2
SPUR = 56

def L_Q(w=120):
    k = 22
    q = q_frame(0, 0, w, H, T, k)
    # the tail is a short blade along 45 degrees through the inner corner, starting inside the counter
    bh = 11
    tt = bh / TAN15
    s0, s1 = -30, T * R2 + 40
    tail = [(s0, -bh), (s1 - tt, -bh), (s1, 0), (s1 - tt, bh), (s0, bh)]
    tail = rot(tail, 45, w - T, H - T)
    # the tail hangs below the baseline, so the next letter may start over it: clear the tail at the baseline by ~10
    return [(q, 'ink'), (tail, 'accent')], w + 2

def L_C(w=112):
    return [([(0, 0), (w, 0), (w, SPUR), (w - T, SPUR), (w - T, T), (T, T), (T, H - T), (w - T, H - T),
              (w - T, H - SPUR), (w, H - SPUR), (w, H), (0, H)], 'ink')], w

def L_S(w=112):
    return [([(0, 0), (w, 0), (w, SPUR), (w - T, SPUR), (w - T, T), (T, T), (T, M1), (w, M1), (w, H), (0, H),
              (0, H - SPUR), (T, H - SPUR), (T, H - T), (w - T, H - T), (w - T, M2), (0, M2)], 'ink')], w

def L_A(w=120, c=40):
    ci = c + T * R2      # inner chamfer line x + y = ci (offset by T)
    outer = [(0, H), (0, c), (c, 0), (w - c, 0), (w, c), (w, H), (w - T, H), (w - T, M2 + 8), (T, M2 + 8), (T, H)]
    counter = [(T, ci - T), (ci - T, T), (w - (ci - T), T), (w - T, ci - T), (w - T, M1 + 8), (T, M1 + 8)]
    return [(outer, 'ink'), (counter, 'hole')], w

def L_B(w=118, step=12):
    outer = [(0, 0), (w - step, 0), (w - step, M1), (w, M1), (w, H), (0, H)]
    up = [(T, T), (w - step - T, T), (w - step - T, M1), (T, M1)]
    lo = [(T, M2), (w - T, M2), (w - T, H - T), (T, H - T)]
    return [(outer, 'ink'), (up, 'hole'), (lo, 'hole')], w

def L_E(w=104, arm=14):
    return [([(0, 0), (w, 0), (w, T), (T, T), (T, M1), (w - arm, M1), (w - arm, M2), (T, M2), (T, H - T), (w, H - T),
              (w, H), (0, H)], 'ink')], w

def L_R(w=118):
    bowl = [(0, 0), (w, 0), (w, M2), (0, M2)]
    counter = [(T, T), (w - T, T), (w - T, M1), (T, M1)]
    stem = [(0, M2 - 1), (T, M2 - 1), (T, H), (0, H)]
    # 60-degree leg, stroke T measured square to the leg
    lw = T / math.sin(math.radians(60)); run = (H - M2 + 1) / math.tan(math.radians(60))
    a = w - run - lw
    leg = [(a, M2 - 1), (a + lw, M2 - 1), (w, H), (w - lw, H)]
    return [(bowl, 'ink'), (counter, 'hole'), (stem, 'ink'), (leg, 'ink')], w

def wordmark_shapes(gap=24):
    shapes, x = [], 0
    for fn in (L_Q, L_C, L_S, L_A, L_B, L_E, L_R):
        parts, adv = fn()
        for p, kind in parts:
            shapes.append((mv(p, x, 0), kind))
        x += adv + gap
    return shapes, x - gap

def shapes_svg(shapes, dx, dy, s, ink, accent):
    """Ink shapes with their holes go in one evenodd path; overlaps are drawn as separate same-colour paths."""
    out, group = [], []
    def flush():
        if group:
            out.append(f'<path fill="{ink}" fill-rule="evenodd" d="{" ".join(d(mv(p, dx, dy, s)) for p in group)}"/>')
            group.clear()
    for p, kind in shapes:
        if kind == 'accent':
            flush(); out.append(path(mv(p, dx, dy, s), accent))
        elif kind == 'hole':
            group.append(p)
        else:
            flush(); group.append(p)
    flush()
    return ''.join(out)

# ---------------------------------------------------------------- write the masters
def write(name, text):
    (OUT / name).write_text(text, encoding='utf8')

q, s = symbol_parts()
write('qcsaber-symbol.svg', symbol_svg(q, s, INK, ORANGE, 'QCsaber'))
write('qcsaber-symbol-ink.svg', symbol_svg(q, s, INK, INK, 'QCsaber'))
qs, ss = symbol_parts(small=True)
write('qcsaber-symbol-small.svg', symbol_svg(qs, ss, INK, ORANGE, 'QCsaber'))
write('qcsaber-symbol-small-ink.svg', symbol_svg(qs, ss, INK, INK, 'QCsaber'))
qr, sr = symbol_parts(reversed_=True)
write('qcsaber-symbol-reversed.svg', symbol_svg(qr, sr, PAPER, ORANGE, 'QCsaber'))

shapes, WW = wordmark_shapes()
DESC = max(y for p, _ in shapes for _, y in p) - H        # the Q tail hangs below the baseline
write('qcsaber-wordmark.svg', svg(shapes_svg(shapes, 0, 0, 1, INK, ORANGE), WW, H + DESC, 'QCsaber'))
write('qcsaber-wordmark-reversed.svg', svg(shapes_svg(shapes, 0, 0, 1, PAPER, ORANGE), WW, H + DESC, 'QCsaber'))

def lockup_h(q_fill, s_fill, ink, accent, q, s, clear=34):
    """clear: clear space round the lockup, one Q wall (34) by default; 0 gives a tight box for the site header."""
    qq, ssb = centred([q, s], nudge_up=0)
    sym = path(qq, q_fill) + path(ssb, s_fill)
    x0, y0, x1, y1 = bbox([qq, ssb])
    sc = 0.6                               # cap height = 0.6 of the Q square
    qx0, qy0b, qx1, qy1b = bbox([qq])
    cap = (qy1b - qy0b) * sc
    sc = cap / H
    gap = (qx1 - qx0) * 0.30
    wx = x1 + gap - (x1 - qx1)             # measure the gap from the square, let the tip hang into it
    wy = qy0b + ((qy1b - qy0b) - cap) / 2
    body = sym + shapes_svg(shapes, wx, wy, sc, ink, accent)
    right = wx + WW * sc
    bottom = max(y1, wy + (H + DESC) * sc)  # the sabre tip and the Q tail hang below the square
    vb = f'{qx0 - clear:.2f} {qy0b - clear:.2f} {right - qx0 + 2 * clear:.2f} {bottom - qy0b + 2 * clear:.2f}'
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}"><title>QCsaber</title>{body}</svg>\n'

def lockup_v(q_fill, s_fill, ink, accent, q, s):
    qq, ssb = centred([q, s], nudge_up=0)
    x0, y0, x1, y1 = bbox([qq, ssb])
    qx0, qy0, qx1, qy1 = bbox([qq])
    ww = (qx1 - qx0) * 1.9
    sc = ww / WW
    cx = (qx0 + qx1) / 2
    wy = y1 + 40
    body = path(qq, q_fill) + path(ssb, s_fill) + shapes_svg(shapes, cx - ww / 2, wy, sc, ink, accent)
    bottom = wy + (H + DESC) * sc
    clear = 34
    left = cx - ww / 2
    vb = f'{left - clear:.2f} {qy0 - clear:.2f} {ww + 2 * clear:.2f} {bottom - qy0 + 2 * clear:.2f}'
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}"><title>QCsaber</title>{body}</svg>\n'

write('qcsaber-horizontal.svg', lockup_h(INK, ORANGE, INK, ORANGE, q, s))
write('qcsaber-horizontal-ink.svg', lockup_h(INK, INK, INK, INK, q, s))
write('qcsaber-horizontal-reversed.svg', lockup_h(PAPER, ORANGE, PAPER, ORANGE, qr, sr))
write('qcsaber-stacked.svg', lockup_v(INK, ORANGE, INK, ORANGE, q, s))
write('qcsaber-stacked-reversed.svg', lockup_v(PAPER, ORANGE, PAPER, ORANGE, qr, sr))
def tile(scale):
    qt, st = symbol_parts(small=True, reversed_=True)
    qt, st = centred([qt, st], nudge_up=2)
    o = 128 * (1 - scale)
    qt, st = mv(qt, o, o, scale), mv(st, o, o, scale)
    return svg(f'<rect width="256" height="256" fill="{INK}"/>' + path(qt, PAPER) + path(st, ORANGE), 256, 256, 'QCsaber')
write('qcsaber-icon-tile.svg', tile(0.74))      # app icons: apple-touch, 192, 512
write('qcsaber-favicon.svg', tile(0.9))         # browser tab: as large as the tile allows
write('qcsaber-icon-maskable.svg', tile(0.62))  # inside the maskable safe circle
print('ok', sorted(p.name for p in OUT.glob('*.svg')))

# ---------------------------------------------------------------- the site's React component, from the same geometry
import re
SITE = OUT.parent.parent / 'src' / 'components' / 'Logo.jsx'
INK_T, ACC_T = 'currentColor', 'var(--color-accent)'
lock = lockup_h(INK_T, ACC_T, INK_T, ACC_T, q, s, clear=0)
vb = re.search(r'viewBox="([^"]+)"', lock).group(1)
inner = re.search(r'</title>(.*)</svg>', lock).group(1).replace('fill-rule=', 'fillRule=')
sym_inner = re.search(r'</title>(.*)</svg>', symbol_svg(q, s, INK_T, ACC_T, 'QCsaber')).group(1)
SITE.write_text(f"""// Generated by brand/logo/make_kit.py from the logo masters. Change the script and rerun; do not edit by hand.
// Ink parts take currentColor; the sabre and the wordmark's Q tail take the accent token.

export function Logo({{ className = 'logo' }}) {{
  return (
    <svg className={{className}} viewBox="{vb}" aria-hidden="true" focusable="false">
      {inner}
    </svg>
  );
}}

export function Mark({{ className = 'mark' }}) {{
  return (
    <svg className={{className}} viewBox="0 0 256 256" aria-hidden="true" focusable="false">
      {sym_inner}
    </svg>
  );
}}
""", encoding='utf8')
print('logo viewBox', vb)
