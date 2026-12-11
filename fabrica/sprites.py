#!/usr/bin/env python3
"""Genera sprites 3D girando con transparencia (webm VP9 con alfa) para Remotion.

Uso: python3 fabrica/sprites.py remotion/public/sprites

Crea tierra.webm, sol.webm, asteroide.webm y luna.webm: una vuelta completa
en DUR segundos, en bucle sin cortes. Se usan como piezas sueltas que la
animación mueve y escala a su gusto (no como fondo a pantalla completa).
"""
import math
import subprocess
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import render3d as r3  # noqa: E402

FPS = 30
DUR = 10.0


def tex_asteroide(seed):
    """Roca oscura con crateres (Faetón es un asteroide gris-azulado)."""
    base = r3.tex_rock(seed, (0.78, 0.8, 0.86))
    h, w, _ = base.shape
    rng = np.random.default_rng(seed)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    for _ in range(45):
        cy, cx, rad = rng.uniform(20, h - 20), rng.uniform(0, w), rng.uniform(4, 18)
        dx = np.minimum(abs(xx - cx), w - abs(xx - cx))
        d = np.sqrt(dx ** 2 + (yy - cy) ** 2) / rad
        base *= (1 - 0.35 * np.exp(-((d - 0.8) ** 2) * 8) * (d < 1.2))[..., None]
        base += (0.12 * np.exp(-((d - 1.05) ** 2) * 30) * (d < 1.4))[..., None]
    return np.clip(base, 0, 1)


def sprite(name, size, draw, out_dir):
    frames = int(DUR * FPS)
    out = out_dir / f"{name}.webm"
    proc = subprocess.Popen(
        ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgba",
         "-s", f"{size}x{size}", "-r", str(FPS), "-i", "-",
         "-c:v", "libvpx-vp9", "-pix_fmt", "yuva420p", "-b:v", "0", "-crf", "30",
         "-row-mt", "1", "-auto-alt-ref", "0", str(out)],
        stdin=subprocess.PIPE)
    r3.W = r3.H = size
    for f in range(frames):
        rot = 2 * math.pi * f / frames
        neg = np.zeros((size, size, 3), np.float32)
        pos = np.ones((size, size, 3), np.float32)
        draw(neg, rot)
        draw(pos, rot)
        # alfa del cuerpo solido (sale de componer sobre negro y sobre blanco)
        a_solid = np.clip(1 - (pos - neg).mean(axis=2), 0, 1)
        # el halo es aditivo: lo tratamos como luz con alfa = su brillo
        a = np.maximum(a_solid, np.clip(neg.max(axis=2), 0, 1))
        col = np.where(a[..., None] > 1e-4, neg / np.maximum(a[..., None], 1e-4), 0)
        rgba = np.dstack([np.clip(col, 0, 1), a])
        proc.stdin.write((rgba * 255).astype(np.uint8).tobytes())
    proc.stdin.close()
    proc.wait()
    print("sprite", out)


def main():
    out_dir = Path(sys.argv[1])
    out_dir.mkdir(parents=True, exist_ok=True)
    seed = 3
    earth = r3.seamless(r3.tex_earth(seed))
    sun = r3.seamless(r3.tex_sun(seed))
    roca = r3.seamless(tex_asteroide(seed))
    luna = r3.seamless(r3.tex_rock(seed + 5, (0.95, 0.93, 0.9)))

    def tierra(fr, rot):
        r3.draw_sphere(fr, 256, 256, 200, earth, rot=rot, tilt=0.35, light=(-0.7, -0.5, 0.55),
                       atmo=(0.25, 0.5, 1.0))

    def sol(fr, rot):
        r3.draw_sphere(fr, 256, 256, 120, sun, rot=rot, emissive=True, glow=((1.0, 0.55, 0.12), 3.2))

    def asteroide(fr, rot):
        r3.draw_sphere(fr, 192, 192, 160, roca, rot=rot, tilt=0.6, light=(-0.75, -0.45, 0.5))

    def lunaf(fr, rot):
        r3.draw_sphere(fr, 192, 192, 160, luna, rot=rot, tilt=0.2, light=(-0.6, -0.4, 0.7))

    sprite("tierra", 512, tierra, out_dir)
    sprite("sol", 512, sol, out_dir)
    sprite("asteroide", 384, asteroide, out_dir)
    sprite("luna", 384, lunaf, out_dir)


if __name__ == "__main__":
    main()
