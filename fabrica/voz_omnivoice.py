#!/usr/bin/env python3
"""Narracion con voz clonada (OmniVoice, el motor de VoiceStudio) + tiempos por palabra.

Uso (con el entorno que tiene omnivoice y transformers):
  python voz_omnivoice.py guion.json ref.wav "texto de la referencia" salida_dir

Genera cada escena por separado, las une con una pausa corta y alinea las
palabras con Whisper. Escribe salida_dir/voz.wav y salida_dir/palabras.json
([{text, start, end}] con la ortografia del guion) y escenas.json (inicio de cada escena).
"""
import difflib
import json
import os
import re
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
import torch
from omnivoice import OmniVoice
from transformers import pipeline

SR = 24000
GAP = 0.28
WORD = r"[\wáéíóúüñÁÉÍÓÚÜÑ]+"


def main():
    spec = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    ref_wav, ref_text, out = sys.argv[2], sys.argv[3], Path(sys.argv[4])
    out.mkdir(parents=True, exist_ok=True)
    model = OmniVoice.from_pretrained("k2-fsa/OmniVoice", device_map="cpu", dtype=torch.float32)
    pieces, starts, t = [], [], 0.0
    for s in spec["scenes"]:
        audio = model.generate(text=s["text"], ref_audio=ref_wav, ref_text=ref_text,
                               language=os.environ.get("VOZ_LANG", "es"))[0]
        audio = audio.cpu().numpy() if hasattr(audio, "cpu") else np.asarray(audio)
        audio = audio.squeeze().astype(np.float32)
        starts.append(t)
        pieces += [audio, np.zeros(int(GAP * SR), dtype=np.float32)]
        t += len(audio) / SR + GAP
        print("escena lista", round(t, 1), flush=True)
    voice = np.concatenate(pieces)
    sf.write(out / "voz.wav", voice, SR)
    del model
    import gc
    gc.collect()

    align(spec, out, starts)


def align_scene(asr, audio, script, offset):
    """Tiempos por palabra de una escena (Whisper sobre audio corto para no agotar memoria)."""
    res = asr({"raw": audio, "sampling_rate": SR}, return_timestamps="word",
              generate_kwargs={"language": "spanish"})
    heard = []
    for c in res["chunks"]:
        for w in re.findall(WORD, c["text"]):
            st = c["timestamp"][0]
            en = c["timestamp"][1] if c["timestamp"][1] is not None else st + 0.3
            heard.append({"text": w, "start": st + offset, "end": en + offset})
    sm = difflib.SequenceMatcher(a=[w["text"].lower() for w in heard], b=[w.lower() for w in script], autojunk=False)
    words = [None] * len(script)
    for op, a0, a1, b0, b1 in sm.get_opcodes():
        if op in ("equal", "replace") and a1 - a0 == b1 - b0:
            for k in range(a1 - a0):
                words[b0 + k] = {"text": script[b0 + k], "start": heard[a0 + k]["start"], "end": heard[a0 + k]["end"]}
    # Rellena las palabras sin tiempo repartiendolas entre sus vecinas.
    seg_end = offset + len(audio) / SR
    for i in range(len(words)):
        if words[i] is None:
            prev = next((k for k in range(i - 1, -1, -1) if words[k]), None)
            nxt = next((k for k in range(i + 1, len(words)) if words[k]), None)
            a = words[prev]["end"] if prev is not None else offset
            b = words[nxt]["start"] if nxt is not None else seg_end
            n = (nxt if nxt is not None else len(words)) - (prev if prev is not None else -1) - 1
            pos = i - (prev if prev is not None else -1) - 1
            st = a + (b - a) * pos / max(n, 1)
            words[i] = {"text": script[i], "start": st, "end": st + (b - a) / max(n, 1)}
    return words


def align(spec, out, starts):
    voice, _ = sf.read(out / "voz.wav", dtype="float32")
    asr = pipeline("automatic-speech-recognition", model="openai/whisper-large-v3-turbo",
                   device="cpu", torch_dtype=torch.float32)
    words = []
    bounds = starts + [len(voice) / SR]
    for i, s in enumerate(spec["scenes"]):
        a, b = int(bounds[i] * SR), int(bounds[i + 1] * SR)
        words += align_scene(asr, voice[a:b], re.findall(WORD, s["text"]), bounds[i])
    (out / "palabras.json").write_text(json.dumps(words, ensure_ascii=False), encoding="utf-8")
    (out / "escenas.json").write_text(json.dumps(starts), encoding="utf-8")
    print("ok", len(voice) / SR)


if __name__ == "__main__":
    if sys.argv[1] == "--align":  # --align guion.json dir "0,4.7,..."
        spec = json.loads(Path(sys.argv[2]).read_text(encoding="utf-8"))
        align(spec, Path(sys.argv[3]), [float(x) for x in sys.argv[4].split(",")])
    else:
        main()
