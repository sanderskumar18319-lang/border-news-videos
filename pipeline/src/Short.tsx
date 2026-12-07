import React from 'react';
import {AbsoluteFill, Audio, Img, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig, Easing} from 'remotion';
import short from './short.json';
import {C, FONT} from './theme';
import {MapPanel, canMap} from './MapPanel';

const S: any = short;
const FPS = 30;
const f = (s: number) => Math.round(s * FPS);
const img = (n?: string | null) => (n ? staticFile('img/' + n) : '');
const blur = (n?: string | null) => (n ? staticFile('img/' + n.replace('.jpg', '_b.jpg')) : '');

const Logo: React.FC<{size?: number}> = ({size = 46}) => (
  <div style={{display: 'flex', fontFamily: FONT, fontWeight: 800, fontSize: size, letterSpacing: 2}}>
    <div style={{background: C.red, color: C.white, padding: '2px 18px'}}>BORDER</div>
    <div style={{background: C.white, color: C.red, padding: '2px 18px'}}>NEWS</div>
  </div>
);

const Photo: React.FC<{file: string; local: number; dur: number; dir?: number}> = ({file, local, dur, dir = 1}) => {
  const s = interpolate(local, [0, Math.max(dur, 1)], [1.04, 1.18]);
  const x = interpolate(local, [0, Math.max(dur, 1)], [-20 * dir, 20 * dir]);
  return (
    <AbsoluteFill style={{overflow: 'hidden'}}>
      <Img src={blur(file)} style={{position: 'absolute', width: '115%', height: '115%', left: '-7%', top: '-7%', objectFit: 'cover'}} />
      <Img src={img(file)} style={{position: 'absolute', width: '100%', height: '100%', objectFit: 'contain', transform: `scale(${s}) translateX(${x}px)`}} />
    </AbsoluteFill>
  );
};

const Box: React.FC<{y: number; h: number; children: React.ReactNode}> = ({y, h, children}) => (
  <div style={{position: 'absolute', left: 50, top: y, width: 980, height: h, border: `6px solid ${C.white}`, overflow: 'hidden', background: '#000', boxShadow: '0 20px 60px rgba(0,0,0,.6)'}}>
    {children}
    <div style={{position: 'absolute', left: 0, right: 0, bottom: 0, height: 10, background: C.red}} />
  </div>
);

const Scene: React.FC<{l: any; dur: number; idx: number}> = ({l, dur, idx}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const pop = spring({frame, fps, config: {damping: 13}});
  const lab = spring({frame: frame - 4, fps, config: {damping: 14}});
  const wipe = interpolate(frame, [0, 8], [0, 1300], {extrapolateRight: 'clamp', easing: Easing.inOut(Easing.cubic)});
  const wipeY = interpolate(frame, [2, 11], [0, 1300], {extrapolateRight: 'clamp', easing: Easing.inOut(Easing.cubic)});
  const photo = l.photoFile || l.leaderFile;
  const map = canMap(l.countries);
  if (l.cta) {
    const pulse = 1 + 0.05 * Math.sin(frame / 5);
    return (
      <AbsoluteFill style={{fontFamily: FONT, alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 50}}>
        {photo && <AbsoluteFill style={{opacity: 0.25}}><Photo file={photo} local={frame} dur={dur} /></AbsoluteFill>}
        <div style={{transform: `scale(${1.6 * pop})`}}><Logo /></div>
        <div style={{color: C.white, fontSize: 70, fontWeight: 800, textAlign: 'center', lineHeight: 1.15, marginTop: 40, opacity: pop}}>FULL 20 WORLD NEWS<br /><span style={{color: C.yellow}}>ON OUR CHANNEL</span></div>
        <div style={{transform: `scale(${pulse})`, background: C.red, color: C.white, fontSize: 64, fontWeight: 800, padding: '16px 56px', borderRadius: 70, border: `5px solid ${C.yellow}`, display: 'flex', alignItems: 'center', gap: 18}}><svg width="56" height="56" viewBox="0 0 24 24"><path d="M12 22a2.5 2.5 0 002.5-2.5h-5A2.5 2.5 0 0012 22zm7-6V11c0-3.1-1.6-5.6-4.5-6.3V4a2.5 2.5 0 00-5 0v.7C6.6 5.4 5 7.9 5 11v5l-2 2v1h18v-1l-2-2z" fill="#ffd400" /></svg>FOLLOW</div>
      </AbsoluteFill>
    );
  }
  return (
    <AbsoluteFill style={{fontFamily: FONT}}>
      <Box y={190} h={720}>
        {photo ? <Photo file={photo} local={frame} dur={dur} dir={idx % 2 ? -1 : 1} /> : <AbsoluteFill style={{background: C.navy2}} />}
      </Box>
      {/* English on-screen text */}
      <div style={{position: 'absolute', left: 50, width: 980, top: 945, display: 'flex', transform: `translateX(${(1 - lab) * -1200}px)`}}>
        <div style={{width: 18, background: C.yellow}} />
        <div style={{flex: 1, background: C.red, color: C.white, fontWeight: 800, fontSize: 62, lineHeight: 1.12, padding: '18px 28px', boxShadow: '0 12px 30px rgba(0,0,0,.5)'}}>{l.label}</div>
      </div>
      <Box y={1180} h={470}>
        {map ? <MapPanel countries={l.countries} w={968} h={458} local={frame} /> : photo && <Photo file={photo} local={frame} dur={dur} dir={-1} />}
        {l.leaderFile && l.photoFile && (
          <div style={{position: 'absolute', left: 22, top: 22, width: 250, height: 310, border: `5px solid ${C.white}`, overflow: 'hidden', boxShadow: '0 10px 40px rgba(0,0,0,.8)', transform: `scale(${pop})`, transformOrigin: 'left top'}}>
            <Img src={img(l.leaderFile)} style={{width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center 20%'}} />
            {l.leader_name && <div style={{position: 'absolute', left: 0, right: 0, bottom: 0, background: C.red, color: C.white, fontWeight: 700, fontSize: 24, padding: '3px 10px'}}>{l.leader_name}</div>}
          </div>
        )}
      </Box>
      {frame < 12 && (
        <>
          <div style={{position: 'absolute', top: 0, bottom: 0, left: -260 + wipeY, width: 260, background: C.yellow, transform: 'skewX(-10deg)'}} />
          {frame < 8 && <div style={{position: 'absolute', top: 0, bottom: 0, left: -1300 + wipe, width: 1300, background: C.red, transform: 'skewX(-10deg)'}} />}
        </>
      )}
    </AbsoluteFill>
  );
};

export const Short: React.FC = () => {
  const frame = useCurrentFrame();
  const lines = S.lines;
  const total = f(S.total);
  return (
    <AbsoluteFill style={{background: `radial-gradient(ellipse at 50% 35%, ${C.navy2} 0%, ${C.navy} 70%)`}}>
      <AbsoluteFill style={{opacity: 0.15}}><MapPanel countries={[]} w={1080} h={1920} local={200} /></AbsoluteFill>
      <Audio src={staticFile('voice.m4a')} />
      {lines.map((l: any, k: number) => {
        const from = k === 0 ? 0 : f(l.start) - 6;
        const to = k + 1 < lines.length ? f(lines[k + 1].start) - 6 : total;
        return <Sequence key={k} from={from} durationInFrames={to - from}><Scene l={l} dur={to - from} idx={k} /></Sequence>;
      })}
      {/* persistent top bar */}
      <div style={{position: 'absolute', left: 50, top: 70, display: 'flex', alignItems: 'center', gap: 20, fontFamily: FONT}}>
        <Logo size={42} />
        <div style={{background: C.yellow, color: '#111', fontWeight: 800, fontSize: 32, padding: '4px 16px'}}>WORLD</div>
        <div style={{color: C.white, fontWeight: 700, fontSize: 30, letterSpacing: 2}}>{S.date_en}</div>
      </div>
      {frame < 4 && <AbsoluteFill style={{background: '#fff', opacity: 0.6 - frame * 0.15}} />}
    </AbsoluteFill>
  );
};
