import soundfile as sf, numpy as np, json, sys
from transformers import pipeline
d=sys.argv[1]
a, sr = sf.read(f"{d}/voz.wav"); st=json.load(open(f"{d}/escenas.json"))
asr = pipeline("automatic-speech-recognition", model="openai/whisper-large-v3-turbo", device="cpu")
for s in st:
    seg=a[int(s*sr):int((s+2.5)*sr)].astype(np.float32)
    print(round(s,1),"INICIO:",asr({"raw":seg,"sampling_rate":sr},generate_kwargs={"language":"spanish"})["text"])
