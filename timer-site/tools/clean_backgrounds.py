"""
Removes the baked-in UI (header, tabs, ring, text, buttons, sound panel, link)
from the three design images so their painted scenery can be used as page
backgrounds. Usage:
  python3 tools/clean_backgrounds.py <focus.png> <meditation.png> <winddown.png> <out_dir>
Needs: opencv-python-headless, numpy, pillow.
"""
import sys, os
import cv2
import numpy as np
from PIL import Image

# Coordinates are for the 1024x1536 originals.
# kinds:
#   fill  shape sigma        -> replace area with a smooth continuation of its surroundings
#   marks x0 y0 x1 y1        -> repaint only contrasting marks (text, icons, thin lines)
#   untint x0 y0 x1 y1 r     -> undo a translucent panel tint, then repaint its outline
# shapes: ('r', x0,y0,x1,y1) rounded-rect, ('c', cx,cy,r) circle, ('a', cx,cy,rin,rout) ring
LAYOUT = {
  'focus': [
    ('fill', ('r', 40, 25, 265, 90)), ('fill', ('r', 915, 25, 995, 90)),
    ('fill', ('r', 100, 120, 924, 218)),
    ('fill', ('c', 510, 537, 302)),
    ('fill', ('r', 295, 850, 730, 985)), ('fill', ('c', 797, 915, 44)),
    ('fill', ('r', 100, 1008, 925, 1373)),
    ('fill', ('r', 320, 1398, 712, 1472)),
  ],
  'meditation': [
    ('fill', ('r', 40, 25, 265, 90)), ('fill', ('r', 915, 25, 995, 90)),
    ('fill', ('r', 84, 120, 942, 226)),
    ('fill', ('a', 507, 548, 255, 318)), ('fill', ('c', 512, 268, 22)),
    ('fill', ('r', 295, 460, 735, 615)), ('fill', ('r', 390, 618, 635, 688)),
    ('soften', ('r', 270, 300, 750, 610), 6),
    ('fill', ('r', 262, 850, 762, 1018)), ('fill', ('c', 805, 933, 58)),
    ('fill', ('r', 52, 1014, 974, 1400)),
    ('fill', ('r', 320, 1408, 712, 1487)),
  ],
  'winddown': [
    ('marks', 40, 30, 250, 105), ('marks', 915, 30, 1000, 105),
    ('marks', 120, 150, 640, 222), ('outline', ('r', 108, 143, 916, 230)),
    ('untint', ('r', 108, 143, 916, 230), 16),
    ('fill', ('r', 640, 144, 918, 229)),
    ('stroke', ('a', 510, 555, 250, 290)), ('stroke', ('c', 513, 292, 20)),
    ('marks', 300, 470, 720, 610), ('marks', 390, 615, 640, 680),
    ('fill', ('r', 280, 858, 674, 974)), ('fill', ('c', 743, 916, 50)),
    ('marks', 100, 1022, 925, 1345), ('outline', ('r', 90, 1011, 935, 1352)),
    ('fill', ('r', 420, 1036, 895, 1108)),
    ('untint', ('r', 90, 1011, 935, 1352), 16),
    ('fill', ('r', 335, 1385, 690, 1452)),
  ],
}

def shape_mask(shape, h, w):
    m = np.zeros((h, w), np.uint8)
    k, a = shape[0], shape[1:]
    if k == 'r':
        x0, y0, x1, y1 = a
        r = min(40, (y1 - y0) // 2)
        cv2.rectangle(m, (x0 + r, y0), (x1 - r, y1), 255, -1)
        cv2.rectangle(m, (x0, y0 + r), (x1, y1 - r), 255, -1)
        for cx, cy in ((x0 + r, y0 + r), (x1 - r, y0 + r), (x0 + r, y1 - r), (x1 - r, y1 - r)):
            cv2.circle(m, (cx, cy), r, 255, -1)
    elif k == 'c':
        cv2.circle(m, (a[0], a[1]), a[2], 255, -1)
    elif k == 'a':
        cv2.circle(m, (a[0], a[1]), (a[2] + a[3]) // 2, 255, a[3] - a[2])
    return m

def smooth_fill(img, mask, sigma):
    """Normalized convolution: fill masked pixels from a blurred average of valid neighbours."""
    valid = (mask == 0).astype(np.float32)
    f = img.astype(np.float32)
    out = f.copy()
    filled = np.zeros_like(valid)
    for s in (sigma, sigma * 2, sigma * 4):
        num = cv2.GaussianBlur(f * valid[..., None], (0, 0), s)
        den = cv2.GaussianBlur(valid, (0, 0), s)[..., None]
        est = num / np.maximum(den, 1e-4)
        take = ((mask > 0) & (filled == 0) & (den[..., 0] > 0.02))
        out[take] = est[take]
        filled[take] = 1
    return out

def untint(img, mask, x0, y0, x1, y1, r):
    """Undo a translucent panel tint: per-row brightness gain measured just outside
    vs just inside the panel's left/right edges, smoothed vertically."""
    h, w = img.shape[:2]
    f = img.astype(np.float32)
    def col_mean(a, b, y):
        a, b = max(0, a), min(w, b)
        return f[y, a:b].mean(axis=0)
    rows = np.arange(y0, y1)
    gains = []
    for y in rows:
        out = (col_mean(x0 - 22, x0 - 6, y) + col_mean(x1 + 6, x1 + 22, y)) / 2
        inn = (col_mean(x0 + 8, x0 + 24, y) + col_mean(x1 - 24, x1 - 8, y)) / 2
        gains.append((out + 2) / (inn + 2))
    g = np.clip(np.array(gains, np.float32), 0.7, 1.8)
    g = cv2.GaussianBlur(g.reshape(-1, 1, 3), (1, 0), sigmaX=0.1, sigmaY=25).reshape(-1, 3)
    inner = np.zeros((h, w), np.uint8)
    cv2.rectangle(inner, (x0 + 4, y0 + 4), (x1 - 4, y1 - 4), 255, -1)
    soft = cv2.GaussianBlur(inner.astype(np.float32) / 255, (0, 0), 4)
    gain_img = np.ones((h, w, 3), np.float32)
    gain_img[y0:y1, :] = g[:, None, :]
    out = f * (1 + (gain_img - 1) * soft[..., None])
    img[:] = np.clip(out, 0, 255).astype(np.uint8)
    edge = np.zeros((h, w), np.uint8)
    rr = min(r, (y1 - y0) // 2)
    cv2.rectangle(edge, (x0 + rr, y0), (x1 - rr, y1), 255, 12)
    cv2.rectangle(edge, (x0, y0 + rr), (x1, y1 - rr), 255, 12)
    for cx, cy in ((x0 + rr, y0 + rr), (x1 - rr, y0 + rr), (x0 + rr, y1 - rr), (x1 - rr, y1 - rr)):
        cv2.circle(edge, (cx, cy), rr, 255, 12)
    inner2 = np.zeros((h, w), np.uint8)
    cv2.rectangle(inner2, (x0 + rr, y0 + 8), (x1 - rr, y1 - 8), 255, -1)
    cv2.rectangle(inner2, (x0 + 8, y0 + rr), (x1 - 8, y1 - rr), 255, -1)
    mask |= edge & ~inner2

def marks(img, mask, x0, y0, x1, y1):
    """Mask pixels that stand out from the local background (text, icons, slider lines)."""
    roi = img[y0:y1, x0:x1]
    gray = cv2.cvtColor(roi, cv2.COLOR_BGR2GRAY).astype(np.int16)
    bg = cv2.medianBlur(cv2.cvtColor(roi, cv2.COLOR_BGR2GRAY), 41).astype(np.int16)
    diff = np.abs(gray - bg)
    m = (diff > 14).astype(np.uint8) * 255
    m = cv2.dilate(m, np.ones((9, 9), np.uint8))
    mask[y0:y1, x0:x1] |= m

def pushpull(img, valid):
    """Pyramid fill: masked pixels get a smooth interpolation of the valid ones."""
    f = img.astype(np.float32)
    w = valid.astype(np.float32)
    cols, ws = [f * w[..., None]], [w]
    while min(ws[-1].shape) > 4:
        cols.append(cv2.pyrDown(cols[-1]))
        ws.append(cv2.pyrDown(ws[-1]))
    out = cols[-1] / np.maximum(ws[-1], 1e-4)[..., None]
    for c, wt in zip(reversed(cols[:-1]), reversed(ws[:-1])):
        up = cv2.pyrUp(out, dstsize=(c.shape[1], c.shape[0]))
        a = np.minimum(wt * 1.0, 1.0)[..., None]
        out = np.where(a > 1e-3, c / np.maximum(wt, 1e-4)[..., None], 0) * a + up * (1 - a)
    return out

def clean(path, layout):
    img = cv2.imread(path)
    h, w = img.shape[:2]
    # 1) thin marks and outlines: classic inpainting
    stroke = np.zeros((h, w), np.uint8)
    for el in layout:
        if el[0] == 'marks':
            marks(img, stroke, *el[1:])
        elif el[0] == 'stroke':
            stroke |= cv2.dilate(shape_mask(el[1], h, w), np.ones((5, 5), np.uint8))
        elif el[0] == 'outline':
            sm = shape_mask(el[1], h, w)
            stroke |= cv2.subtract(cv2.dilate(sm, np.ones((9, 9), np.uint8)), cv2.erode(sm, np.ones((9, 9), np.uint8)))
    if stroke.any():
        img = cv2.inpaint(img, stroke, 7, cv2.INPAINT_TELEA)
    allmask = stroke.copy()
    fillpre = np.zeros((h, w), np.uint8)
    for el in layout:
        if el[0] == 'fill':
            fillpre |= cv2.dilate(shape_mask(el[1], h, w), np.ones((15, 15), np.uint8))
    # 2) untint translucent panels: fit inside = a*outside + b across the edge, invert.
    for el in layout:
        if el[0] != 'untint':
            continue
        m = shape_mask(el[1], h, w)
        gap = el[2]
        f = img.astype(np.float32)
        low = cv2.GaussianBlur(f, (0, 0), 3)
        dist_in = cv2.distanceTransform(m, cv2.DIST_L2, 5)
        dist_out = cv2.distanceTransform(255 - m, cv2.DIST_L2, 5)
        inner_band = (dist_in > 10) & (dist_in < 16)
        ys, xs = np.nonzero(inner_band)
        # matching outside point: walk outward along the gradient of the distance field
        gy, gx = np.gradient(cv2.GaussianBlur(dist_in, (0, 0), 3))
        n = np.sqrt(gx ** 2 + gy ** 2) + 1e-6
        step = dist_in[ys, xs] + gap
        ox = np.clip((xs - gx[ys, xs] / n[ys, xs] * step).round().astype(int), 0, w - 1)
        oy = np.clip((ys - gy[ys, xs] / n[ys, xs] * step).round().astype(int), 0, h - 1)
        ok = (dist_out[oy, ox] > 2) & (fillpre[ys, xs] == 0) & (fillpre[oy, ox] == 0)
        inside = low[ys[ok], xs[ok]]
        outside = low[oy[ok], ox[ok]]
        res = f.copy()
        for c in range(3):
            yn = ys[ok] / h
            tall = m.any(axis=1).sum() > 150
            A = np.vstack([outside[:, c], np.ones(ok.sum()), yn if tall else np.zeros(ok.sum())]).T
            (ca, cb, cy), *_ = np.linalg.lstsq(A, inside[:, c], rcond=None)
            if not tall:
                cy = 0.0
            ca = max(ca, 0.2)
            yy = (np.arange(h, dtype=np.float32) / h)[:, None]
            res[..., c] = (f[..., c] - cb - cy * yy) / ca
        soft = cv2.GaussianBlur(m.astype(np.float32) / 255, (0, 0), 2.5)[..., None]
        img = np.clip(f * (1 - soft) + res * soft, 0, 255).astype(np.uint8)
        # repaint the seam
        seam = cv2.subtract(cv2.dilate(m, np.ones((17, 17), np.uint8)), cv2.erode(m, np.ones((17, 17), np.uint8)))
        img = cv2.inpaint(img, seam, 5, cv2.INPAINT_TELEA)
        allmask |= m
    # 3) opaque UI: one combined smooth fill
    fill = np.zeros((h, w), np.uint8)
    for el in layout:
        if el[0] == 'fill':
            fill |= shape_mask(el[1], h, w)
    if fill.any():
        fill = cv2.dilate(fill, np.ones((9, 9), np.uint8))
        est = pushpull(img, fill == 0)
        soft = cv2.GaussianBlur(fill.astype(np.float32) / 255, (0, 0), 2)[..., None]
        img = np.clip(img.astype(np.float32) * (1 - soft) + est * soft, 0, 255).astype(np.uint8)
        allmask |= fill
    for el in layout:
        if el[0] == 'soften':
            m = cv2.GaussianBlur(shape_mask(el[1], h, w).astype(np.float32) / 255, (0, 0), 20)[..., None]
            b = cv2.GaussianBlur(img, (0, 0), el[2]).astype(np.float32)
            img = np.clip(img * (1 - m) + b * m, 0, 255).astype(np.uint8)
    feather = cv2.GaussianBlur(allmask.astype(np.float32) / 255, (0, 0), 6)[..., None]
    out = img.astype(np.float32)
    rng = np.random.default_rng(1)
    out += rng.normal(0, 2.0, out.shape).astype(np.float32) * feather
    return np.clip(out, 0, 255).astype(np.uint8), allmask

if __name__ == '__main__':
    focus, med, wind, outdir = sys.argv[1:5]
    os.makedirs(outdir, exist_ok=True)
    for name, path in (('focus', focus), ('meditation', med), ('winddown', wind)):
        out, mask = clean(path, LAYOUT[name])
        rgb = Image.fromarray(cv2.cvtColor(out, cv2.COLOR_BGR2RGB))
        rgb.save(os.path.join(outdir, f'bg-{name}.jpg'), quality=84, optimize=True, progressive=True)
        rgb.save(os.path.join(outdir, f'bg-{name}.webp'), quality=82, method=6)
        if os.environ.get('DEBUG'):
            cv2.imwrite(os.path.join(outdir, f'mask-{name}.png'), mask)
    print('done')
