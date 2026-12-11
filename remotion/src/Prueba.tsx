import {AbsoluteFill, interpolate, random, spring, useCurrentFrame, useVideoConfig} from 'remotion';

const STARS = new Array(300).fill(0).map((_, i) => ({
  x: random(`x${i}`) * 1080,
  y: random(`y${i}`) * 1920,
  r: 1 + random(`r${i}`) * 3,
  z: 0.3 + random(`z${i}`) * 0.7,
}));

export const Prueba: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const scale = spring({frame, fps, config: {damping: 200}});
  const planetX = interpolate(frame, [0, 150], [620, 460]);
  return (
    <AbsoluteFill style={{background: 'radial-gradient(circle at 50% 40%, #1a1440, #000 70%)'}}>
      {STARS.map((s, i) => (
        <div
          key={i}
          style={{
            position: 'absolute',
            left: (s.x - frame * 2 * s.z + 1080) % 1080,
            top: s.y,
            width: s.r,
            height: s.r,
            borderRadius: '50%',
            background: 'white',
            opacity: 0.5 + 0.5 * Math.sin(frame / 8 + i),
          }}
        />
      ))}
      <div
        style={{
          position: 'absolute',
          left: planetX - 260,
          top: 700,
          width: 520,
          height: 520,
          borderRadius: '50%',
          transform: `scale(${scale})`,
          background:
            'repeating-linear-gradient(170deg, #c9925c 0 40px, #f0dcb8 40px 80px, #a8693d 80px 110px), #c9925c',
          boxShadow: 'inset -120px -60px 140px rgba(0,0,0,0.85), 0 0 80px rgba(255,190,120,0.25)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          width: '100%',
          top: 1400,
          textAlign: 'center',
          color: 'white',
          fontFamily: 'Inter, sans-serif',
          fontWeight: 800,
          fontSize: 90,
          opacity: interpolate(frame, [20, 40], [0, 1], {extrapolateRight: 'clamp'}),
        }}
      >
        Órbita <span style={{color: '#FFD500'}}>Curiosa</span>
      </div>
    </AbsoluteFill>
  );
};
