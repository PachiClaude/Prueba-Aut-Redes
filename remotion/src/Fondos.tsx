// Fondos animados de cada escena + coreografía del astronauta.
// Cada fondo ilustra exactamente lo que dice el dato que sale en pantalla.
import React from 'react';
import {AbsoluteFill, Easing, Loop, OffthreadVideo, interpolate, staticFile} from 'remotion';
import {Pose} from './Astronauta';

export type Ctx = {
  f: number; // fotograma dentro de la escena
  dur: number; // duración de la escena en fotogramas
  m: (palabra: string, n?: number) => number; // fotograma en que se dice una palabra
};
type EscenaAnim = {Fondo: React.FC<Ctx>; astro: (c: Ctx) => Partial<Pose>};

const AMARILLO = '#FFD500';
const FUENTE = 'Inter, "Inter Display", sans-serif';
const CL = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;

// Interpolación por fotogramas clave, tolerante a marcas desordenadas
export const kf = (f: number, pts: [number, number][], easing = Easing.inOut(Easing.cubic)) => {
  const xs: number[] = [];
  const ys: number[] = [];
  pts.forEach(([x, y]) => {
    const xx = xs.length && x <= xs[xs.length - 1] ? xs[xs.length - 1] + 1 : x;
    xs.push(xx);
    ys.push(y);
  });
  if (xs.length === 1) return ys[0];
  return interpolate(f, xs, ys, {...CL, easing});
};
const lin = Easing.linear;
const rnd = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
// "Bote" 0→1→0 alrededor de un fotograma
const bote = (f: number, at: number, len = 12) => (f >= at && f <= at + len ? Math.sin(((f - at) / len) * Math.PI) : 0);

// ---------- Piezas comunes ----------

const Estrellas: React.FC<{f: number; brillo?: number; dx?: number; dy?: number; n?: number; seed?: number}> = ({
  f,
  brillo = 1,
  dx = 0,
  dy = 0,
  n = 230,
  seed = 1,
}) => (
  <svg width={1080} height={1920} style={{position: 'absolute'}}>
    {Array.from({length: n}).map((_, i) => {
      const x = (((rnd(i * 3 + seed) * 1200 + dx * (0.4 + rnd(i) * 0.6)) % 1200) + 1200) % 1200 - 60;
      const y = (((rnd(i * 7 + seed * 2) * 2000 + dy * (0.4 + rnd(i) * 0.6)) % 2000) + 2000) % 2000 - 40;
      const r = 0.8 + rnd(i * 11 + seed) * 2.6;
      const tw = 0.55 + 0.45 * Math.sin(f / (6 + rnd(i) * 10) + i);
      return <circle key={i} cx={x} cy={y} r={r} fill="white" opacity={Math.min(1, brillo * tw * (0.35 + rnd(i * 5) * 0.65))} />;
    })}
  </svg>
);

const CieloNoche: React.FC<{arriba?: string; abajo?: string}> = ({arriba = '#04061a', abajo = '#182a63'}) => (
  <AbsoluteFill style={{background: `linear-gradient(180deg, ${arriba} 0%, ${arriba} 30%, ${abajo} 85%)`}} />
);

const Espacio: React.FC<{f: number}> = ({f}) => (
  <AbsoluteFill
    style={{
      background: `radial-gradient(ellipse 60% 35% at ${30 + Math.sin(f / 90) * 4}% 30%, rgba(110,60,170,0.35), transparent 70%),
        radial-gradient(ellipse 55% 30% at 75% 70%, rgba(40,90,190,0.30), transparent 70%), #02030b`,
    }}
  />
);

type Met = {x: number; y: number; ang: number; len: number; op: number; w?: number; col?: string};
const Meteoros: React.FC<{lista: Met[]; id: string}> = ({lista, id}) => (
  <svg width={1080} height={1920} style={{position: 'absolute'}}>
    <defs>
      {lista.map((mt, i) => {
        const tx = mt.x - Math.cos(mt.ang) * mt.len;
        const ty = mt.y - Math.sin(mt.ang) * mt.len;
        return (
          <linearGradient key={i} id={`${id}${i}`} gradientUnits="userSpaceOnUse" x1={tx} y1={ty} x2={mt.x} y2={mt.y}>
            <stop offset="0" stopColor={mt.col ?? '#9fd0ff'} stopOpacity={0} />
            <stop offset="1" stopColor="white" stopOpacity={1} />
          </linearGradient>
        );
      })}
    </defs>
    {lista.map((mt, i) => {
      const tx = mt.x - Math.cos(mt.ang) * mt.len;
      const ty = mt.y - Math.sin(mt.ang) * mt.len;
      const w = mt.w ?? 5;
      return (
        <g key={i} opacity={mt.op}>
          <line x1={tx} y1={ty} x2={mt.x} y2={mt.y} stroke={`url(#${id}${i})`} strokeWidth={w} strokeLinecap="round" />
          <circle cx={mt.x} cy={mt.y} r={w * 1.6} fill="white" />
          <circle cx={mt.x} cy={mt.y} r={w * 4} fill={mt.col ?? '#bfe0ff'} opacity={0.3} />
        </g>
      );
    })}
  </svg>
);

// Genera meteoros vivos a partir de sus instantes de aparición
const lluvia = (
  f: number,
  spawns: number[],
  geo: (i: number) => {x: number; y: number; ang: number; vel: number; len: number; vida: number; w?: number; col?: string},
): Met[] => {
  const out: Met[] = [];
  spawns.forEach((s, i) => {
    const g = geo(i);
    if (f < s || f > s + g.vida) return;
    const p = (f - s) / g.vida;
    const d = g.vel * (f - s);
    out.push({
      x: g.x + Math.cos(g.ang) * d,
      y: g.y + Math.sin(g.ang) * d,
      ang: g.ang,
      len: g.len * Math.min(1, p * 3),
      op: Math.sin(p * Math.PI),
      w: g.w,
      col: g.col,
    });
  });
  return out;
};

const Sprite: React.FC<{src: string; x: number; y: number; size: number; op?: number; rot?: number}> = ({src, x, y, size, op = 1, rot = 0}) => (
  <div style={{position: 'absolute', left: x - size / 2, top: y - size / 2, width: size, height: size, opacity: op, transform: `rotate(${rot}deg)`}}>
    <Loop durationInFrames={300} layout="none">
      <OffthreadVideo src={staticFile(`sprites/${src}.webm`)} transparent muted style={{width: size, height: size}} />
    </Loop>
  </div>
);

const Colinas: React.FC<{dy?: number; pinos?: boolean}> = ({dy = 0, pinos = true}) => (
  <svg width={1080} height={1920} style={{position: 'absolute', transform: `translateY(${dy}px)`}}>
    <path d="M0 1640 C 220 1560, 420 1600, 620 1640 S 950 1600, 1080 1620 L1080 1920 L0 1920 Z" fill="#0d1433" />
    <path d="M0 1760 C 150 1700, 300 1700, 420 1720 S 800 1790, 1080 1740 L1080 1920 L0 1920 Z" fill="#05060d" />
    {pinos
      ? [720, 790, 880, 960, 1030].map((x, i) => {
          const base = 1752 + i * 2;
          const h = 90 + rnd(i) * 60;
          return <path key={i} d={`M${x} ${base - h} L${x - 30} ${base} L${x + 30} ${base} Z`} fill="#05060d" />;
        })
      : null}
  </svg>
);

const Texto: React.FC<{x: number; y: number; t: string; s?: number; op?: number; col?: string}> = ({x, y, t, s = 44, op = 1, col = 'white'}) => (
  <div
    style={{
      position: 'absolute',
      left: x - 300,
      top: y,
      width: 600,
      textAlign: 'center',
      fontFamily: FUENTE,
      fontWeight: 900,
      fontSize: s,
      letterSpacing: 2,
      color: col,
      opacity: op,
      textShadow: '0 4px 14px rgba(0,0,0,0.9)',
    }}
  >
    {t}
  </div>
);

// ---------- 1. «¿Qué pasaría si… cien estrellas fugaces en una hora?» ----------

const spawnsLluvia = (c: Ctx) => {
  const out = [6, 34, 64, 92];
  const ini = c.m('caer') - 10;
  for (let t = ini; t < c.dur + 5; t += t < c.m('cien') ? 5 : 2.2) out.push(Math.round(t));
  return out;
};
const geoLluvia = (i: number) => ({
  x: 250 + rnd(i * 13) * 950,
  y: -150 + rnd(i * 17) * 650,
  ang: ((122 + (rnd(i * 5) - 0.5) * 8) * Math.PI) / 180,
  vel: 52,
  len: 240 + rnd(i * 23) * 220,
  vida: 15,
});

const Lluvia: React.FC<Ctx> = (c) => (
  <AbsoluteFill>
    <CieloNoche />
    <Estrellas f={c.f} dx={-c.f * 0.4} />
    <Meteoros id="ll" lista={lluvia(c.f, spawnsLluvia(c), geoLluvia)} />
    <Colinas />
  </AbsoluteFill>
);
const astroLluvia = ({f, m}: Ctx): Partial<Pose> => {
  const cien = m('cien');
  return {
    x: 300,
    y: 1500 - 55 * bote(f, cien, 14) - 40 * bote(f, cien + 14, 12),
    cara: f < m('miraras') ? 'neutral' : 'sorpresa',
    cabeza: kf(f, [[m('miraras') - 6, 0], [m('miraras') + 6, 8]]),
    miradaX: kf(f, [[m('miraras') - 6, 0], [m('miraras') + 6, 8]]),
    miradaY: kf(f, [[m('miraras') - 6, 0], [m('miraras') + 6, -9]]),
    brazoD: kf(f, [[m('caer') - 6, 15], [m('caer') + 4, 150]]),
    brazoI: kf(f, [[cien - 4, 15], [cien + 4, 145]]),
  };
};

// ---------- 2. «Son las Gemínidas…» (constelación de Géminis y su radiante) ----------

const GEM: [number, number][] = [
  [250, 150], [370, 205], [320, 265], [410, 330], [500, 400], [590, 455], [690, 470],
  [440, 285], [545, 330], [640, 380], [750, 420], [860, 440],
];
const LINEAS: [number, number][] = [[0, 2], [2, 3], [3, 4], [4, 5], [4, 6], [1, 7], [7, 8], [8, 9], [9, 10], [9, 11], [0, 1], [2, 7]];
const RADIANTE = GEM[0];

const Geminis: React.FC<Ctx> = (c) => {
  const g = c.m('geminidas');
  const spawns: number[] = [];
  for (let t = g + 6; t < c.dur + 5; t += 3) spawns.push(t);
  const met = lluvia(c.f, spawns, (i) => {
    const a = (-20 + rnd(i * 7) * 200) * (Math.PI / 180);
    return {x: RADIANTE[0] + Math.cos(a) * 50, y: RADIANTE[1] + Math.sin(a) * 50, ang: a, vel: 42, len: 200, vida: 18};
  });
  return (
    <AbsoluteFill>
      <CieloNoche />
      <Estrellas f={c.f} dx={-c.f * 0.4 - 74} />
      <svg width={1080} height={1920} style={{position: 'absolute'}}>
        <defs>
          <radialGradient id="rad">
            <stop offset="0" stopColor="#cfe8ff" stopOpacity={0.6} />
            <stop offset="1" stopColor="#9fd0ff" stopOpacity={0} />
          </radialGradient>
        </defs>
        <circle cx={RADIANTE[0]} cy={RADIANTE[1]} r={130 + 25 * Math.sin(c.f / 5)} fill="url(#rad)" opacity={kf(c.f, [[g, 0], [g + 10, 1]])} />
        {LINEAS.map(([a, b], i) => {
          const p = kf(c.f, [[g + i * 2, 0], [g + i * 2 + 10, 1]], lin);
          const [x1, y1] = GEM[a];
          const [x2, y2] = GEM[b];
          return <line key={i} x1={x1} y1={y1} x2={x1 + (x2 - x1) * p} y2={y1 + (y2 - y1) * p} stroke="#9fd0ff" strokeWidth={3} opacity={0.75} />;
        })}
        {GEM.map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={i < 2 ? 11 : 7} fill="white" opacity={kf(c.f, [[g - 10 + i, 0.4], [g + i, 1]])} />
        ))}
      </svg>
      <Texto x={640} y={110} t="GÉMINIS" s={40} col="#9fd0ff" op={kf(c.f, [[g + 10, 0], [g + 20, 1]])} />
      <Meteoros id="gm" lista={met} />
      <Colinas dy={150} />
    </AbsoluteFill>
  );
};
const astroGeminis = ({f, m}: Ctx): Partial<Pose> => {
  const fin = m('fin');
  const g = m('geminidas');
  const it = m('intensa');
  return {
    x: kf(f, [[0, 1250], [fin - 2, 830]], Easing.out(Easing.cubic)),
    y: kf(f, [[0, 1250], [fin - 2, 1500]], Easing.out(Easing.cubic)) - 50 * bote(f, it, 14),
    rot: kf(f, [[0, -18], [fin, 0]]),
    jet: kf(f, [[0, 1], [fin - 8, 1], [fin, 0]]),
    mirando: -1,
    cara: 'feliz',
    brazoD: kf(f, [[fin - 2, 15], [fin + 8, 105], [g - 4, 105], [g + 6, 165]]),
    brazoI: kf(f, [[it - 4, 15], [it + 4, 150]]),
    cabeza: kf(f, [[g - 4, 0], [g + 6, 10]]),
    miradaY: kf(f, [[g - 4, 0], [g + 6, -9]]),
  };
};

// ---------- 3. «Casi todas vienen de cometas. Esta no.» ----------

const cometaPos = (p: number) => ({x: -220 + 1550 * p, y: 1090 - 230 * p});
const Cometa: React.FC<Ctx> = (c) => {
  const no = c.m('no');
  const p = kf(c.f, [[0, 0], [no, 0.6]], lin);
  const {x, y} = cometaPos(p);
  const ang = Math.atan2(-230, 1550);
  const cola = 620;
  const tx = x - Math.cos(ang) * cola;
  const ty = y - Math.sin(ang) * cola;
  const nx = -Math.sin(ang);
  const ny = Math.cos(ang);
  const apagado = kf(c.f, [[no + 6, 1], [no + 22, 0.35]]);
  const cruz = kf(c.f, [[no, 0], [no + 7, 1]], Easing.out(Easing.quad));
  return (
    <AbsoluteFill>
      <Espacio f={c.f} />
      <Estrellas f={c.f} dx={-c.f * 1.2} seed={4} />
      <svg width={1080} height={1920} style={{position: 'absolute'}}>
        <defs>
          <linearGradient id="colaI" gradientUnits="userSpaceOnUse" x1={x} y1={y} x2={tx} y2={ty}>
            <stop offset="0" stopColor="#d8f1ff" stopOpacity={0.95} />
            <stop offset="1" stopColor="#4aa8ff" stopOpacity={0} />
          </linearGradient>
          <linearGradient id="colaP" gradientUnits="userSpaceOnUse" x1={x} y1={y} x2={tx} y2={ty + 140}>
            <stop offset="0" stopColor="#fff0c0" stopOpacity={0.7} />
            <stop offset="1" stopColor="#ffb050" stopOpacity={0} />
          </linearGradient>
          <radialGradient id="coma">
            <stop offset="0" stopColor="white" />
            <stop offset="0.3" stopColor="#bfe8ff" stopOpacity={0.8} />
            <stop offset="1" stopColor="#4aa8ff" stopOpacity={0} />
          </radialGradient>
        </defs>
        <g opacity={apagado}>
          {/* restos que va soltando el cometa */}
          {Array.from({length: 46}).map((_, k) => {
            const pk = p - k * 0.011;
            if (pk < 0) return null;
            const q = cometaPos(pk);
            const off = (rnd(k * 3) - 0.5) * 60;
            return <circle key={k} cx={q.x + nx * off} cy={q.y + ny * off} r={2 + rnd(k) * 3} fill="#cfe9ff" opacity={0.7 * (1 - k / 46)} />;
          })}
          <path d={`M ${x + nx * 34} ${y + ny * 34} Q ${(x + tx) / 2 + nx * 60} ${(y + ty) / 2 + ny * 100} ${tx + nx * 130} ${ty + ny * 200} L ${tx} ${ty} Z`} fill="url(#colaP)" />
          <path d={`M ${x + nx * 26} ${y + ny * 26} L ${tx + nx * 70} ${ty + ny * 70} L ${tx - nx * 50} ${ty - ny * 50} L ${x - nx * 26} ${y - ny * 26} Z`} fill="url(#colaI)" />
          <circle cx={x} cy={y} r={80} fill="url(#coma)" />
          <circle cx={x} cy={y} r={14} fill="white" />
        </g>
        {/* aspa roja: «esta no» */}
        <g stroke="#ff3b3b" strokeWidth={22} strokeLinecap="round" opacity={c.f >= no ? 1 : 0}>
          <line x1={x - 110} y1={y - 110} x2={x - 110 + 220 * cruz} y2={y - 110 + 220 * cruz} />
          <line x1={x + 110} y1={y - 110} x2={x + 110 - 220 * kf(c.f, [[no + 4, 0], [no + 11, 1]])} y2={y - 110 + 220 * kf(c.f, [[no + 4, 0], [no + 11, 1]])} />
        </g>
      </svg>
    </AbsoluteFill>
  );
};
const astroCometa = ({f, m}: Ctx): Partial<Pose> => {
  const no = m('no');
  const tras = f - no;
  return {
    x: 230,
    y: 1520,
    cara: f < no ? 'pensando' : 'neutral',
    brazoD: f < no - 4 ? kf(f, [[0, 15], [10, -140]]) : 115 + (tras > 0 ? 14 * Math.sin(tras * 0.9) : 0),
    cabeza: tras > 0 ? 12 * Math.sin(tras * 0.75) * Math.exp(-tras / 22) : 0,
    miradaX: kf(f, [[0, -6], [no, 10]], lin),
    miradaY: -4,
  };
};

// ---------- 4. «Viene de un asteroide, Faetón… rastro de polvo alrededor del Sol» ----------

const ORB = {cx: 540, cy: 860, rx: 400, ry: 150, rot: -12};
const orbita = (a: number) => {
  const r = (ORB.rot * Math.PI) / 180;
  const ex = Math.cos(a) * ORB.rx;
  const ey = Math.sin(a) * ORB.ry;
  return {x: ORB.cx + ex * Math.cos(r) - ey * Math.sin(r), y: ORB.cy + ex * Math.sin(r) + ey * Math.cos(r)};
};
const Faeton: React.FC<Ctx> = (c) => {
  const R = c.m('rastro');
  const z = kf(c.f, [[R - 6, 0], [R + 18, 1]]);
  const ast = c.m('asteroide');
  const a = 0.6 + Math.max(0, c.f - R) * 0.035;
  const o = orbita(a);
  const entra = kf(c.f, [[0, 1400], [22, 540]], Easing.out(Easing.cubic));
  const ax = interpolate(z, [0, 1], [entra, o.x]);
  const ay = interpolate(z, [0, 1], [880, o.y]);
  const size = interpolate(z, [0, 1], [410, 70]);
  const med = kf(c.f, [[ast, 0], [ast + 14, 1]], Easing.out(Easing.cubic)) * (1 - z);
  const solS = interpolate(z, [0, 1], [0, 330]) * (1 + 0.12 * bote(c.f, c.m('sol'), 14));
  const estela = Math.min(70, Math.max(0, c.f - R) * 2.2);
  return (
    <AbsoluteFill>
      <Espacio f={c.f} />
      <Estrellas f={c.f} dx={-c.f * 0.5} seed={7} />
      {z > 0.01 ? <Sprite src="sol" x={ORB.cx} y={ORB.cy} size={solS} /> : null}
      <svg width={1080} height={1920} style={{position: 'absolute'}}>
        <ellipse cx={ORB.cx} cy={ORB.cy} rx={ORB.rx} ry={ORB.ry} transform={`rotate(${ORB.rot} ${ORB.cx} ${ORB.cy})`} fill="none" stroke="white" strokeOpacity={0.18 * z} strokeWidth={3} strokeDasharray="10 14" />
        {Array.from({length: Math.floor(estela)}).map((_, k) => {
          const q = orbita(a - (k + 1) * 0.06);
          const off = (rnd(k * 9) - 0.5) * 26;
          return <circle key={k} cx={q.x + off} cy={q.y + (rnd(k * 4) - 0.5) * 26} r={3 + rnd(k) * 4} fill="#ffd9a0" opacity={0.85 * (1 - k / 70)} />;
        })}
        {/* cota: medida del ancho de Faetón */}
        <g opacity={med} stroke={AMARILLO} strokeWidth={8} strokeLinecap="round">
          <line x1={540 - 170 * med} y1={1085} x2={540 + 170 * med} y2={1085} strokeDasharray="26 16" />
          <line x1={540 - 170 * med} y1={1060} x2={540 - 170 * med} y2={1110} />
          <line x1={540 + 170 * med} y1={1060} x2={540 + 170 * med} y2={1110} />
          <line x1={370} y1={880} x2={370} y2={1060} strokeWidth={3} strokeDasharray="8 10" />
          <line x1={710} y1={880} x2={710} y2={1060} strokeWidth={3} strokeDasharray="8 10" />
        </g>
      </svg>
      <Sprite src="asteroide" x={ax} y={ay} size={size} />
      <Texto x={o.x} y={o.y - 90} t="FAETÓN" s={34} op={z} col={AMARILLO} />
      <Texto x={orbita(a - 1.6).x} y={orbita(a - 1.6).y + 30} t="RASTRO DE POLVO" s={30} op={kf(c.f, [[R + 20, 0], [R + 30, 0.9]])} col="#ffd9a0" />
    </AbsoluteFill>
  );
};
const astroFaeton = ({f, m}: Ctx): Partial<Pose> => {
  const R = m('rastro');
  const ast = m('asteroide');
  return {
    x: kf(f, [[R, 850], [R + 22, 220]]),
    y: 1500 - 30 * bote(f, R, 22),
    jet: bote(f, R - 2, 26),
    rot: kf(f, [[R, 0], [R + 8, -14], [R + 22, 0]]),
    mirando: f < R + 8 ? -1 : 1,
    cara: f < R ? 'sorpresa' : 'feliz',
    prop: f < R ? 'cinta' : 'ninguno',
    brazoD: f < R ? kf(f, [[ast - 4, 15], [ast + 8, 110]]) + 6 * Math.sin(f / 5) : kf(f, [[R + 10, 15], [R + 22, 125]]),
    miradaY: -6,
  };
};

// ---------- 5. «La Tierra atraviesa ese rastro… más pequeño que un guisante… 35 km/s» ----------

const Polvo: React.FC<{f: number; cx: number; cy: number; ang: number; ancho: number; grande?: number}> = ({f, cx, cy, ang, ancho, grande = 1}) => {
  const ux = Math.cos(ang);
  const uy = Math.sin(ang);
  return (
    <svg width={1080} height={1920} style={{position: 'absolute'}}>
      {Array.from({length: 260}).map((_, i) => {
        const u = ((rnd(i * 3) * 2000 + f * 1.6) % 2000) - 1000;
        const v = (rnd(i * 5) + rnd(i * 9) - 1) * ancho;
        return (
          <circle key={i} cx={cx + ux * u - uy * v} cy={cy + uy * u + ux * v} r={(1.5 + rnd(i * 7) * 3.5) * grande} fill="#ffd9a0" opacity={0.25 + rnd(i * 2) * 0.5} />
        );
      })}
    </svg>
  );
};
const Tierra: React.FC<Ctx> = (c) => {
  const G = c.m('grano') - 4;
  const E = c.m('entra') - 3;
  const A = c.m('atraviesa');
  const ex = kf(c.f, [[0, -260], [A + 12, 520]], Easing.out(Easing.quad));
  const ey = kf(c.f, [[0, 1010], [A + 12, 850]], Easing.out(Easing.quad));
  if (c.f < G) {
    const chispas = lluvia(
      c.f,
      Array.from({length: 40}).map((_, i) => A + i * 3),
      (i) => {
        const a = (-60 + rnd(i * 3) * 120) * (Math.PI / 180);
        return {x: ex + Math.cos(a) * 260, y: ey + Math.sin(a) * 260, ang: a + Math.PI, vel: 6, len: 60, vida: 8, w: 3, col: '#ffcf80'};
      },
    );
    return (
      <AbsoluteFill>
        <Espacio f={c.f} />
        <Estrellas f={c.f} dx={-c.f * 0.6} seed={9} />
        <Polvo f={c.f} cx={540} cy={820} ang={(-25 * Math.PI) / 180} ancho={120} />
        <Sprite src="tierra" x={ex} y={ey} size={520} />
        <Meteoros id="ch" lista={chispas} />
        <Texto x={760} y={430} t="RASTRO DE FAETÓN" s={32} col="#ffd9a0" op={kf(c.f, [[10, 0], [20, 0.9], [G - 8, 0.9], [G, 0]])} />
      </AbsoluteFill>
    );
  }
  if (c.f < E) {
    const gp = c.f - G;
    const gu = c.m('guisante');
    const grano = kf(gp, [[0, 0], [10, 1]], Easing.out(Easing.back(2)));
    const gui = kf(c.f, [[gu - 2, 0], [gu + 10, 1]], Easing.out(Easing.back(1.6)));
    return (
      <AbsoluteFill>
        <Espacio f={c.f} />
        <Polvo f={c.f} cx={540} cy={860} ang={(-25 * Math.PI) / 180} ancho={500} grande={3} />
        <svg width={1080} height={1920} style={{position: 'absolute'}}>
          <defs>
            <radialGradient id="pea" cx="38%" cy="35%">
              <stop offset="0" stopColor="#b8f59a" />
              <stop offset="0.6" stopColor="#4fb83a" />
              <stop offset="1" stopColor="#25711c" />
            </radialGradient>
          </defs>
          <circle cx={330} cy={860} r={46 + 10 * Math.sin(c.f / 4)} fill="none" stroke={AMARILLO} strokeWidth={6} opacity={grano} />
          <circle cx={330} cy={860} r={9 * grano} fill="#fff3c0" />
          <circle cx={330} cy={860} r={22 * grano} fill="#ffd9a0" opacity={0.35} />
          <circle cx={730} cy={860} r={120 * gui} fill="url(#pea)" />
          <ellipse cx={690} cy={815} rx={30 * gui} ry={18 * gui} fill="white" opacity={0.5} />
        </svg>
        <Texto x={330} y={960} t="GRANO DE POLVO" s={40} op={grano} />
        <Texto x={730} y={1000} t="GUISANTE" s={40} op={gui} col="#b8f59a" />
      </AbsoluteFill>
    );
  }
  const fc = c.f - E;
  const bolas = lluvia(
    c.f,
    Array.from({length: 20}).map((_, i) => E + i * 6),
    (i) => ({x: 700 + rnd(i * 3) * 500, y: -200 + rnd(i * 5) * 200, ang: (118 * Math.PI) / 180, vel: 95, len: 560, vida: 14, w: 9, col: '#ff9a3c'}),
  );
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{background: 'linear-gradient(180deg, #02030b 0%, #0a1640 70%, #1d4fae 100%)'}} />
      <Estrellas f={c.f} dy={fc * 6} seed={12} />
      <svg width={1080} height={1920} style={{position: 'absolute'}}>
        <defs>
          <radialGradient id="limbo" cx="50%" cy="0%" r="100%">
            <stop offset="0" stopColor="#5fb0ff" />
            <stop offset="0.25" stopColor="#1c5fbf" />
            <stop offset="1" stopColor="#0b2a66" />
          </radialGradient>
        </defs>
        <circle cx={540} cy={2760} r={1300} fill="#7cc4ff" opacity={0.25} />
        <circle cx={540} cy={2760} r={1270} fill="url(#limbo)" />
        {Array.from({length: 18}).map((_, i) => {
          const y = ((rnd(i) * 1900 + fc * 70) % 1900) - 100;
          const x = rnd(i * 3) * 1080;
          return <line key={i} x1={x} y1={y} x2={x - 60} y2={y - 110} stroke="white" strokeWidth={2} opacity={0.35} />;
        })}
      </svg>
      <Meteoros id="bo" lista={bolas} />
    </AbsoluteFill>
  );
};
const astroTierra = ({f, m}: Ctx): Partial<Pose> => {
  const G = m('grano') - 4;
  const E = m('entra') - 3;
  const A = m('atraviesa');
  if (f < G) {
    const ex = kf(f, [[0, -260], [A + 12, 520]], Easing.out(Easing.quad));
    const ey = kf(f, [[0, 1010], [A + 12, 850]], Easing.out(Easing.quad));
    const ano = m('ano');
    return {
      x: ex + 10,
      y: ey - 258,
      escala: 0.5,
      sentado: 1,
      cara: 'feliz',
      brazoD: kf(f, [[ano - 4, 15], [ano + 4, 140]]) + (f > ano ? 20 * Math.sin(f / 3) : 0),
      brazoI: 40,
      rot: Math.sin(f / 12) * 4,
    };
  }
  if (f < E) {
    const gp = f - G;
    return {
      x: kf(gp, [[0, 560], [12, 560]]),
      y: kf(gp, [[0, 600], [14, 1520]], Easing.out(Easing.back(1.3))),
      escala: kf(gp, [[0, 0.5], [14, 1]]),
      mirando: -1,
      cara: 'sorpresa',
      prop: 'lupa',
      brazoD: kf(gp, [[6, 30], [16, 125]]),
      miradaX: 6,
      miradaY: -8,
    };
  }
  const fc = f - E;
  return {
    x: 830,
    y: 1470,
    mirando: -1,
    rot: 4 * Math.sin(fc * 1.3),
    cara: 'sorpresa',
    brazoD: 120 + 10 * Math.sin(fc * 0.9),
    brazoI: 120 + 10 * Math.cos(fc * 0.9),
    cabeza: -6,
    jet: 0.6,
  };
};

// ---------- 6. «Treinta veces más rápido que una bala» ----------

const Bala: React.FC<Ctx> = (c) => {
  const bx = kf(c.f, [[0, 40], [c.dur, 40 + 9 * c.dur]], lin);
  const pasadas = Array.from({length: 12}).map((_, i) => 4 + i * 13);
  return (
    <AbsoluteFill>
      <Espacio f={c.f} />
      <svg width={1080} height={1920} style={{position: 'absolute'}}>
        {Array.from({length: 30}).map((_, i) => {
          const x = ((rnd(i * 3) * 1400 - c.f * 40) % 1400 + 1400) % 1400 - 160;
          const y = 300 + rnd(i * 5) * 1500;
          return <line key={i} x1={x} y1={y} x2={x + 160} y2={y} stroke="white" strokeWidth={2} opacity={0.18} />;
        })}
        <line x1={0} y1={1030} x2={1080} y2={1030} stroke="white" strokeOpacity={0.12} strokeWidth={2} strokeDasharray="20 20" />
        <line x1={0} y1={1400} x2={1080} y2={1400} stroke="white" strokeOpacity={0.12} strokeWidth={2} strokeDasharray="20 20" />
        <defs>
          <linearGradient id="laton" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#ffe3a0" />
            <stop offset="0.5" stopColor="#c8902e" />
            <stop offset="1" stopColor="#7a5414" />
          </linearGradient>
        </defs>
        <g transform={`translate(${bx} 1000)`}>
          {[0, 1, 2].map((k) => (
            <line key={k} x1={-40 - k * 30} y1={14 + k * 12} x2={-110 - k * 30} y2={14 + k * 12} stroke="white" strokeOpacity={0.4} strokeWidth={3} />
          ))}
          <path d="M 0 0 L 110 0 Q 175 0 190 28 Q 175 56 110 56 L 0 56 Z" fill="url(#laton)" />
          <rect x={-14} y={-3} width={24} height={62} rx={4} fill="#8a6420" />
        </g>
      </svg>
      <Texto x={bx + 90} y={1064} t="BALA" s={40} />
      <Meteoros
        id="bl"
        lista={lluvia(c.f, pasadas, () => ({x: -500, y: 1330, ang: 0, vel: 270, len: 700, vida: 8, w: 16, col: '#ff8a2a'}))}
      />
      <Texto x={210} y={1240} t="METEORO" s={40} col="#ffb070" op={kf(c.f, [[4, 0], [10, 1]])} />
    </AbsoluteFill>
  );
};
const astroBala = ({f}: Ctx): Partial<Pose> => {
  const pasadas = Array.from({length: 12}).map((_, i) => 4 + i * 13);
  const agacha = Math.max(...pasadas.map((p) => bote(f, p - 2, 12)));
  return {
    x: 850,
    y: 1630 + 70 * agacha,
    rot: -10 * agacha,
    mirando: -1,
    cara: 'sorpresa',
    prop: 'bandera',
    brazoD: 150 + 18 * Math.sin(f / 3),
    brazoI: 30 + 60 * agacha,
  };
};

// ---------- 7. «Busca un sitio oscuro… veinte minutos… después de medianoche» ----------

const Noche: React.FC<Ctx> = (c) => {
  const D = c.m('deja');
  const O = c.m('ojos');
  const Mi = c.m('minutos');
  const MN = c.m('medianoche');
  const pan = kf(c.f, [[0, 0], [D, -1150]], Easing.inOut(Easing.quad));
  const brillo = kf(c.f, [[0, 0.2], [D, 0.35], [O, 0.35], [Mi + 20, 1.1]]);
  const via = kf(c.f, [[O, 0], [Mi + 20, 0.6]]);
  const spawns: number[] = [];
  for (let t = MN - 6; t < c.dur + 5; t += 8) spawns.push(t);
  return (
    <AbsoluteFill>
      <CieloNoche arriba="#020310" abajo="#0d1838" />
      <AbsoluteFill
        style={{
          opacity: via,
          background: 'linear-gradient(115deg, transparent 30%, rgba(190,170,255,0.22) 45%, rgba(255,240,220,0.32) 50%, rgba(190,170,255,0.22) 55%, transparent 70%)',
          filter: 'blur(30px)',
        }}
      />
      <Estrellas f={c.f} brillo={brillo} dx={pan * 0.1} n={320} seed={21} />
      <Meteoros id="nc" lista={lluvia(c.f, spawns, geoLluvia)} />
      {/* ciudad con contaminación lumínica: se queda atrás al caminar */}
      <svg width={2400} height={1920} style={{position: 'absolute', transform: `translateX(${pan}px)`}}>
        <defs>
          <radialGradient id="contam" cx="50%" cy="100%" r="70%">
            <stop offset="0" stopColor="#ff9a40" stopOpacity={0.55} />
            <stop offset="1" stopColor="#ff9a40" stopOpacity={0} />
          </radialGradient>
        </defs>
        <ellipse cx={450} cy={1640} rx={700} ry={600} fill="url(#contam)" />
        {Array.from({length: 11}).map((_, i) => {
          const w = 70 + rnd(i * 3) * 60;
          const h = 160 + rnd(i * 5) * 320;
          const x = 20 + i * 82;
          return (
            <g key={i}>
              <rect x={x} y={1680 - h} width={w} height={h + 40} fill="#0a0c18" />
              {Array.from({length: Math.floor(h / 40)}).map((_, j) =>
                [0, 1].map((k) => (rnd(i * 31 + j * 7 + k) > 0.35 ? <rect key={`${j}${k}`} x={x + 14 + k * (w / 2)} y={1700 - h + j * 40} width={14} height={18} fill="#ffd37a" opacity={0.85} /> : null)),
              )}
            </g>
          );
        })}
      </svg>
      <svg width={1080} height={1920} style={{position: 'absolute'}}>
        <path d={`M0 1740 ${Array.from({length: 13}).map((_, i) => `L ${i * 90} ${1720 + 24 * Math.sin((i * 90 - pan) / 170)}`).join(' ')} L1080 1920 L0 1920 Z`} fill="#04050b" />
      </svg>
      {/* reloj: medianoche */}
      <div
        style={{
          position: 'absolute',
          top: 300,
          width: '100%',
          textAlign: 'center',
          opacity: kf(c.f, [[MN - 2, 0], [MN + 6, 1]]),
          transform: `scale(${kf(c.f, [[MN - 2, 0.6], [MN + 8, 1]], Easing.out(Easing.back(2)))})`,
        }}
      >
        <span style={{fontFamily: FUENTE, fontWeight: 900, fontSize: 72, color: '#10112a', background: AMARILLO, padding: '8px 34px', borderRadius: 40}}>00:00</span>
      </div>
    </AbsoluteFill>
  );
};
const astroNoche = ({f, m}: Ctx): Partial<Pose> => {
  const D = m('deja');
  const O = m('ojos');
  const Mi = m('minutos');
  const MA = m('mira');
  const MN = m('medianoche');
  const camina = f < D;
  return {
    x: kf(f, [[0, 330], [D, 420]]),
    y: (camina ? 1500 - Math.abs(Math.sin(f * 0.35)) * 10 : 0) + (camina ? 0 : kf(f, [[D, 1500], [D + 10, 1545]])),
    paso: camina ? f * 0.35 : NaN,
    sentado: kf(f, [[D - 2, 0], [D + 10, 1]]),
    cara: f >= O && f < Mi ? 'cerrados' : f >= MN + 15 ? 'guino' : f >= Mi ? 'sorpresa' : 'neutral',
    brazoD: kf(f, [[MA - 4, 15], [MA + 6, 160]]),
    brazoI: camina ? 15 : 35,
    cabeza: kf(f, [[MA - 4, 0], [MA + 6, 9]]),
    miradaX: kf(f, [[MA - 4, 0], [MA + 6, 7]]),
    miradaY: kf(f, [[MA - 4, 0], [MA + 6, -10]]),
  };
};

// ---------- 8. «Síguenos para más viajes por el universo» ----------

const Despedida: React.FC<Ctx> = (c) => (
  <AbsoluteFill>
    <Espacio f={c.f} />
    <svg width={1080} height={1920} style={{position: 'absolute'}}>
      {Array.from({length: 150}).map((_, i) => {
        const a = rnd(i * 3) * Math.PI * 2;
        const d = (rnd(i * 7) * 1100 + c.f * 14) % 1100;
        const l = d * 0.22;
        const x = 540 + Math.cos(a) * d;
        const y = 820 + Math.sin(a) * d;
        return <line key={i} x1={x} y1={y} x2={x + Math.cos(a) * l} y2={y + Math.sin(a) * l} stroke="white" strokeWidth={1.5 + d / 500} opacity={Math.min(1, d / 600)} />;
      })}
    </svg>
  </AbsoluteFill>
);
const astroDespedida = ({f}: Ctx): Partial<Pose> => {
  const L = 54;
  const p = Math.min(1, f / L);
  const a = Math.PI * 0.9 + Easing.inOut(Easing.cubic)(p) * Math.PI * 2;
  const enLazo = f < L;
  return {
    x: enLazo ? 540 + 280 * Math.cos(a) : 540,
    y: enLazo ? 1360 + 220 * Math.sin(a) : kf(f, [[L, 1360 + 220 * Math.sin(Math.PI * 2.9)], [L + 14, 1530]], Easing.out(Easing.back(1.4))),
    rot: enLazo ? Math.sin(a) * 25 : 0,
    jet: kf(f, [[0, 1], [L, 1], [L + 10, 0]]),
    cara: 'feliz',
    brazoD: enLazo ? 60 : 140 + 22 * Math.sin(f / 4),
    brazoI: enLazo ? 60 : 20,
  };
};

export const ESCENAS: Record<string, EscenaAnim> = {
  lluvia: {Fondo: Lluvia, astro: astroLluvia},
  geminis: {Fondo: Geminis, astro: astroGeminis},
  cometa: {Fondo: Cometa, astro: astroCometa},
  faeton: {Fondo: Faeton, astro: astroFaeton},
  tierra: {Fondo: Tierra, astro: astroTierra},
  bala: {Fondo: Bala, astro: astroBala},
  noche: {Fondo: Noche, astro: astroNoche},
  despedida: {Fondo: Despedida, astro: astroDespedida},
};
