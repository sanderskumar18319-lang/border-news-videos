import React from 'react';
import {
  AbsoluteFill, Audio, Img, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig, Easing,
} from 'remotion';
import data from './data.json';
import {C, FONT} from './theme';
import {MapPanel, canMap} from './MapPanel';

const D: any = data;
const FPS = 30;
const f = (s: number) => Math.round(s * FPS);
const img = (name?: string | null) => (name ? staticFile('img/' + name) : null);
const blur = (name?: string | null) => (name ? staticFile('img/' + name.replace('.jpg', '_b.jpg')) : null);

// ---------- shared pieces ----------
const Logo: React.FC<{scale?: number}> = ({scale = 1}) => (
  <div style={{display: 'flex', alignItems: 'center', transform: `scale(${scale})`, transformOrigin: 'left center', fontFamily: FONT}}>
    <div style={{background: C.red, color: C.white, fontWeight: 800, fontSize: 40, padding: '2px 16px', letterSpacing: 2}}>BORDER</div>
    <div style={{background: C.white, color: C.red, fontWeight: 800, fontSize: 40, padding: '2px 16px', letterSpacing: 2}}>NEWS</div>
  </div>
);

const Pin: React.FC<{size?: number}> = ({size = 30}) => (
  <svg width={size} height={size} viewBox="0 0 24 24"><path d="M12 2C8 2 5 5 5 9c0 5 7 13 7 13s7-8 7-13c0-4-3-7-7-7zm0 9.5a2.5 2.5 0 110-5 2.5 2.5 0 010 5z" fill={C.yellow} /></svg>
);

const Bg: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{background: `radial-gradient(ellipse at 50% 40%, ${C.navy2} 0%, ${C.navy} 70%)`}}>
      <AbsoluteFill style={{opacity: 0.18, transform: `translateX(${-(frame % 900) / 30}px)`}}>
        <MapPanel countries={[]} w={1920 * 1.1} h={1080} local={200} />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// photo contained over its own blurred fill, slow ken-burns
const Photo: React.FC<{file: string; local: number; dur: number; dir?: number}> = ({file, local, dur, dir = 1}) => {
  const s = interpolate(local, [0, dur], [1.0, 1.12]);
  const x = interpolate(local, [0, dur], [-15 * dir, 15 * dir]);
  return (
    <AbsoluteFill style={{overflow: 'hidden'}}>
      <Img src={blur(file)!} style={{position: 'absolute', width: '110%', height: '110%', left: '-5%', top: '-5%', objectFit: 'cover'}} />
      <Img src={img(file)!} style={{position: 'absolute', width: '100%', height: '100%', objectFit: 'contain', transform: `scale(${s}) translateX(${x}px)`}} />
    </AbsoluteFill>
  );
};

const Frame: React.FC<{x: number; y: number; w: number; h: number; children: React.ReactNode; strip?: boolean}> = ({x, y, w, h, children, strip = true}) => (
  <div style={{position: 'absolute', left: x, top: y, width: w, height: h, border: `6px solid ${C.white}`, boxShadow: '0 20px 50px rgba(0,0,0,.6)', overflow: 'hidden', background: '#000'}}>
    {children}
    {strip && <div style={{position: 'absolute', left: 0, right: 0, bottom: 0, height: 10, background: C.red}} />}
  </div>
);

// ---------- opening: silent film-like montage of the day's pictures ----------
const Montage: React.FC = () => {
  const frame = useCurrentFrame();
  const pics: string[] = D.items.map((i: any) => i.photoFile || i.leaderFile).filter(Boolean);
  const per = Math.max(4, Math.floor(f(D.montage) / Math.min(pics.length, 14)));
  const idx = Math.min(Math.floor(frame / per), pics.length - 1);
  const local = frame % per;
  const flash = interpolate(local, [0, 2], [0.5, 0], {extrapolateRight: 'clamp'});
  return (
    <AbsoluteFill style={{background: '#000'}}>
      <AbsoluteFill style={{transform: `scale(${1.08 + local * 0.006})`, filter: 'contrast(1.1) saturate(0.85)'}}>
        <Img src={img(pics[idx])!} style={{width: '100%', height: '100%', objectFit: 'cover'}} />
      </AbsoluteFill>
      <AbsoluteFill style={{background: 'radial-gradient(ellipse at center, transparent 45%, rgba(0,0,0,.75) 100%)'}} />
      <AbsoluteFill style={{background: '#fff', opacity: flash}} />
      {/* cinematic letterbox */}
      <div style={{position: 'absolute', top: 0, left: 0, right: 0, height: 110, background: '#000'}} />
      <div style={{position: 'absolute', bottom: 0, left: 0, right: 0, height: 110, background: '#000'}} />
    </AbsoluteFill>
  );
};

// ---------- intro: logo slam + map zoom + headline + breaking banner ----------
const Intro: React.FC<{dur: number}> = ({dur}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const slam = spring({frame, fps, config: {damping: 9, stiffness: 160}});
  const title = spring({frame: frame - 10, fps, config: {damping: 14}});
  const banner = interpolate(frame, [18, 30], [-1300, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)});
  const cards = D.items.slice(0, 3).map((i: any) => i.photoFile).filter(Boolean);
  return (
    <AbsoluteFill style={{fontFamily: FONT}}>
      <AbsoluteFill style={{transform: `scale(${interpolate(frame, [0, dur], [1.25, 1])})`, opacity: 0.55}}>
        <MapPanel countries={D.items.slice(0, 6).flatMap((i: any) => i.countries || []).filter((c: string, k: number, a: string[]) => a.indexOf(c) === k && canMap([c]))} w={1920} h={1080} local={frame} />
      </AbsoluteFill>
      <div style={{position: 'absolute', left: 110, top: 150, transform: `scale(${2.6 - slam * 1.4})`, transformOrigin: 'left top', opacity: Math.min(1, slam * 2)}}>
        <Logo scale={1} />
      </div>
      <div style={{position: 'absolute', left: 110, top: 330, opacity: title, transform: `translateY(${(1 - title) * 40}px)`}}>
        <div style={{color: C.white, fontSize: 118, fontWeight: 800, lineHeight: 1.05, textShadow: '0 6px 30px rgba(0,0,0,.8)'}}>दुनिया की<br /><span style={{color: C.yellow}}>20 बड़ी ख़बरें</span></div>
        <div style={{display: 'inline-block', marginTop: 26, background: C.yellow, color: '#111', fontWeight: 800, fontSize: 44, padding: '4px 22px'}}>{D.date_hi}</div>
      </div>
      <div style={{position: 'absolute', left: 0, top: 860, transform: `translateX(${banner}px)`, display: 'flex', alignItems: 'center'}}>
        <div style={{background: C.red, color: C.white, fontWeight: 800, fontSize: 46, padding: '10px 34px 10px 110px', letterSpacing: 3}}>BREAKING</div>
        <div style={{background: C.white, color: '#111', fontWeight: 700, fontSize: 40, padding: '13px 30px'}}>{D.items[0]?.ticker}</div>
      </div>
      {cards.map((c: string, k: number) => {
        const s = spring({frame: frame - 14 - k * 6, fps, config: {damping: 12}});
        return (
          <div key={k} style={{position: 'absolute', left: 1180 + k * 120, top: 170 + k * 170, width: 560, height: 340, border: `6px solid ${C.white}`, transform: `rotate(${[-6, 4, -3][k]}deg) scale(${s})`, boxShadow: '0 20px 60px rgba(0,0,0,.7)', overflow: 'hidden'}}>
            <Img src={img(c)!} style={{width: '100%', height: '100%', objectFit: 'cover'}} />
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

// ---------- persistent chrome: top bar + English ticker ----------
const Chrome: React.FC = () => {
  const frame = useCurrentFrame();
  const text = D.items.map((i: any) => i.ticker.toUpperCase()).join('   ●   ');
  const x = -((frame * 4) % (text.length * 19 + 1920));
  return (
    <AbsoluteFill style={{fontFamily: FONT}}>
      <div style={{position: 'absolute', left: 40, top: 26}}><Logo scale={0.85} /></div>
      <div style={{position: 'absolute', right: 40, top: 26, display: 'flex', gap: 14, alignItems: 'center'}}>
        <div style={{background: C.yellow, color: '#111', fontWeight: 800, fontSize: 30, padding: '2px 16px'}}>दुनिया</div>
        <div style={{color: C.white, fontWeight: 700, fontSize: 30, letterSpacing: 2}}>{D.date_en}</div>
      </div>
      <div style={{position: 'absolute', left: 0, right: 0, bottom: 0, height: 64, background: '#0b1226', borderTop: `4px solid ${C.red}`, overflow: 'hidden'}}>
        <div style={{position: 'absolute', left: 260 + x + 1920, top: 8, whiteSpace: 'nowrap', color: C.white, fontWeight: 600, fontSize: 32, letterSpacing: 1}}>{text}</div>
        <div style={{position: 'absolute', left: 0, top: 0, bottom: 0, width: 240, background: C.yellow, color: '#111', fontWeight: 800, fontSize: 32, display: 'flex', alignItems: 'center', justifyContent: 'center'}}>TOP NEWS</div>
      </div>
    </AbsoluteFill>
  );
};

// ---------- one news item: half map (+ leader), half photo ----------
const Item: React.FC<{it: any; dur: number}> = ({it, dur}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const enter = spring({frame, fps, config: {damping: 16}});
  const head = spring({frame: frame - 8, fps, config: {damping: 15}});
  const hasMap = canMap(it.countries);
  const photo = it.photoFile || it.leaderFile;
  const leaderOnMap = it.leaderFile && it.photoFile;
  // mid-scene cut so the picture changes every few seconds
  const cut = dur > f(6) ? Math.floor(dur / 2) : dur + 1;
  const seg = frame < cut ? 0 : 1;
  const segLocal = seg === 0 ? frame : frame - cut;
  const flash = seg === 1 ? interpolate(segLocal, [0, 4], [0.6, 0], {extrapolateRight: 'clamp'}) : 0;
  // red + yellow wipe at item start
  const wipeR = interpolate(frame, [0, 9], [0, 2200], {extrapolateRight: 'clamp', easing: Easing.inOut(Easing.cubic)});
  const wipeY = interpolate(frame, [3, 13], [0, 2200], {extrapolateRight: 'clamp', easing: Easing.inOut(Easing.cubic)});

  return (
    <AbsoluteFill style={{fontFamily: FONT}}>
      {/* item header */}
      <div style={{position: 'absolute', left: 40, top: 112, display: 'flex', alignItems: 'center', gap: 18, opacity: enter}}>
        <div style={{width: 66, height: 66, borderRadius: 33, background: C.red, border: `4px solid ${C.yellow}`, color: C.white, fontWeight: 800, fontSize: 36, display: 'flex', alignItems: 'center', justifyContent: 'center'}}>{it.n}</div>
        <Pin size={34} />
        <div style={{color: C.yellow, fontWeight: 800, fontSize: 40}}>{it.place}</div>
        <div style={{color: '#9fb3d9', fontWeight: 600, fontSize: 30, marginLeft: 8}}>दुनिया • {it.n}/20</div>
      </div>

      {/* left: map with leader photo, or place card */}
      <Frame x={40} y={196} w={900} h={620}>
        {hasMap ? (
          <MapPanel countries={it.countries} w={888} h={608} local={frame} />
        ) : (
          <AbsoluteFill>
            {photo && <Photo file={photo} local={frame} dur={dur} dir={-1} />}
            <AbsoluteFill style={{background: 'rgba(5,10,24,.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column'}}>
              <Pin size={90} />
              <div style={{color: C.white, fontSize: 80, fontWeight: 800, textShadow: '0 4px 20px #000'}}>{it.place}</div>
            </AbsoluteFill>
          </AbsoluteFill>
        )}
        {leaderOnMap && hasMap && (
          <div style={{position: 'absolute', left: 24, bottom: 34, width: 280, height: 350, border: `5px solid ${C.white}`, overflow: 'hidden', boxShadow: '0 10px 40px rgba(0,0,0,.8)', transform: `translateY(${(1 - head) * 420}px)`}}>
            <Img src={img(it.leaderFile)!} style={{width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center 20%'}} />
            {it.leader_name && <div style={{position: 'absolute', left: 0, right: 0, bottom: 0, background: C.red, color: C.white, fontWeight: 700, fontSize: 24, padding: '4px 10px', lineHeight: 1.2}}>{it.leader_name}</div>}
          </div>
        )}
      </Frame>

      {/* right: news photo (second half shows leader full if available) */}
      <Frame x={980} y={196} w={900} h={620}>
        {photo && (seg === 0 || !it.leaderFile || !it.photoFile
          ? <Photo file={photo} local={segLocal} dur={dur} />
          : <Photo file={it.leaderFile} local={segLocal} dur={dur} dir={-1} />)}
        {!photo && <AbsoluteFill style={{background: C.navy2}} />}
        <AbsoluteFill style={{background: '#fff', opacity: flash}} />
      </Frame>

      {/* headline lower third */}
      <div style={{position: 'absolute', left: 40, right: 40, top: 850, height: 110, display: 'flex', transform: `translateX(${(1 - head) * -1900}px)`}}>
        <div style={{width: 16, background: C.yellow}} />
        <div style={{flex: 1, background: C.red, color: C.white, fontWeight: 800, fontSize: 64, display: 'flex', alignItems: 'center', padding: '0 30px', boxShadow: '0 10px 30px rgba(0,0,0,.5)'}}>{it.headline}</div>
      </div>

      {/* wipe transition */}
      {frame < 14 && (
        <>
          <div style={{position: 'absolute', top: 0, bottom: 0, left: -300 + wipeY, width: 300, background: C.yellow, transform: 'skewX(-12deg)'}} />
          <div style={{position: 'absolute', top: 0, bottom: 0, left: -2200 + wipeR, width: 2200, background: C.red, transform: 'skewX(-12deg)', opacity: frame < 9 ? 1 : 0}} />
        </>
      )}
    </AbsoluteFill>
  );
};

// ---------- one news item (11 Dec 2026 layout): big number on top, one big image box, slow zoom-in ----------
const ZoomPhoto: React.FC<{file: string; local: number; dur: number; pos?: string}> = ({file, local, dur, pos = 'center'}) => {
  const s = interpolate(local, [0, dur], [1.0, 1.18], {extrapolateRight: 'clamp'});
  return (
    <AbsoluteFill style={{overflow: 'hidden'}}>
      <Img src={blur(file)!} style={{position: 'absolute', width: '110%', height: '110%', left: '-5%', top: '-5%', objectFit: 'cover'}} />
      <Img src={img(file)!} style={{position: 'absolute', width: '100%', height: '100%', objectFit: 'cover', objectPosition: pos, transform: `scale(${s})`}} />
    </AbsoluteFill>
  );
};

const ItemBox: React.FC<{it: any; dur: number}> = ({it, dur}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const enter = spring({frame, fps, config: {damping: 14}});
  const pics: {file: string; leader: boolean}[] = [];
  if (it.photoFile) pics.push({file: it.photoFile, leader: false});
  if (it.leaderFile) pics.push({file: it.leaderFile, leader: true});
  const cut = pics.length > 1 && dur > f(6) ? Math.floor(dur / 2) : dur + 1;
  const seg = frame < cut ? 0 : Math.min(1, pics.length - 1);
  const segLocal = seg === 0 ? frame : frame - cut;
  const segDur = seg === 0 ? Math.min(cut, dur) : dur - cut;
  const cur = pics[seg];
  const flash = seg === 1 ? interpolate(segLocal, [0, 4], [0.6, 0], {extrapolateRight: 'clamp'}) : 0;
  const wipeR = interpolate(frame, [0, 9], [0, 2200], {extrapolateRight: 'clamp', easing: Easing.inOut(Easing.cubic)});
  const wipeY = interpolate(frame, [3, 13], [0, 2200], {extrapolateRight: 'clamp', easing: Easing.inOut(Easing.cubic)});
  return (
    <AbsoluteFill style={{fontFamily: FONT}}>
      {/* big news number on top */}
      <div style={{position: 'absolute', left: 0, right: 0, top: 96, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 22, transform: `scale(${0.6 + 0.4 * enter})`, opacity: enter}}>
        <div style={{width: 92, height: 92, borderRadius: 46, background: C.red, border: `5px solid ${C.yellow}`, color: C.white, fontWeight: 800, fontSize: 52, display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 8px 24px rgba(0,0,0,.6)'}}>{it.n}</div>
        <div style={{color: C.yellow, fontWeight: 800, fontSize: 44}}>/ 20</div>
      </div>
      {/* one square picture box (photo fills it, no empty sides) */}
      <Frame x={572} y={206} w={776} h={776}>
        {cur ? <ZoomPhoto file={cur.file} local={segLocal} dur={segDur} pos={cur.leader ? 'center 25%' : 'center'} /> : <AbsoluteFill style={{background: C.navy2}} />}
        {cur && cur.leader && it.leader_name && (
          <div style={{position: 'absolute', left: 30, bottom: 34, background: C.red, color: C.white, fontWeight: 700, fontSize: 40, padding: '6px 22px', borderLeft: `10px solid ${C.yellow}`}}>{it.leader_name}</div>
        )}
        <AbsoluteFill style={{background: '#fff', opacity: flash}} />
      </Frame>
      {frame < 14 && (
        <>
          <div style={{position: 'absolute', top: 0, bottom: 0, left: -300 + wipeY, width: 300, background: C.yellow, transform: 'skewX(-12deg)'}} />
          <div style={{position: 'absolute', top: 0, bottom: 0, left: -2200 + wipeR, width: 2200, background: C.red, transform: 'skewX(-12deg)', opacity: frame < 9 ? 1 : 0}} />
        </>
      )}
    </AbsoluteFill>
  );
};

// ---------- outro: follow CTA ----------
const Outro: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const s = spring({frame, fps, config: {damping: 12}});
  const pulse = 1 + 0.05 * Math.sin(frame / 5);
  return (
    <AbsoluteFill style={{fontFamily: FONT, alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 40}}>
      <div style={{transform: `scale(${1.8 * s})`}}><Logo /></div>
      <div style={{color: C.white, fontSize: 70, fontWeight: 800, marginTop: 50, opacity: s}}>ऐसी ही बड़ी ख़बरों के लिए</div>
      <div style={{transform: `scale(${pulse})`, background: C.red, color: C.white, fontSize: 60, fontWeight: 800, padding: '14px 50px', borderRadius: 60, border: `5px solid ${C.yellow}`, display: 'flex', alignItems: 'center', gap: 20}}>
        <svg width="54" height="54" viewBox="0 0 24 24"><path d="M12 22a2.5 2.5 0 002.5-2.5h-5A2.5 2.5 0 0012 22zm7-6V11c0-3.1-1.6-5.6-4.5-6.3V4a2.5 2.5 0 00-5 0v.7C6.6 5.4 5 7.9 5 11v5l-2 2v1h18v-1l-2-2z" fill={C.yellow} /></svg>
        बॉर्डर न्यूज़ को फ़ॉलो करें
      </div>
    </AbsoluteFill>
  );
};

export const Duniya: React.FC = () => {
  const items = D.items;
  const firstStart = f(items[0].start) - 8;
  const outroStart = f(D.outroStart) - 8;
  const total = f(D.total);
  return (
    <AbsoluteFill style={{background: C.navy}}>
      <Bg />
      <Audio src={staticFile('voice.m4a')} />
      {/* original synthesized news sting under the photo montage (pipeline/make_sfx.py) */}
      {D.montage > 0 && (
        <Sequence durationInFrames={f(D.montage + 0.9)}><Audio src={staticFile('intro_sfx.wav')} volume={0.8} /></Sequence>
      )}
      <Sequence durationInFrames={f(D.montage)}><Montage /></Sequence>
      <Sequence from={f(D.montage)} durationInFrames={firstStart - f(D.montage)}><Intro dur={firstStart - f(D.montage)} /></Sequence>
      {items.map((it: any, k: number) => {
        const from = f(it.start) - 8;
        const to = k + 1 < items.length ? f(items[k + 1].start) - 8 : outroStart;
        return (
          <Sequence key={k} from={from} durationInFrames={to - from}>
            <ItemBox it={it} dur={to - from} />
          </Sequence>
        );
      })}
      <Sequence from={firstStart} durationInFrames={outroStart - firstStart}><Chrome /></Sequence>
      <Sequence from={outroStart} durationInFrames={total - outroStart}><Outro /></Sequence>
    </AbsoluteFill>
  );
};
