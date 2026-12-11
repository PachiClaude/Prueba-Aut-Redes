"""Escenas espaciales con aspecto 3D (esferas iluminadas con texturas procedurales).

Todo se calcula con numpy: planetas con luz, sombra, rotacion y atmosfera, un
fondo de estrellas en varias capas con paralaje y movimiento de camara.

Escenas: earth_meteors, gas_giant, asteroid, sun, moon
"""
import math
import subprocess

import numpy as np
from PIL import Image

W, H = 540, 960
OUT_W, OUT_H, FPS = 1080, 1920, 30


# ---------- ruido y texturas ----------

def value_noise(shape, scale, seed, octaves=5):
    rng = np.random.default_rng(seed)
    h, w = shape
    out = np.zeros(shape)
    amp, tot = 1.0, 0.0
    for o in range(octaves):
        gh, gw = max(2, int(scale * 2 ** o)), max(2, int(scale * 2 ** o * w / h))
        grid = rng.random((gh, gw)).astype(np.float32)
        img = Image.fromarray(grid, mode="F").resize((w, h), Image.BICUBIC)
        out += amp * np.asarray(img)
        tot += amp
        amp *= 0.5
    out /= tot
    return (out - out.min()) / (out.max() - out.min() + 1e-9)


def lerp_palette(t, stops):
    t = np.clip(t, 0, 1)
    xs = np.array([s[0] for s in stops])
    cols = np.array([s[1] for s in stops], dtype=float)
    return np.stack([np.interp(t, xs, cols[:, c]) for c in range(3)], -1) / 255


def seamless(tex):
    tw = tex.shape[1]
    w = np.sin(np.pi * np.arange(tw) / tw)[None, :, None] ** 2
    return tex * w + np.roll(tex, tw // 2, axis=1) * (1 - w)


def tex_gas(seed):
    th, tw = 256, 512
    lat = np.linspace(-1, 1, th)[:, None] * np.ones((1, tw))
    n = value_noise((th, tw), 3, seed)
    band = 0.5 + 0.5 * np.sin(lat * 18 + n * 5)
    return lerp_palette(band * 0.85 + n * 0.15, [(0, (150, 95, 60)), (0.35, (205, 160, 115)),
                                                 (0.6, (240, 222, 190)), (0.8, (190, 130, 85)), (1, (245, 235, 215))])


def tex_rock(seed, tint=(1.0, 1.0, 1.0)):
    th, tw = 256, 512
    n = value_noise((th, tw), 4, seed, octaves=6)
    rng = np.random.default_rng(seed + 7)
    yy, xx = np.mgrid[0:th, 0:tw]
    crat = np.zeros((th, tw))
    for _ in range(60):
        cy, cx, r = rng.integers(0, th), rng.integers(0, tw), rng.uniform(3, 18)
        d = np.sqrt((yy - cy) ** 2 + np.minimum(abs(xx - cx), tw - abs(xx - cx)) ** 2) / r
        crat += np.where(d < 1, -0.25 * (1 - d ** 2), 0) + np.where((d > 0.9) & (d < 1.2), 0.12, 0)
    g = np.clip(0.35 + 0.5 * n + crat, 0, 1)
    return np.stack([g * tint[0], g * tint[1], g * tint[2]], -1) * 0.9


def tex_earth(seed):
    th, tw = 1024, 2048
    n = value_noise((th, tw), 3, seed, octaves=6)
    lat = np.abs(np.linspace(-1, 1, th))[:, None] * np.ones((1, tw))
    land = n > 0.5
    ocean = lerp_palette(n, [(0, (10, 35, 90)), (1, (25, 80, 150))])
    ground = lerp_palette(value_noise((th, tw), 6, seed + 1), [(0, (40, 95, 45)), (0.5, (85, 120, 60)), (0.8, (150, 130, 85)), (1, (110, 95, 70))])
    col = np.where(land[..., None], ground, ocean)
    ice = lat > 0.93
    col = np.where(ice[..., None], np.array([0.92, 0.95, 1.0]), col)
    clouds = np.clip((value_noise((th, tw), 5, seed + 2, octaves=7) - 0.58) * 3, 0, 1)[..., None]
    return col * (1 - clouds * 0.8) + clouds * 0.8


def tex_sun(seed):
    n = value_noise((256, 512), 10, seed, octaves=4)
    return lerp_palette(n, [(0, (255, 140, 20)), (0.5, (255, 190, 60)), (1, (255, 240, 170))])


# ---------- render de esferas ----------

def draw_sphere(frame, cx, cy, r, tex, rot=0.0, tilt=0.25, light=(-0.6, -0.4, 0.7),
                atmo=None, emissive=False, glow=None):
    """Dibuja una esfera texturizada sobre frame (HxWx3 float 0..1)."""
    pad = r * (2.3 if glow is not None else 1.35) + 4
    x0, x1 = int(max(0, cx - pad)), int(min(W, cx + pad))
    y0, y1 = int(max(0, cy - pad)), int(min(H, cy + pad))
    if x0 >= x1 or y0 >= y1:
        return
    yy, xx = np.mgrid[y0:y1, x0:x1].astype(np.float32)
    nx, ny = (xx - cx) / r, (yy - cy) / r
    d2 = nx ** 2 + ny ** 2
    d = np.sqrt(d2)
    region = frame[y0:y1, x0:x1]
    if glow is not None:  # halo exterior
        g = np.exp(-np.maximum(d - 1, 0) * glow[1]) * (d > 0.98)
        region += g[..., None] * np.array(glow[0])
    inside = d < 1
    nz = np.sqrt(np.clip(1 - d2, 0, 1))
    # inclinacion del eje
    ct, st = math.cos(tilt), math.sin(tilt)
    ny2 = ny * ct - nz * st
    nz2 = ny * st + nz * ct
    lat = np.arcsin(np.clip(-ny2, -1, 1))
    lon = np.arctan2(nx, nz2) + rot
    th, tw, _ = tex.shape
    ty = ((0.5 - lat / math.pi) * (th - 1)).astype(int).clip(0, th - 1)
    tx = ((lon / (2 * math.pi)) % 1 * (tw - 1)).astype(int)
    col = tex[ty, tx]
    if emissive:
        shade = (0.75 + 0.35 * nz)[..., None]
    else:
        L = np.array(light) / np.linalg.norm(light)
        lam = np.clip(nx * L[0] + ny * L[1] + nz * L[2], 0, 1)
        shade = (0.04 + 1.05 * lam ** 0.85)[..., None]
    col = col * shade
    if atmo is not None:
        rim = (1 - nz) ** 2.5
        L = np.array(light) / np.linalg.norm(light)
        lit = np.clip(nx * L[0] + ny * L[1] + nz * L[2] + 0.35, 0, 1)
        col = col + (rim * lit)[..., None] * np.array(atmo)
    alpha = np.clip((1 - d) * r, 0, 1)[..., None]
    region[:] = region * (1 - alpha) + col * alpha
    if atmo is not None:  # fina capa exterior de atmosfera
        L = np.array(light) / np.linalg.norm(light)
        lit = np.clip((nx * L[0] + ny * L[1]) / (d + 1e-6) + 0.3, 0, 1)
        outer = np.exp(-np.maximum(d - 1, 0) * 40) * (d >= 1) * lit
        region += outer[..., None] * np.array(atmo) * 0.8


class Starfield:
    def __init__(self, seed, n=900):
        rng = np.random.default_rng(seed)
        self.x = rng.random(n) * W * 1.6 - W * 0.3
        self.y = rng.random(n) * H * 1.6 - H * 0.3
        self.z = rng.choice([0.2, 0.45, 1.0], n, p=[0.6, 0.3, 0.1])
        self.b = rng.uniform(0.35, 1.0, n)
        self.ph = rng.random(n) * 6.28
        neb = value_noise((H // 4, W // 4), 2, seed + 3, octaves=4)
        neb = np.asarray(Image.fromarray((neb * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC)) / 255
        hue = value_noise((H // 4, W // 4), 1.5, seed + 4, octaves=2)
        hue = np.asarray(Image.fromarray((hue * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC)) / 255
        c1, c2 = np.array([0.10, 0.05, 0.22]), np.array([0.02, 0.10, 0.20])
        self.bg = (np.clip(neb - 0.45, 0, 1) * 1.6)[..., None] * (c1 * hue[..., None] + c2 * (1 - hue[..., None]))

    def draw(self, frame, t, camx, camy, streak=0.0):
        frame += self.bg
        xs = (self.x - camx * self.z) % (W * 1.6) - W * 0.3
        ys = (self.y - camy * self.z) % (H * 1.6) - H * 0.3
        tw = self.b * (0.75 + 0.25 * np.sin(t * 2.5 + self.ph))
        steps = max(1, int(streak * 6))
        for k in range(steps):
            f = k / steps
            xi = (xs + camx * self.z * 0 + streak * self.z * f * 40).astype(int)
            yi = (ys + streak * self.z * f * 20).astype(int)
            ok = (xi >= 0) & (xi < W) & (yi >= 0) & (yi < H)
            val = (tw * (1 - f * 0.7))[ok]
            np.maximum.at(frame[..., 0], (yi[ok], xi[ok]), val)
            np.maximum.at(frame[..., 1], (yi[ok], xi[ok]), val)
            np.maximum.at(frame[..., 2], (yi[ok], xi[ok]), val * 1.05)
            big = ok & (self.z == 1.0)
            for dx, dy in ((1, 0), (0, 1)):
                xb, yb = np.clip(xi[big] + dx, 0, W - 1), np.clip(yi[big] + dy, 0, H - 1)
                np.maximum.at(frame[..., 0], (yb, xb), tw[big] * 0.6)
                np.maximum.at(frame[..., 1], (yb, xb), tw[big] * 0.6)
                np.maximum.at(frame[..., 2], (yb, xb), tw[big] * 0.65)


def streaks(frame, t, seed, rate, origin, angle, speed=900, length=120, color=(1.0, 0.95, 0.85)):
    """Estrellas fugaces / meteoros deterministas en el tiempo."""
    rng = np.random.default_rng(seed)
    n = int(rate * 40)
    t0s = rng.uniform(-1, 40, n)
    offs = rng.uniform(-1, 1, (n, 2)) * np.array([W * 0.5, H * 0.25])
    angs = angle + rng.uniform(-0.25, 0.25, n)
    lifes = rng.uniform(0.35, 0.8, n)
    for i in range(n):
        age = t - t0s[i]
        if not (0 <= age < lifes[i]):
            continue
        fade = math.sin(math.pi * age / lifes[i])
        hx = origin[0] + offs[i, 0] + math.cos(angs[i]) * speed * age
        hy = origin[1] + offs[i, 1] + math.sin(angs[i]) * speed * age
        nk = max(8, int(length / 1.5))
        for k in range(nk):
            f = k / nk
            x = int(hx - math.cos(angs[i]) * length * f)
            y = int(hy - math.sin(angs[i]) * length * f)
            if 0 <= x < W - 1 and 0 <= y < H - 1:
                v = fade * (1 - f) ** 1.5
                frame[y:y + 2, x:x + 2] = np.maximum(frame[y:y + 2, x:x + 2], np.array(color) * v)


def ease(p):
    return 0.5 - 0.5 * math.cos(math.pi * min(max(p, 0), 1))


# ---------- escenas ----------

def render(kind, dur, out, seed=1):
    frames = int(round(dur * FPS))
    proc = subprocess.Popen(
        ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
         "-s", f"{OUT_W}x{OUT_H}", "-r", str(FPS), "-i", "-",
         "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", str(out)],
        stdin=subprocess.PIPE)
    stars = Starfield(seed)
    earth, gas, rock, sun = (seamless(x) for x in (tex_earth(seed), tex_gas(seed), tex_rock(seed), tex_sun(seed)))
    moon = seamless(tex_rock(seed + 5, (0.95, 0.93, 0.9)))
    for f in range(frames):
        t = f / FPS
        p = t / max(dur, 0.01)
        e = ease(p)
        fr = np.zeros((H, W, 3), dtype=np.float32)
        if kind == "earth_meteors":
            stars.draw(fr, t, camx=60 * e, camy=10 * e)
            r = 560 + 140 * e
            draw_sphere(fr, W * 0.5, H * 1.08 + 120 * (1 - e), r, earth, rot=t * 0.05, tilt=-0.8,
                        light=(0.7, -0.6, 0.4), atmo=(0.25, 0.5, 1.0))
            streaks(fr, t, seed, rate=5, origin=(W * 0.3, H * 0.2), angle=math.radians(62), speed=650, length=150)
        elif kind == "earth_night":
            # Tierra a contraluz: media luna iluminada, atmosfera brillante y meteoros entrando.
            stars.draw(fr, t, camx=-50 * e, camy=-20 * e)
            draw_sphere(fr, W * 0.55 - 30 * e, H * 0.62, 330 + 60 * e, earth, rot=t * 0.04, tilt=-0.3,
                        light=(0.9, -0.5, -0.15), atmo=(0.3, 0.55, 1.0))
            streaks(fr, t, seed + 2, rate=6, origin=(W * 0.15, H * 0.05), angle=math.radians(55),
                    speed=600, length=170)
        elif kind == "meteors_3d":
            # Lluvia de meteoros vista desde el espacio sobre el borde de la Tierra.
            stars.draw(fr, t, camx=90 * e, camy=25 * e, streak=0.3)
            draw_sphere(fr, W * 0.5 + 40 * e, H * 1.35 - 60 * e, 720, earth, rot=t * 0.03, tilt=-0.9,
                        light=(-0.4, -0.9, 0.3), atmo=(0.3, 0.6, 1.0))
            streaks(fr, t, seed + 4, rate=10, origin=(W * 0.75, H * 0.05), angle=math.radians(115),
                    speed=750, length=190)
        elif kind == "gas_giant":
            stars.draw(fr, t, camx=-80 * e, camy=20 * e)
            draw_sphere(fr, W * 0.30 + 40 * e, H * 0.42, 150 - 20 * e, moon, rot=t * 0.1, tilt=0.1,
                        light=(0.8, -0.3, 0.5))
            draw_sphere(fr, W * 0.82 - 90 * e, H * 0.62, 340 + 40 * e, gas, rot=t * 0.06, tilt=0.2,
                        light=(-0.8, -0.3, 0.5), atmo=(0.35, 0.25, 0.15))
        elif kind == "asteroid":
            stars.draw(fr, t, camx=40 * e, camy=-30 * e)
            draw_sphere(fr, W * 0.85, H * 0.18, 60, sun, emissive=True, glow=((1.0, 0.65, 0.25), 5))
            ax, ay = W * 0.42 - 40 * e, H * 0.55 + 30 * e
            # estela de polvo
            rng = np.random.default_rng(seed)
            for k in range(350):
                dist = rng.uniform(0, 420)
                px = int(ax - dist * 0.8 + rng.normal(0, 4 + dist * 0.08))
                py = int(ay + dist * 0.55 + rng.normal(0, 4 + dist * 0.08) + math.sin(t + k) * 2)
                if 0 <= px < W and 0 <= py < H:
                    fr[py, px] = np.maximum(fr[py, px], 0.7 * (1 - dist / 420))
            draw_sphere(fr, ax, ay, 120 + 25 * e, rock, rot=t * 0.6, tilt=0.6, light=(0.7, -0.7, 0.3))
        elif kind == "sun":
            stars.draw(fr, t, camx=30 * e, camy=0)
            draw_sphere(fr, W * 0.5, H * 0.5, 230 + 50 * e, sun, rot=t * 0.05, emissive=True,
                        glow=((1.0, 0.55, 0.15), 5))
        elif kind == "moon":
            stars.draw(fr, t, camx=-50 * e, camy=15 * e)
            draw_sphere(fr, W * 0.5, H * 0.48, 230 + 60 * e, moon, rot=t * 0.05, tilt=0.15,
                        light=(-0.7, -0.2, 0.6))
        else:
            raise ValueError(kind)
        # Zoom suave de camara
        img = Image.fromarray((np.clip(fr, 0, 1) ** (1 / 1.05) * 255).astype(np.uint8))
        z = 1.0 + 0.05 * e
        cw, ch = W / z, H / z
        img = img.crop(((W - cw) / 2, (H - ch) / 2, (W + cw) / 2, (H + ch) / 2))
        proc.stdin.write(img.resize((OUT_W, OUT_H), Image.BICUBIC).tobytes())
    proc.stdin.close()
    proc.wait()
