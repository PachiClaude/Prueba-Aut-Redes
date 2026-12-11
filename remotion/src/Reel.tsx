import React from 'react';
import {
  AbsoluteFill,
  Audio,
  Easing,
  OffthreadVideo,
  Sequence,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import {Astronauta, Cara, POSE_BASE, Pose} from './Astronauta';
import {ESCENAS} from './Fondos';

const AMARILLO = '#FFD500';
const FUENTE = 'Inter, "Inter Display", sans-serif';

export type Palabra = {text: string; start: number; end: number};
export type Dato = {
  tipo: 'numero' | 'linea' | 'etiqueta' | 'tachado' | 'siguenos';
  valor?: number;
  prefijo?: string;
  unidad?: string;
  texto?: string;
  sub?: string;
  en?: number; // segundos desde el inicio de la escena en que aparece
  hasta?: number; // segundos en que desaparece
  golpe?: number; // segundos (desde que aparece) en que se tacha
  arriba?: number; // posición vertical de la cifra
  anillo?: boolean; // cronómetro circular alrededor de la cifra
};
export type Escena = {
  start: number;
  end: number;
  dato?: Dato;
  personaje?: {cara: Cara; pos: 'izquierda' | 'derecha' | 'centro'};
  fondo?: string;
  marcas?: Record<string, number[]>;
};
export type Plano = {src: string; start: number; end: number};
export type ReelProps = {
  carpeta: string;
  planos: Plano[];
  escenas: Escena[];
  palabras: Palabra[];
  envolvente: number[];
  handle: string;
  duracion: number;
};

// ---------- Datos en pantalla ----------

const NumeroGrande: React.FC<{dato: Dato; f: number}> = ({dato, f}) => {
  const {fps} = useVideoConfig();
  const ent = spring({frame: f, fps, config: {damping: 13, mass: 0.8}});
  const giro = interpolate(ent, [0, 1], [95, 0]);
  const blur = interpolate(f, [0, 10], [18, 0], {extrapolateRight: 'clamp'});
  const cuenta = Math.round(
    interpolate(f, [0, 22], [0, dato.valor ?? 0], {extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)}),
  );
  const unidad = spring({frame: f - 8, fps, config: {damping: 15}});
  const top = dato.arriba ?? 560;
  const anillo = interpolate(f, [4, 70], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  return (
    <div style={{position: 'absolute', top, width: '100%', textAlign: 'center', perspective: 900}}>
      {dato.anillo ? (
        <svg width={1080} height={600} style={{position: 'absolute', left: 0, top: -170, opacity: ent}}>
          <circle cx={540} cy={300} r={250} fill="rgba(5,8,25,0.55)" stroke="rgba(255,255,255,0.18)" strokeWidth={16} />
          <circle cx={540} cy={300} r={250} fill="none" stroke={AMARILLO} strokeWidth={16} strokeLinecap="round"
            strokeDasharray={`${2 * Math.PI * 250 * anillo} ${2 * Math.PI * 250}`} transform="rotate(-90 540 300)" />
          {Array.from({length: 20}).map((_, i) => {
            const a = (i / 20) * Math.PI * 2 - Math.PI / 2;
            return <line key={i} x1={540 + Math.cos(a) * 222} y1={300 + Math.sin(a) * 222} x2={540 + Math.cos(a) * 234} y2={300 + Math.sin(a) * 234}
              stroke="white" strokeWidth={5} opacity={i / 20 <= anillo ? 1 : 0.3} />;
          })}
        </svg>
      ) : null}
      <div
        style={{
          fontFamily: FUENTE,
          fontWeight: 900,
          fontSize: 260,
          lineHeight: 1,
          color: 'white',
          transform: `rotateX(${giro}deg) scale(${interpolate(ent, [0, 1], [1.6, 1])})`,
          filter: `blur(${blur}px) drop-shadow(0 12px 30px rgba(0,0,0,0.8))`,
          letterSpacing: -6,
        }}
      >
        <span style={{color: AMARILLO}}>{dato.prefijo ?? ''}</span>
        {cuenta}
      </div>
      {dato.unidad ? (
        <div
          style={{
            fontFamily: FUENTE,
            fontWeight: 900,
            fontSize: 84,
            color: 'white',
            marginTop: 6,
            opacity: unidad,
            transform: `translateY(${interpolate(unidad, [0, 1], [40, 0])}px)`,
            textShadow: '0 6px 20px rgba(0,0,0,0.8)',
          }}
        >
          {dato.unidad}
        </div>
      ) : null}
      {dato.sub ? (
        <div style={{fontFamily: FUENTE, fontWeight: 800, fontSize: 52, color: AMARILLO, opacity: unidad, marginTop: 8}}>
          {dato.sub}
        </div>
      ) : null}
    </div>
  );
};

const LineaDiscontinua: React.FC<{f: number}> = ({f}) => {
  // Línea de medida: un tramo encima de la cifra y otro debajo, con remates
  const prog = interpolate(f, [0, 18], [0, 1], {extrapolateRight: 'clamp', easing: Easing.out(Easing.quad)});
  const tramos: [number, number][] = [[150, 520], [950, 1110]];
  return (
    <svg style={{position: 'absolute', left: 0, top: 0}} width={1080} height={1920}>
      {tramos.map(([a, b], i) => {
        const fin = i === 0 ? b - (b - a) * prog : a + (b - a) * prog;
        const ini = i === 0 ? b : a;
        return (
          <g key={i}>
            <line x1={540} y1={ini} x2={540} y2={fin} stroke={AMARILLO} strokeWidth={10} strokeDasharray="34 26" strokeDashoffset={-f * 2} strokeLinecap="round" />
            <circle cx={540} cy={fin} r={14 * prog} fill={AMARILLO} />
          </g>
        );
      })}
    </svg>
  );
};

const Etiqueta: React.FC<{dato: Dato; f: number}> = ({dato, f}) => {
  const {fps} = useVideoConfig();
  const s = spring({frame: f, fps, config: {damping: 11}});
  return (
    <div style={{position: 'absolute', top: 600, width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center'}}>
      <div
        style={{
          background: AMARILLO,
          color: '#10112a',
          fontFamily: FUENTE,
          fontWeight: 900,
          fontSize: 130,
          padding: '10px 48px',
          borderRadius: 28,
          transform: `scale(${s}) rotate(${interpolate(s, [0, 1], [-12, -3])}deg)`,
          boxShadow: '0 20px 60px rgba(0,0,0,0.6)',
        }}
      >
        {dato.texto}
      </div>
      {dato.sub ? (
        <div
          style={{
            fontFamily: FUENTE,
            fontWeight: 900,
            fontSize: 92,
            color: 'white',
            marginTop: 26,
            letterSpacing: 4,
            opacity: interpolate(f, [8, 18], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}),
            textShadow: '0 6px 20px rgba(0,0,0,0.8)',
          }}
        >
          {dato.sub}
        </div>
      ) : null}
    </div>
  );
};

const Tachado: React.FC<{dato: Dato; f: number}> = ({dato, f}) => {
  const {fps} = useVideoConfig();
  const s = spring({frame: f, fps, config: {damping: 12}});
  const g = Math.round((dato.golpe ?? 0.75) * 30);
  const raya = interpolate(f, [g, g + 8], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const temblor = f > g + 8 && f < g + 18 ? Math.sin(f * 2.5) * 10 : 0;
  return (
    <div style={{position: 'absolute', top: 640, width: '100%', textAlign: 'center', transform: `translateX(${temblor}px)`}}>
      <div style={{display: 'inline-block', position: 'relative', transform: `scale(${s})`}}>
        <div style={{fontFamily: FUENTE, fontWeight: 900, fontSize: 170, color: 'white', textShadow: '0 8px 24px rgba(0,0,0,0.8)'}}>
          {dato.texto}
        </div>
        <div
          style={{
            position: 'absolute',
            left: -20,
            top: '50%',
            height: 26,
            width: `${raya * 110}%`,
            background: '#ff4d4d',
            borderRadius: 13,
            transform: 'rotate(-8deg)',
            boxShadow: '0 0 30px rgba(255,77,77,0.8)',
          }}
        />
      </div>
    </div>
  );
};

const Siguenos: React.FC<{f: number; handle: string}> = ({f, handle}) => {
  const {fps} = useVideoConfig();
  const s = spring({frame: f, fps, config: {damping: 8}});
  const pulso = 1 + 0.05 * Math.sin(f / 4);
  return (
    <div style={{position: 'absolute', top: 470, width: '100%', textAlign: 'center'}}>
      <div style={{fontFamily: FUENTE, fontWeight: 900, fontSize: 150, color: 'white', transform: `scale(${s})`, textShadow: '0 8px 30px rgba(0,0,0,0.9)'}}>
        SÍGUENOS
      </div>
      <div
        style={{
          display: 'inline-block',
          marginTop: 24,
          background: AMARILLO,
          color: '#10112a',
          fontFamily: FUENTE,
          fontWeight: 900,
          fontSize: 66,
          padding: '14px 40px',
          borderRadius: 60,
          transform: `scale(${interpolate(f, [6, 16], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}) * pulso})`,
        }}
      >
        {handle}
      </div>
    </div>
  );
};

const DatoEnPantalla: React.FC<{dato: Dato; f: number; handle: string}> = ({dato, f, handle}) => {
  if (dato.tipo === 'numero') return <NumeroGrande dato={dato} f={f} />;
  if (dato.tipo === 'linea')
    return (
      <>
        <LineaDiscontinua f={f} />
        <NumeroGrande dato={dato} f={f - 6} />
      </>
    );
  if (dato.tipo === 'etiqueta') return <Etiqueta dato={dato} f={f} />;
  if (dato.tipo === 'tachado') return <Tachado dato={dato} f={f} />;
  return <Siguenos f={f} handle={handle} />;
};

// ---------- Subtítulos karaoke ----------

const Subtitulos: React.FC<{palabras: Palabra[]}> = ({palabras}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  // Grupos de hasta 3 palabras, cortando en pausas
  const grupos: Palabra[][] = [];
  let cur: Palabra[] = [];
  palabras.forEach((w, i) => {
    cur.push(w);
    const nx = palabras[i + 1];
    if (cur.length === 3 || !nx || nx.start - w.end > 0.25) {
      grupos.push(cur);
      cur = [];
    }
  });
  const g = grupos.find((gr, i) => t >= gr[0].start && t < Math.min(grupos[i + 1]?.[0].start ?? Infinity, gr[gr.length - 1].end + 0.6));
  if (!g) return null;
  const desde = Math.round(g[0].start * fps);
  const pop = spring({frame: frame - desde, fps, config: {damping: 14, mass: 0.5}});
  return (
    <div style={{position: 'absolute', bottom: 700, width: '100%', textAlign: 'center', transform: `scale(${interpolate(pop, [0, 1], [0.85, 1])})`}}>
      {g.map((w, i) => (
        <span
          key={i}
          style={{
            fontFamily: FUENTE,
            fontWeight: 900,
            fontSize: 76,
            margin: '0 12px',
            color: t >= w.start && t < (g[i + 1]?.start ?? w.end + 0.3) ? AMARILLO : 'white',
            WebkitTextStroke: '3px black',
            paintOrder: 'stroke',
            textShadow: '0 6px 16px rgba(0,0,0,0.9)',
          }}
        >
          {w.text}
        </span>
      ))}
    </div>
  );
};

// ---------- Composición ----------

const norm = (w: string) => w.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

const poseEn = (escenas: Escena[], i: number, f: number, fps: number): Pose => {
  const e = escenas[i];
  const dur = Math.round((e.end - e.start) * fps);
  const anim = e.fondo ? ESCENAS[e.fondo] : undefined;
  if (!anim) {
    const x = {izquierda: 230, derecha: 850, centro: 540}[e.personaje?.pos ?? 'izquierda'];
    return {...POSE_BASE, x, cara: e.personaje?.cara ?? 'neutral', mirando: x > 540 ? -1 : 1};
  }
  const m = (w: string, n = 0) => {
    const l = e.marcas?.[norm(w)];
    return l && l.length ? Math.round(l[Math.min(n, l.length - 1)] * fps) : 0;
  };
  return {...POSE_BASE, ...anim.astro({f, dur, m})};
};

const NUM: (keyof Pose)[] = ['x', 'y', 'rot', 'escala', 'brazoD', 'brazoI', 'cabeza', 'miradaX', 'miradaY', 'sentado', 'jet'];

export const Reel: React.FC<ReelProps> = ({carpeta, planos, escenas, palabras, envolvente, handle}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  const idx = Math.max(0, escenas.findIndex((e) => t >= e.start && t < e.end));
  const esc = escenas[idx];
  const ini = Math.round(esc.start * fps);
  const dur = Math.round((esc.end - esc.start) * fps);
  const fEsc = frame - ini;
  const habla = envolvente[Math.min(frame, envolvente.length - 1)] ?? 0;

  // Pose del astronauta, enlazada suavemente con la de la escena anterior
  let pose = poseEn(escenas, idx, fEsc, fps);
  if (idx > 0 && fEsc < 14) {
    const p0 = escenas[idx - 1];
    const prev = poseEn(escenas, idx - 1, Math.round((p0.end - p0.start) * fps) - 1, fps);
    const k = interpolate(fEsc, [0, 14], [0, 1], {easing: Easing.inOut(Easing.cubic), extrapolateRight: 'clamp'});
    const mezcla: Pose = {...(k < 0.5 ? prev : pose)};
    NUM.forEach((c) => {
      (mezcla[c] as number) = interpolate(k, [0, 1], [prev[c] as number, pose[c] as number]);
    });
    pose = mezcla;
  }
  const quieto = Number.isNaN(pose.paso) && pose.sentado < 0.5 ? 1 : 0;
  const flota = Math.sin(frame / 14) * 12 * quieto;
  const entrada = interpolate(spring({frame, fps, config: {damping: 14}}), [0, 1], [600, 0]);

  const dato = esc.dato;
  const fDato = fEsc - Math.round((dato?.en ?? 0) * fps);
  const fuera = dato?.hasta !== undefined ? interpolate(fEsc, [dato.hasta * fps, dato.hasta * fps + 8], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}) : 1;
  const Anim = esc.fondo ? ESCENAS[esc.fondo] : undefined;
  const m = (w: string, n = 0) => {
    const l = esc.marcas?.[norm(w)];
    return l && l.length ? Math.round(l[Math.min(n, l.length - 1)] * fps) : 0;
  };

  return (
    <AbsoluteFill style={{backgroundColor: 'black'}}>
      {planos.map((p, i) => (
        <Sequence key={i} from={Math.round(p.start * fps)} durationInFrames={Math.max(1, Math.round((p.end - p.start) * fps))}>
          <OffthreadVideo src={staticFile(`${carpeta}/${p.src}`)} muted />
        </Sequence>
      ))}
      {Anim ? (
        <Sequence key={`f${idx}`} from={ini} durationInFrames={dur + 1}>
          <AbsoluteFill style={{transform: `scale(${interpolate(fEsc, [0, 14], [1.06, 1], {extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)})})`}}>
            <Anim.Fondo f={fEsc} dur={dur} m={m} />
          </AbsoluteFill>
        </Sequence>
      ) : null}
      {/* Destello suave en cada cambio de escena */}
      <AbsoluteFill style={{background: 'white', opacity: interpolate(fEsc, [0, 6], [idx === 0 ? 0 : 0.3, 0], {extrapolateRight: 'clamp'})}} />
      {dato && fDato >= 0 && fuera > 0 ? (
        <AbsoluteFill style={{opacity: fuera}}>
          <DatoEnPantalla dato={dato} f={fDato} handle={handle} />
        </AbsoluteFill>
      ) : null}
      <Subtitulos palabras={palabras} />
      <div
        style={{
          position: 'absolute',
          left: pose.x - 180,
          top: pose.y - 250 + flota + entrada,
          width: 360,
          height: 480,
          transformOrigin: '180px 250px',
          transform: `rotate(${pose.rot + Math.sin(frame / 20) * 3 * quieto}deg) scale(${pose.escala})`,
        }}
      >
        <Astronauta pose={pose} habla={habla} />
      </div>
      <Audio src={staticFile(`${carpeta}/mezcla.wav`)} />
    </AbsoluteFill>
  );
};
