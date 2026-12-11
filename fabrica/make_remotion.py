#!/usr/bin/env python3
"""Monta un reel con Remotion: fondos 3D + datos animados + astronauta + subtitulos.

Uso: VOZ_DIR=/ruta/voz python3 fabrica/make_remotion.py guiones/01-geminidas-v5.json

VOZ_DIR contiene voz.wav, palabras.json y escenas.json (de voz_omnivoice.py).
"""
import json
import os
import unicodedata
import shutil
import re
import subprocess
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import audio  # noqa: E402
import render3d  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
REM = ROOT / "remotion"
CHROME = "/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell"
FPS = 30


def envolvente(voice, total):
    n = int(total * FPS)
    hop = audio.SR // FPS
    env = np.zeros(n)
    for i in range(n):
        seg = voice[i * hop:(i + 1) * hop]
        env[i] = np.sqrt((seg ** 2).mean()) if len(seg) else 0
    ref = np.percentile(env[env > 0], 95) if (env > 0).any() else 1
    env = np.clip(env / (ref + 1e-9), 0, 1)
    env[env < 0.12] = 0
    # suavizado ligero para que la boca no tiemble
    env = np.convolve(env, [0.25, 0.5, 0.25], mode="same")
    return [round(float(x), 3) for x in env]


def norm(w):
    w = unicodedata.normalize("NFD", w)
    w = "".join(ch for ch in w if unicodedata.category(ch) != "Mn")
    return re.sub(r"[^a-z0-9]", "", w.lower())


def marcas_escena(words, a, b):
    out = {}
    for w in words:
        if a - 0.05 <= w["start"] < b:
            out.setdefault(norm(w["text"]), []).append(round(w["start"] - a, 3))
    return out


def resolver_dato(dato, marcas):
    """Convierte palabras clave del dato (en/hasta/golpe) en segundos dentro de la escena."""
    if not dato:
        return dato
    d = dict(dato)
    t = lambda w: marcas.get(norm(w), [0])[0]  # noqa: E731
    for k in ("en", "hasta"):
        if isinstance(d.get(k), str):
            d[k] = max(0.0, t(d[k]) - 0.1)
    if isinstance(d.get("golpe"), str):
        d["golpe"] = max(0.0, t(d["golpe"]) - 0.1 - d.get("en", 0))
    return d


def main():
    spec_path = Path(sys.argv[1])
    spec = json.loads(spec_path.read_text(encoding="utf-8"))
    vid = spec["id"]
    vdir = Path(os.environ["VOZ_DIR"])
    words = json.loads((vdir / "palabras.json").read_text(encoding="utf-8"))
    starts = json.loads((vdir / "escenas.json").read_text(encoding="utf-8"))
    voice = audio.read_audio(vdir / "voz.wav")
    total = len(voice) / audio.SR + 1.2
    bounds = [0.0] + [max(0.0, s - 0.1) for s in starts[1:]] + [total]

    if not (REM / "public" / "sprites" / "luna.webm").exists():
        subprocess.run([sys.executable, str(ROOT / "fabrica" / "sprites.py"), str(REM / "public" / "sprites")], check=True)
    pub = REM / "public" / vid
    if pub.exists():
        shutil.rmtree(pub)
    pub.mkdir(parents=True)

    planos, escenas, j = [], [], 0
    for i, s in enumerate(spec["scenes"]):
        a, b = bounds[i], bounds[i + 1]
        marcas = marcas_escena(words, a, b)
        escenas.append({"start": a, "end": b, "dato": resolver_dato(s.get("dato"), marcas),
                        "personaje": s.get("personaje"), "fondo": s.get("fondo"), "marcas": marcas})
        if s.get("fondo"):
            continue  # fondo animado en Remotion (Fondos.tsx), sin planos pregenerados
        shots = s.get("shots") or [{"r3d": "gas_giant"}]
        d = (b - a) / len(shots)
        for k, v in enumerate(shots):
            name = f"plano{j:02d}.mp4"
            render3d.render(v["r3d"], d + 0.2, pub / name, seed=j + 1)
            planos.append({"src": name, "start": a + k * d, "end": a + (k + 1) * d})
            j += 1

    cues = [(bounds[i], s["sfx"]) for i, s in enumerate(spec["scenes"]) if s.get("sfx")]
    cues.append((bounds[-2], "chime"))
    audio.mix(vdir / "voz.wav", total, cues, pub / "mezcla_cruda.wav")
    # Volumen estándar de redes (-14 LUFS), como en make_video
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(pub / "mezcla_cruda.wav"),
                    "-af", "loudnorm=I=-14:TP=-1.5:LRA=11", "-ar", "44100", str(pub / "mezcla.wav")], check=True)

    props = {"carpeta": vid, "planos": planos, "escenas": escenas, "palabras": words,
             "envolvente": envolvente(voice, total), "handle": spec.get("handle", ""), "duracion": total}
    (pub / "props.json").write_text(json.dumps(props, ensure_ascii=False), encoding="utf-8")
    if os.environ.get("NO_RENDER"):
        print(pub / "props.json")
        return
    out = ROOT / "salida" / f"{vid}.mp4"
    out.parent.mkdir(exist_ok=True)
    subprocess.run(["npx", "remotion", "render", "src/index.ts", "Reel", str(out),
                    f"--props={pub / 'props.json'}", f"--browser-executable={CHROME}",
                    "--concurrency=2"], cwd=REM, check=True)
    desc = spec.get("caption", "") + "\n\n" + " ".join(spec.get("hashtags", []))
    if spec.get("credits"):
        desc += "\n\n" + spec["credits"]
    (ROOT / "salida" / f"{vid}.txt").write_text(desc.strip() + "\n", encoding="utf-8")
    print(out, f"{total:.1f}s")


if __name__ == "__main__":
    main()
