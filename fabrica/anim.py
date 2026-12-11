"""Animaciones ilustradas procedurales para los reels (sin coste, sin IA externa).

Cada animacion se dibuja a media resolucion (540x960) con Pillow, se escala a
1080x1920 y se envia a ffmpeg como frames en bruto.

Tipos:
  road     camino que se adentra en el espacio con una figura pequena (estilo reel de referencia)
  warp     viaje a gran velocidad entre estrellas
  meteors  cielo nocturno ilustrado con montanas, una figura y estrellas fugaces
  overlay  estrellas fugaces dibujadas encima de una foto (param bg)
"""
import math
import random
import subprocess

from PIL import Image, ImageChops, ImageDraw, ImageFilter

W, H = 540, 960
OUT_W, OUT_H, FPS = 1080, 1920, 30
YELLOW = (255, 213, 0)


def _sky(seed, top=(4, 6, 20), bottom=(40, 22, 70), band=True):
    rnd = random.Random(seed)
    img = Image.new("RGB", (W, H))
    px = img.load()
    for y in range(H):
        t = y / H
        c = tuple(int(top[i] * (1 - t) + bottom[i] * t) for i in range(3))
        for x in range(W):
            px[x, y] = c
    if band:  # banda difusa tipo Via Lactea
        layer = Image.new("RGB", (W, H))
        d = ImageDraw.Draw(layer)
        for _ in range(900):
            u = rnd.random()
            x = int(u * W)
            y = int(H * 0.75 - u * H * 0.6 + rnd.gauss(0, 55))
            r = rnd.randint(6, 22)
            col = rnd.choice([(70, 60, 110), (90, 70, 120), (60, 80, 120), (110, 90, 90)])
            d.ellipse([x - r, y - r, x + r, y + r], fill=col)
        layer = layer.filter(ImageFilter.GaussianBlur(26))
        img = Image.blend(img, Image.composite(layer, img, layer.convert("L")), 0.55)
    return img


def _stars(seed, n=420):
    rnd = random.Random(seed)
    return [(rnd.random() * W, rnd.random() * H, rnd.choice([0.6, 0.8, 1.0, 1.0, 1.4, 1.9]),
             rnd.random() * 6.28, rnd.choice([(255, 255, 255)] * 6 + [(255, 230, 170), (190, 210, 255)]))
            for _ in range(n)]


def _draw_stars(d, stars, t, dx=0.0, dy=0.0):
    for x, y, r, ph, col in stars:
        tw = 0.65 + 0.35 * math.sin(t * 3.0 + ph)
        c = tuple(int(v * tw) for v in col)
        xx, yy = (x + dx) % W, (y + dy) % H
        d.ellipse([xx - r, yy - r, xx + r, yy + r], fill=c)


def _person(d, x, y, s, t, color=(250, 170, 40)):
    """Silueta pequena de persona de espaldas, con chaqueta de color."""
    bob = math.sin(t * 6) * 0.6 * s
    d.ellipse([x - 2.2 * s, y - 15 * s + bob, x + 2.2 * s, y - 10.6 * s + bob], fill=(20, 15, 15))
    d.rounded_rectangle([x - 3.4 * s, y - 10.8 * s + bob, x + 3.4 * s, y - 4 * s + bob], radius=s, fill=color)
    leg = math.sin(t * 6) * 1.5 * s
    d.line([x - 1.4 * s, y - 4.2 * s + bob, x - 1.4 * s + leg, y], fill=(25, 25, 40), width=max(1, int(1.6 * s)))
    d.line([x + 1.4 * s, y - 4.2 * s + bob, x + 1.4 * s - leg, y], fill=(25, 25, 40), width=max(1, int(1.6 * s)))


class Meteors:
    def __init__(self, seed, rate=2.5, radiant=(0.75, 0.05)):
        self.rnd = random.Random(seed)
        self.rate = rate
        self.radiant = (radiant[0] * W, radiant[1] * H)
        self.items = []

    def step(self, t, dt):
        if self.rnd.random() < self.rate * dt:
            ang = math.atan2(1, -0.9) + self.rnd.uniform(-0.45, 0.45)
            sx = self.radiant[0] + self.rnd.uniform(-60, 60)
            sy = self.radiant[1] + self.rnd.uniform(-20, 120)
            self.items.append({"t0": t, "x": sx, "y": sy, "a": ang, "v": self.rnd.uniform(420, 720),
                               "life": self.rnd.uniform(0.45, 0.9), "len": self.rnd.uniform(60, 140)})
        self.items = [m for m in self.items if t - m["t0"] < m["life"]]

    def draw(self, img, t):
        glow = Image.new("RGB", (W, H))
        d = ImageDraw.Draw(glow)
        for m in self.items:
            age = t - m["t0"]
            k = age / m["life"]
            fade = math.sin(math.pi * k)
            hx = m["x"] + math.cos(m["a"]) * m["v"] * age
            hy = m["y"] + math.sin(m["a"]) * m["v"] * age
            tx = hx - math.cos(m["a"]) * m["len"]
            ty = hy - math.sin(m["a"]) * m["len"]
            for i in range(10):
                a = i / 10
                c = tuple(int(255 * fade * (a ** 1.5) * f) for f in (1.0, 0.95, 0.8))
                d.line([tx + (hx - tx) * a, ty + (hy - ty) * a, tx + (hx - tx) * (a + 0.1),
                        ty + (hy - ty) * (a + 0.1)], fill=c, width=2)
            d.ellipse([hx - 2.5, hy - 2.5, hx + 2.5, hy + 2.5], fill=(int(255 * fade),) * 3)
        soft = glow.filter(ImageFilter.GaussianBlur(4))
        return ImageChops.screen(ImageChops.screen(img, soft), glow)


def _mountains(seed):
    rnd = random.Random(seed)
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for depth, (base, amp, col) in enumerate([(0.80, 90, (22, 18, 45, 255)), (0.87, 60, (8, 6, 18, 255))]):
        pts, x = [(0, H)], 0
        ph = rnd.random() * 10
        while x <= W:
            y = H * base - amp * (0.5 + 0.5 * math.sin(x / 70 + ph)) - rnd.uniform(0, amp * 0.25)
            pts.append((x, y))
            x += 12
        pts.append((W, H))
        d.polygon(pts, fill=col)
    return layer


def render(kind, dur, out, seed=1, bg=None):
    frames = int(round(dur * FPS))
    proc = subprocess.Popen(
        ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
         "-s", f"{OUT_W}x{OUT_H}", "-r", str(FPS), "-i", "-",
         "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", str(out)],
        stdin=subprocess.PIPE)
    rnd = random.Random(seed)
    stars = _stars(seed)
    sky = _sky(seed) if kind != "overlay" else None
    mountains = _mountains(seed) if kind == "meteors" else None
    meteors = Meteors(seed, rate=3.5 if kind == "meteors" else 2.2)
    if kind == "overlay":
        photo = Image.open(bg).convert("RGB")
        scale = max(W * 1.15 / photo.width, H * 1.15 / photo.height)
        photo = photo.resize((int(photo.width * scale), int(photo.height * scale)), Image.LANCZOS)
    warp = [(rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(0.05, 1.0)) for _ in range(500)]

    for f in range(frames):
        t = f / FPS
        p = t / max(dur, 0.01)
        if kind == "overlay":
            ox = int((photo.width - W) * (0.2 + 0.6 * p))
            oy = int((photo.height - H) / 2)
            img = photo.crop((ox, oy, ox + W, oy + H))
            meteors.step(t, 1 / FPS)
            img = meteors.draw(img, t)
        elif kind == "warp":
            img = Image.new("RGB", (W, H), (3, 3, 12))
            d = ImageDraw.Draw(img)
            cx, cy = W / 2, H * 0.45
            speed = 0.35 + 0.9 * p
            for i, (x, y, z0) in enumerate(warp):
                z = (z0 - t * speed) % 1.0 + 0.02
                z2 = z + 0.04 * speed
                sx, sy = cx + x / z * 60, cy + y / z * 60
                ex, ey = cx + x / z2 * 60, cy + y / z2 * 60
                b = int(255 * min(1, (1 - z) * 1.3))
                col = (b, b, min(255, b + 30)) if i % 15 else (int(b * 0.8), int(b * 0.68), 0)
                d.line([ex, ey, sx, sy], fill=col, width=1 if z > 0.3 else 2)
            glow = Image.new("RGB", (W, H))
            ImageDraw.Draw(glow).ellipse([cx - 70, cy - 70, cx + 70, cy + 70], fill=(60, 50, 90))
            img = ImageChops.screen(img, glow.filter(ImageFilter.GaussianBlur(40)))
        elif kind == "road":
            img = sky.copy()
            d = ImageDraw.Draw(img)
            _draw_stars(d, stars, t, dx=-t * 6, dy=t * 14)
            # Camino que sube curvandose hacia las estrellas.
            segs = 70
            def center(s):
                return (W * 0.62 - 190 * math.sin(s * 2.4) * s, H * 1.05 - s * H * 0.62)
            for i in range(segs, 0, -1):
                s0, s1 = (i - 1) / segs, i / segs
                (x0, y0), (x1, y1) = center(s0), center(s1)
                w0, w1 = 170 * (1 - s0) ** 1.6 + 2, 170 * (1 - s1) ** 1.6 + 2
                d.polygon([(x0 - w0, y0), (x0 + w0, y0), (x1 + w1, y1), (x1 - w1, y1)], fill=(52, 54, 64))
                d.line([(x0 - w0, y0), (x1 - w1, y1)], fill=(235, 235, 235), width=2)
                d.line([(x0 + w0, y0), (x1 + w1, y1)], fill=(235, 235, 235), width=2)
                if int((s0 * 40 + t * 3.0)) % 2 == 0:
                    d.line([(x0 - w0 * 0.08, y0), (x1 - w1 * 0.08, y1)], fill=YELLOW, width=max(1, int(w0 / 30)))
                    d.line([(x0 + w0 * 0.08, y0), (x1 + w1 * 0.08, y1)], fill=YELLOW, width=max(1, int(w0 / 30)))
            px, py = center(0.55)
            _person(d, px, py, 2.6, t)
            meteors.step(t, 1 / FPS)
            img = meteors.draw(img, t)
        else:  # meteors
            img = sky.copy()
            d = ImageDraw.Draw(img)
            _draw_stars(d, stars, t, dx=-t * 4)
            meteors.step(t, 1 / FPS)
            img = meteors.draw(img, t)
            img.paste(mountains, (0, 0), mountains)
            d = ImageDraw.Draw(img)
            mx = int(W * 0.36)
            a = mountains.getchannel("A")
            my = next((y for y in range(H) if a.getpixel((mx, y)) > 0), int(H * 0.8))
            _person(d, mx, my + 2, 2.6, 0)
        # Zoom lento hacia dentro para dar sensacion de camara.
        z = 1.0 + 0.06 * p
        cw, ch = W / z, H / z
        img = img.crop(((W - cw) / 2, (H - ch) / 2, (W + cw) / 2, (H + ch) / 2))
        proc.stdin.write(img.resize((OUT_W, OUT_H), Image.BICUBIC).tobytes())
    proc.stdin.close()
    proc.wait()
