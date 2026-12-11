#!/usr/bin/env python3
"""Fabrica de reels de Orbita Curiosa.

Uso: python3 fabrica/make_video.py guiones/01-geminidas.json [carpeta_salida]

Lee un guion JSON (escenas con texto + imagen de la NASA), genera la voz en
espanol, descarga las imagenes, monta un video vertical 1080x1920 con
movimiento lento y subtitulos karaoke (palabra actual en amarillo) y escribe
el MP4 y un TXT con la descripcion lista para pegar.
"""
import asyncio
import json
import os
import re
import subprocess
import sys
import urllib.parse
import urllib.request
from pathlib import Path

import edge_tts

W, H, FPS = 1080, 1920, 30
FONT = "Inter ExtraBold"
YELLOW = "&H0000D5FF&"  # BGR de #FFD500
ROOT = Path(__file__).resolve().parent
CACHE = ROOT / ".cache"


def sh(cmd):
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)


def fetch(url, dest):
    if dest.exists() and dest.stat().st_size > 0:
        return dest
    req = urllib.request.Request(url, headers={"User-Agent": "orbita-fabrica/1.0"})
    with urllib.request.urlopen(req, timeout=60) as r, open(dest, "wb") as f:
        f.write(r.read())
    return dest


def nasa_image(nasa_id):
    CACHE.mkdir(exist_ok=True)
    dest = CACHE / f"{nasa_id}.jpg"
    if dest.exists():
        return dest
    url = "https://images-api.nasa.gov/asset/" + urllib.parse.quote(nasa_id)
    with urllib.request.urlopen(url, timeout=60) as r:
        items = [i["href"] for i in json.load(r)["collection"]["items"]]
    jpgs = [u for u in items if u.lower().endswith((".jpg", ".jpeg", ".png"))]
    pick = next((u for u in jpgs if "~large" in u), None) or next(
        (u for u in jpgs if "~orig" in u), jpgs[0])
    return fetch(pick.replace("http://", "https://").replace(" ", "%20"), dest)


async def tts(text, voice, rate, out_mp3):
    com = edge_tts.Communicate(text, voice, rate=rate, boundary="WordBoundary",
                               proxy=os.environ.get("HTTPS_PROXY"))
    words = []
    with open(out_mp3, "wb") as f:
        async for ch in com.stream():
            if ch["type"] == "audio":
                f.write(ch["data"])
            elif ch["type"] == "WordBoundary":
                s = ch["offset"] / 1e7
                words.append({"text": ch["text"], "start": s, "end": s + ch["duration"] / 1e7})
    return words


def duration(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                          "-of", "csv=p=0", str(path)], capture_output=True, text=True)
    return float(out.stdout.strip())


def count_words(text):
    return len(re.findall(r"[\wáéíóúüñÁÉÍÓÚÜÑ]+", text))


def ass_time(t):
    t = max(t, 0)
    h, rem = divmod(t, 3600)
    m, s = divmod(rem, 60)
    return f"{int(h)}:{int(m):02d}:{s:05.2f}"


def build_ass(words, path, total):
    # Grupos de hasta 3 palabras; se corta tambien en pausas largas.
    chunks, cur = [], []
    for i, w in enumerate(words):
        cur.append(w)
        nxt = words[i + 1] if i + 1 < len(words) else None
        if len(cur) == 3 or nxt is None or nxt["start"] - w["end"] > 0.25:
            chunks.append(cur)
            cur = []
    lines = [
        "[Script Info]", "ScriptType: v4.00+", f"PlayResX: {W}", f"PlayResY: {H}", "",
        "[V4+ Styles]",
        "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, "
        "Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, "
        "Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
        f"Style: K,{FONT},84,&H00FFFFFF,&H00FFFFFF,&H00000000,&H64000000,-1,0,0,0,100,100,0,0,1,6,3,2,80,80,560,1",
        "", "[Events]",
        "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    ]
    for ci, ch in enumerate(chunks):
        chunk_end = chunks[ci + 1][0]["start"] if ci + 1 < len(chunks) else total
        for wi, w in enumerate(ch):
            start = w["start"]
            end = ch[wi + 1]["start"] if wi + 1 < len(ch) else chunk_end
            parts = []
            for k, x in enumerate(ch):
                parts.append(f"{{\\c{YELLOW}}}{x['text']}{{\\c&H00FFFFFF&}}" if k == wi else x["text"])
            lines.append(f"Dialogue: 0,{ass_time(start)},{ass_time(end)},K,,0,0,0,,{' '.join(parts)}")
    Path(path).write_text("\n".join(lines) + "\n", encoding="utf-8")


def scene_clip(img, dur, idx, out):
    # Escala la imagen para cubrir 9:16 con margen y la desplaza lentamente.
    frames = int(round(dur * FPS))
    sh_h = int(H * 1.12)
    direction = 1 if idx % 2 == 0 else -1
    x_expr = (f"(iw-{W})/2+{direction}*(iw-{W})/2*0.6*(t/{dur:.3f}-0.5)")
    vf = (f"scale=-2:{sh_h},scale='max(iw,{W}*1.12)':-2,"
          f"crop={W}:{H}:'{x_expr}':'(ih-{H})/2+{-direction}*(ih-{H})/2*0.8*(t/{dur:.3f}-0.5)',"
          f"eq=brightness=-0.04:saturation=1.15,vignette=PI/5,fps={FPS},format=yuv420p")
    sh(["ffmpeg", "-y", "-loop", "1", "-i", str(img), "-t", f"{dur:.3f}", "-vf", vf,
        "-frames:v", str(frames), "-c:v", "libx264", "-preset", "medium", "-crf", "18", str(out)])


def main():
    spec_path = Path(sys.argv[1])
    out_dir = Path(sys.argv[2]) if len(sys.argv) > 2 else ROOT.parent / "salida"
    spec = json.loads(spec_path.read_text(encoding="utf-8"))
    vid = spec["id"]
    work = out_dir / f"{vid}_work"
    work.mkdir(parents=True, exist_ok=True)

    text = " ".join(s["text"] for s in spec["scenes"])
    voice_mp3 = work / "voz.mp3"
    words = asyncio.run(tts(text, spec.get("voice", "es-ES-AlvaroNeural"),
                            spec.get("rate", "-5%"), voice_mp3))
    total = duration(voice_mp3) + 0.8

    # Tiempos de cada escena segun las palabras de su texto.
    bounds, wi = [], 0
    for s in spec["scenes"]:
        bounds.append(words[min(wi, len(words) - 1)]["start"] if bounds else 0.0)
        wi += count_words(s["text"])
    bounds.append(total)

    clips = []
    for i, s in enumerate(spec["scenes"]):
        img = nasa_image(s["nasa_id"]) if "nasa_id" in s else ROOT / s["image"]
        clip = work / f"escena{i:02d}.mp4"
        scene_clip(img, bounds[i + 1] - bounds[i], i, clip)
        clips.append(clip)
    (work / "lista.txt").write_text("".join(f"file '{c.name}'\n" for c in clips))
    sh(["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(work / "lista.txt"),
        "-c", "copy", str(work / "visual.mp4")])

    build_ass(words, work / "subs.ass", total)
    final = out_dir / f"{vid}.mp4"
    sh(["ffmpeg", "-y", "-i", str(work / "visual.mp4"), "-i", str(voice_mp3),
        "-vf", f"ass={work / 'subs.ass'}", "-c:v", "libx264", "-preset", "medium", "-crf", "20",
        "-c:a", "aac", "-b:a", "160k", "-af", "apad", "-t", f"{total:.3f}",
        "-movflags", "+faststart", str(final)])

    desc = spec.get("caption", "") + "\n\n" + " ".join(spec.get("hashtags", []))
    if spec.get("credits"):
        desc += "\n\n" + spec["credits"]
    (out_dir / f"{vid}.txt").write_text(desc.strip() + "\n", encoding="utf-8")
    print(final, f"{total:.1f}s")


if __name__ == "__main__":
    main()
