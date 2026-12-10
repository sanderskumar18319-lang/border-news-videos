import React, {useMemo} from 'react';
import {AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, Easing, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {geoMercator, geoPath, geoArea, geoTransform} from 'd3-geo';
import '@fontsource/noto-serif-devanagari/600.css';
import '@fontsource/noto-serif-devanagari/800.css';
import world from './world_ind.json';
import H from './history.json';

// Kings-and-Generals-style continuous map: one map, camera glides between scenes.
const D: any = H;
const FPS = 30;
const W = 1920, HT = 1080;
const SERIF = '"Noto Serif Devanagari", Mukta, serif';
const SANS = 'Mukta, sans-serif';
const S0 = W / (2 * Math.PI); // world is W px wide at zoom 1
const P0 = geoMercator().scale(S0).translate([0, 0]);
const gp = geoPath(P0);
const proj = (ll: number[]) => P0(ll as [number, number]) as [number, number];

const COL = {
  sea: '#16343a', seaDeep: '#0e2529', land: '#5b5446', border: '#2b2a24',
  IND: '#3f5f86', PAK: '#5c7a45', EPAK: '#6f8f4e', BGD: '#2f7d5b', USSR: '#8a3b36', USA: '#3a5a8a', CHN: '#9a7a3a',
  red: '#a8232a', gold: '#d9b45a', cream: '#efe4c8', ink: '#1d1a14', blue: '#2d5d9a',
};
const USSR = ['RUS', 'UKR', 'BLR', 'KAZ', 'UZB', 'TKM', 'KGZ', 'TJK', 'AZE', 'ARM', 'GEO', 'MDA', 'LTU', 'LVA', 'EST'];

const countryFill = (a3: string, mode: any): string => {
  if (a3 === 'IND') return COL.IND;
  if (a3 === 'PAK') return COL.PAK;
  if (a3 === 'BGD') return mode.bangladesh ? COL.BGD : COL.EPAK;
  if (mode.ussr && USSR.includes(a3)) return COL.USSR;
  if (mode.usa && a3 === 'USA') return COL.USA;
  if (mode.china && a3 === 'CHN') return COL.CHN;
  return COL.land;
};

const ease = Easing.inOut(Easing.cubic);

// ---------- camera: glide from previous scene camera to this one ----------
function cameraAt(t: number) {
  const sc = D.scenes;
  let k = 0;
  while (k + 1 < sc.length && sc[k + 1].start <= t) k++;
  const cur = sc[k], prev = sc[Math.max(0, k - 1)];
  const glide = Math.min(2.2, Math.max(1.0, (cur.dur || 4) * 0.35));
  const p = k === 0 ? 1 : ease(Math.min(1, Math.max(0, (t - cur.start) / glide)));
  const a = prev.cam, b = cur.cam;
  // zoom in log space so it feels even
  const z = Math.exp(Math.log(a.zoom) + (Math.log(b.zoom) - Math.log(a.zoom)) * p);
  const lon = a.lon + (b.lon - a.lon) * p, lat = a.lat + (b.lat - a.lat) * p;
  // slow drift inside the scene
  const local = Math.max(0, t - cur.start - glide);
  const drift = 1 + Math.min(local, 30) * 0.004;
  return {k, lon, lat, z: z * drift, local: t - cur.start};
}

// pseudo-3D: tilt the map plane away from the viewer (computed per point, no CSS 3D = fast render)
const TILT = ((H as any).tilt ?? 38) * Math.PI / 180;
const DIST = 1600, SCALE = 1.32, OY = HT * 0.6;
const tiltXY = (X: number, Y: number): number[] => {
  // X,Y = flat screen coords relative to the tilt origin
  // never let points pass the horizon (they would flip); squash them onto it instead
  const z = Math.max(Y * Math.sin(TILT), -0.8 * DIST);
  const f = DIST / (DIST + z);
  if (Y * Math.sin(TILT) < -0.8 * DIST) Y = (-0.8 * DIST) / Math.sin(TILT);
  return [W / 2 + X * f * SCALE, OY - 40 + Y * Math.cos(TILT) * f * SCALE, f];
};
const flat = (x: number, y: number, cam: any, c: number[]) => [(x - c[0]) * cam.z + W / 2, (y - c[1]) * cam.z + HT / 2];
const toScreen3 = (ll: number[], cam: any) => {
  const c = proj([cam.lon, cam.lat]);
  const p = proj(ll);
  const [fx, fy] = flat(p[0], p[1], cam, c);
  return tiltXY(fx - W / 2, fy - OY);
};
const toScreen = (ll: number[], cam: any) => {
  const r = toScreen3(ll, cam);
  return [r[0], r[1]];
};

// ---------- small graphic pieces ----------
const Ribbon: React.FC<{title: string; date?: string; scale?: number}> = ({title, date, scale = 1}) => (
  <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', transform: `scale(${scale})`}}>
    <div style={{position: 'relative', background: `linear-gradient(${COL.red}, #7d171c)`, color: COL.cream, fontFamily: SERIF, fontWeight: 800, fontSize: 38, padding: '6px 46px', boxShadow: '0 6px 18px rgba(0,0,0,.55)', border: `2px solid ${COL.gold}`, whiteSpace: 'nowrap', letterSpacing: 1}}>
      {title}
      <div style={{position: 'absolute', left: -26, top: 10, borderTop: '22px solid transparent', borderBottom: '22px solid transparent', borderRight: `26px solid #6a1317`}} />
      <div style={{position: 'absolute', right: -26, top: 10, borderTop: '22px solid transparent', borderBottom: '22px solid transparent', borderLeft: `26px solid #6a1317`}} />
    </div>
    {date && <div style={{marginTop: 6, background: COL.cream, color: COL.ink, fontFamily: SERIF, fontWeight: 800, fontSize: 26, padding: '2px 18px', border: `2px solid ${COL.gold}`, boxShadow: '0 4px 12px rgba(0,0,0,.5)'}}>{date}</div>}
  </div>
);

const Icon: React.FC<{kind: string; size?: number; color?: string}> = ({kind, size = 46, color = COL.cream}) => {
  const p: Record<string, string> = {
    plane: 'M21 16v-2l-8-5V3.5a1.5 1.5 0 00-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z',
    tank: 'M3 15h18a2 2 0 010 4H3a2 2 0 010-4zm2-5h10l2 4H3l2-4zm7-2h9v2h-9z',
    ship: 'M3 17l2 4h14l2-4-9-3-9 3zM6 13V8h5V5h2v3h5v5l-6-2-6 2z',
    sub: 'M2 14c0-2 3-3.5 10-3.5S22 12 22 14s-3 3.5-10 3.5S2 16 2 14zm8-6h3v2.6h-3z',
    para: 'M12 2C7 2 3 5 3 8h18c0-3-4-6-9-6zM4 9l7 8V9H4zm9 0v8l7-8h-7zm-2 9h2v4h-2z',
    blast: 'M12 1l2.5 6 6-2.5-3 5.5 5.5 2-5.5 2 3 5.5-6-2.5L12 23l-2.5-6-6 2.5 3-5.5L1 12l5.5-2-3-5.5 6 2.5z',
    star: 'M12 2l3 7 7 .6-5.3 4.6L18.4 21 12 17.3 5.6 21l1.7-6.8L2 9.6 9 9z',
    people: 'M8 11a3 3 0 110-6 3 3 0 010 6zm8 0a3 3 0 110-6 3 3 0 010 6zM2 20c0-3 3-6 6-6s6 3 6 6H2zm12 0c0-2 .7-3.6 1.8-4.8C19.6 15 22 17.4 22 20h-8z',
    eye: 'M12 5C6 5 2 12 2 12s4 7 10 7 10-7 10-7-4-7-10-7zm0 11a4 4 0 110-8 4 4 0 010 8z',
    scale: 'M12 3v18M5 7h14M5 7l-3 7h6l-3-7zm14 0l-3 7h6l-3-7zM8 21h8',
    pen: 'M3 21l3-1 12-12-2-2L4 18l-1 3zM17 5l2 2 2-2-2-2-2 2z',
    clock: 'M12 2a10 10 0 100 20 10 10 0 000-20zm1 5h-2v6l5 3 1-1.7-4-2.3V7z',
    handshake: 'M2 12l5-5 5 3 5-3 5 5-5 5-2-2-3 3-3-3-2 2-5-5z',
    flag: 'M5 2v20h2v-8h11l-2-4 2-4H7V2H5z',
    book: 'M4 4h7a3 3 0 013 3v13a2 2 0 00-2-2H4V4zm16 0h-5a3 3 0 00-1 .2V20a2 2 0 012-2h4V4z',
  };
  const filled = !['scale'].includes(kind);
  return (
    <svg width={size} height={size} viewBox="0 0 24 24">
      <path d={p[kind] || p.star} fill={filled ? color : 'none'} stroke={filled ? 'none' : color} strokeWidth={filled ? 0 : 2} strokeLinecap="round" />
    </svg>
  );
};

// medallion: no photographs of real people — emblem + initials + name ribbon
const Medal: React.FC<{name: string; role?: string; side?: string; initials?: string; photo?: string}> = ({name, role, side = 'IND', initials, photo}) => {
  const ring = side === 'PAK' ? COL.PAK : side === 'BGD' ? COL.BGD : side === 'USA' ? COL.USA : side === 'USSR' ? COL.USSR : COL.IND;
  return (
    <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center'}}>
      <div style={{width: 120, height: 120, borderRadius: 60, overflow: 'hidden', background: `radial-gradient(circle at 40% 35%, ${COL.cream}, #c9b88f)`, border: `5px solid ${COL.gold}`, boxShadow: `0 0 0 4px ${ring}, 0 8px 22px rgba(0,0,0,.6)`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: SERIF, fontWeight: 800, fontSize: 36, color: COL.ink}}>
        {photo ? <Img src={staticFile('hist/people/' + photo + '.jpg')} style={{width: '100%', height: '100%', borderRadius: '50%', objectFit: 'cover', filter: 'sepia(.25) contrast(1.05)'}} /> : (initials || name.split(' ').map((w) => w[0]).slice(0, 2).join(''))}
      </div>
      <div style={{marginTop: -10, background: ring, color: COL.cream, border: `2px solid ${COL.gold}`, fontFamily: SERIF, fontWeight: 800, fontSize: 24, padding: '1px 14px', whiteSpace: 'nowrap', boxShadow: '0 4px 10px rgba(0,0,0,.5)'}}>{name}</div>
      {role && <div style={{marginTop: 3, background: 'rgba(20,18,14,.8)', color: COL.cream, fontFamily: SANS, fontWeight: 600, fontSize: 20, padding: '0 10px', whiteSpace: 'nowrap'}}>{role}</div>}
    </div>
  );
};

const Card: React.FC<{children: React.ReactNode; w?: number}> = ({children, w = 520}) => (
  <div style={{width: w, background: `linear-gradient(180deg, ${COL.cream}, #d9cba4)`, color: COL.ink, border: `3px solid ${COL.gold}`, boxShadow: '0 14px 40px rgba(0,0,0,.6)', padding: '18px 24px', fontFamily: SERIF, position: 'relative'}}>
    {children}
  </div>
);

// ---------- overlay elements ----------
const Element: React.FC<{el: any; cam: any; appear: number; t: number; stand?: number}> = ({el, cam, appear, t, stand = 0}) => {
  const {fps} = useVideoConfig();
  const lf = Math.round((t - appear) * fps);
  if (lf < 0) return null;
  const pop = spring({frame: lf, fps, config: {damping: 13, stiffness: 140}});
  const at = (ll: number[]) => toScreen(ll, cam);

  if (el.type === 'arrow') {
    const via: number[][] = !el.via ? [] : Array.isArray(el.via[0]) ? el.via : el.via.reduce((a: number[][], v: number, i: number) => (i % 2 ? (a[a.length - 1].push(v), a) : (a.push([v]), a)), []);
    const pts = [el.from, ...via, el.to].map(at);
    const prog = interpolate(lf, [0, 30], [0, 1], {extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)});
    // smooth path through points (quadratic midpoints)
    let d = `M${pts[0][0]},${pts[0][1]}`;
    if (pts.length === 2) {
      const [a, b] = pts; const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      const nx = -(b[1] - a[1]) * (el.bend ?? 0.18), ny = (b[0] - a[0]) * (el.bend ?? 0.18);
      d += ` Q${mx + nx},${my + ny} ${b[0]},${b[1]}`;
    } else {
      for (let i = 1; i < pts.length - 1; i++) {
        const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2;
        d += ` Q${pts[i][0]},${pts[i][1]} ${i === pts.length - 2 ? pts[i + 1][0] : mx},${i === pts.length - 2 ? pts[i + 1][1] : my}`;
      }
    }
    const color = el.color === 'red' ? '#c4302b' : el.color === 'gold' ? COL.gold : '#5b9be0';
    const id = 'ah' + Math.abs((el.from[0] * 1000 + el.to[1]) | 0);
    const end = pts[pts.length - 1];
    return (
      <svg width={W} height={HT} style={{position: 'absolute', left: 0, top: 0, overflow: 'visible'}}>
        <defs>
          <marker id={id} markerWidth="5" markerHeight="5" refX="2.5" refY="2.5" orient="auto"><path d="M0,0 L5,2.5 L0,5 z" fill={color} /></marker>
        </defs>
        <path d={d} fill="none" stroke="rgba(0,0,0,.45)" strokeWidth={el.width ?? 16} strokeLinecap="round" pathLength={1} strokeDasharray={`${prog} 1`} transform="translate(3,4)" />
        <path d={d} fill="none" stroke={color} strokeWidth={el.width ?? 14} strokeLinecap="round" pathLength={1} strokeDasharray={el.dashed ? '0.02 0.015' : `${prog} 1`} opacity={el.dashed ? prog : 1} markerEnd={prog > 0.95 ? `url(#${id})` : undefined} />
        {el.label && prog > 0.6 && (
          <foreignObject x={end[0] - 200} y={end[1] + 18} width={400} height={60}>
            <div style={{textAlign: 'center'}}><span style={{background: 'rgba(20,18,14,.85)', color: COL.cream, fontFamily: SERIF, fontWeight: 800, fontSize: 24, padding: '2px 12px', border: `1px solid ${COL.gold}`}}>{el.label}</span></div>
          </foreignObject>
        )}
      </svg>
    );
  }

  if (el.type === 'line') {
    const a = at(el.from), b = at(el.to);
    const prog = interpolate(lf, [0, 30], [0, 1], {extrapolateRight: 'clamp'});
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    return (
      <svg width={W} height={HT} style={{position: 'absolute', left: 0, top: 0, overflow: 'visible'}}>
        <line x1={a[0]} y1={a[1]} x2={a[0] + (b[0] - a[0]) * prog} y2={a[1] + (b[1] - a[1]) * prog} stroke={COL.gold} strokeWidth={5} strokeDasharray="14 10" />
        <circle cx={a[0]} cy={a[1]} r={9} fill={COL.gold} />
        {prog > 0.98 && <circle cx={b[0]} cy={b[1]} r={9} fill={COL.gold} />}
        {prog > 0.7 && <foreignObject x={mx - 220} y={my - 70} width={440} height={60}><div style={{textAlign: 'center'}}><span style={{background: COL.cream, color: COL.ink, fontFamily: SERIF, fontWeight: 800, fontSize: 32, padding: '2px 16px', border: `2px solid ${COL.gold}`}}>{el.label}</span></div></foreignObject>}
      </svg>
    );
  }

  const posStyle = (ll: number[], dx = 0, dy = 0): React.CSSProperties => {
    const [x, y] = at(ll);
    const depth = Math.min(1.25, Math.max(0.7, toScreen3(ll, cam)[2]));
    return {position: 'absolute', left: x + dx, top: y + dy, transform: `translate(-50%,${stand ? '-100%' : '-50%'}) scale(${pop * depth})`, transformOrigin: '50% 100%'};
  };

  if (el.type === 'label') {
    const [x, y] = at(el.at);
    return <div style={{position: 'absolute', left: x, top: y, transform: `translate(-50%,-50%)`, opacity: Math.min(1, lf / 15), fontFamily: SERIF, fontWeight: 800, fontSize: el.size || 40, color: el.color || 'rgba(245,235,210,.92)', textShadow: '0 2px 8px rgba(0,0,0,.8)', whiteSpace: 'nowrap', letterSpacing: 2}}>{el.text}</div>;
  }
  if (el.type === 'ribbon') {
    const st: React.CSSProperties = el.at ? posStyle(el.at, el.dx || 0, el.dy || -90) : {position: 'absolute', left: W / 2, top: 110, transform: `translate(-50%,0) scale(${pop})`};
    return <div style={st}><Ribbon title={el.title} date={el.date} /></div>;
  }
  if (el.type === 'pin') {
    const pulse = el.icon === 'blast' ? 1 + 0.15 * Math.sin(lf / 3) : 1;
    return (
      <div style={posStyle(el.at)}>
        <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center'}}>
          <div style={{width: 68, height: 68, borderRadius: 34, background: el.color === 'red' ? COL.red : el.color === 'blue' ? COL.blue : '#3a3328', border: `3px solid ${COL.gold}`, display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 6px 16px rgba(0,0,0,.6)', transform: `scale(${pulse})`}}>
            <Icon kind={el.icon || 'star'} size={40} color={el.icon === 'blast' ? '#ffcf5a' : COL.cream} />
          </div>
          {el.text && <div style={{marginTop: 4, background: 'rgba(20,18,14,.85)', color: COL.cream, fontFamily: SERIF, fontWeight: 800, fontSize: 24, padding: '1px 12px', border: `1px solid ${COL.gold}`, whiteSpace: 'nowrap'}}>{el.text}</div>}
        </div>
      </div>
    );
  }
  if (el.type === 'dot') {
    const r = 10 + 6 * Math.abs(Math.sin(lf / 8));
    const [x, y] = at(el.at);
    return (
      <div style={{position: 'absolute', left: x, top: y, transform: 'translate(-50%,-50%)'}}>
        <div style={{width: r * 2, height: r * 2, borderRadius: r, background: el.color === 'red' ? 'rgba(200,40,40,.85)' : 'rgba(217,180,90,.9)', boxShadow: '0 0 20px rgba(255,200,90,.8)'}} />
        {el.text && <div style={{position: 'absolute', left: 28, top: -14, whiteSpace: 'nowrap', fontFamily: SERIF, fontWeight: 800, fontSize: 28, color: COL.cream, textShadow: '0 2px 6px #000'}}>{el.text}</div>}
      </div>
    );
  }
  if (el.type === 'medal') return <div style={posStyle(el.at, el.dx || 0, el.dy || 0)}><Medal name={el.name} role={el.role} side={el.side} initials={el.initials} photo={el.photo} /></div>;
  if (el.type === 'stamp') {
    const s = interpolate(lf, [0, 6], [2.2, 1], {extrapolateRight: 'clamp'});
    return <div style={{...posStyle(el.at, el.dx || 0, el.dy || 0), transform: `translate(-50%,-50%) scale(${s}) rotate(-12deg)`}}><div style={{border: '5px solid #b3261e', color: '#b3261e', fontFamily: SERIF, fontWeight: 800, fontSize: 40, padding: '0 16px', background: 'rgba(240,228,200,.85)', whiteSpace: 'nowrap'}}>{el.text}</div></div>;
  }
  // screen-anchored cards
  const sx = el.x ?? 1300, sy = el.y ?? 300;
  const cardStyle: React.CSSProperties = {position: 'absolute', left: sx, top: sy, opacity: Math.min(1, lf / 8), transform: `translateY(${(1 - pop) * 40}px)`};
  if (el.type === 'stat') {
    return <div style={cardStyle}><Card w={el.w || 460}><div style={{fontSize: 74, fontWeight: 800, color: COL.red, lineHeight: 1.05}}>{el.text}</div><div style={{fontSize: 30, fontWeight: 600, marginTop: 6}}>{el.sub}</div></Card></div>;
  }
  if (el.type === 'list') {
    return (
      <div style={{...cardStyle, opacity: 1, transform: 'none'}}>
        {el.items.map((it: any, i: number) => {
          const s = spring({frame: lf - i * 12, fps, config: {damping: 14}});
          return (
            <div key={i} style={{display: 'flex', alignItems: 'center', marginBottom: 16, opacity: s, transform: `translateX(${(1 - s) * 60}px)`}}>
              <div style={{width: 62, height: 62, borderRadius: 31, background: it.color === 'red' ? COL.red : it.color === 'green' ? COL.PAK : COL.blue, border: `3px solid ${COL.gold}`, display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 4px 12px rgba(0,0,0,.6)'}}><Icon kind={it.icon} size={34} /></div>
              <div style={{marginLeft: -6, background: 'linear-gradient(90deg, #5a1d16, #3a2a1f)', color: COL.cream, fontFamily: SERIF, fontWeight: 800, fontSize: 30, padding: '6px 24px 6px 20px', border: `2px solid ${COL.gold}`, borderLeft: 'none', whiteSpace: 'nowrap', boxShadow: '0 4px 12px rgba(0,0,0,.5)'}}>{it.text}</div>
            </div>
          );
        })}
      </div>
    );
  }
  if (el.type === 'doc') {
    return (
      <div style={{...cardStyle, transform: `translateY(${(1 - pop) * 40}px) rotate(${el.rot ?? -2}deg)`}}>
        <Card w={el.w || 560}>
          <div style={{fontSize: 34, fontWeight: 800, borderBottom: `2px solid ${COL.ink}`, paddingBottom: 6, marginBottom: 10, textAlign: 'center'}}>{el.title}</div>
          {el.lines.map((l: string, i: number) => <div key={i} style={{fontSize: 27, fontWeight: 600, lineHeight: 1.45}}>{l}</div>)}
          {el.stamp && <div style={{position: 'absolute', right: 20, bottom: 14, transform: 'rotate(-14deg)', border: '4px solid #b3261e', color: '#b3261e', fontWeight: 800, fontSize: 30, padding: '0 12px'}}>{el.stamp}</div>}
        </Card>
      </div>
    );
  }
  if (el.type === 'quote') {
    return <div style={cardStyle}><Card w={el.w || 620}><div style={{fontSize: 40, fontWeight: 800, lineHeight: 1.3}}>“{el.text}”</div><div style={{fontSize: 26, fontWeight: 600, marginTop: 10, textAlign: 'right'}}>— {el.by}</div></Card></div>;
  }
  return null;
};

// ---------- the map ----------
const MapLayer: React.FC<{cam: any; mode: any}> = ({cam, mode}) => {
  const feats = (world as any).features;
  const c = proj([cam.lon, cam.lat]);
  const geoms = useMemo(() => feats.map((f: any) => {
    const g = f.geometry;
    const fixPoly = (rings: any[]) => {
      const poly = {type: 'Polygon', coordinates: rings} as any;
      return geoArea(poly) > 2 * Math.PI ? rings.map((r: any[]) => r.slice().reverse()) : rings;
    };
    const geom = g.type === 'Polygon' ? {type: 'Polygon', coordinates: fixPoly(g.coordinates)} : {type: 'MultiPolygon', coordinates: g.coordinates.map(fixPoly)};
    return {a3: f.properties.ADM0_A3, geom, b: gp.bounds(geom as any)};
  }), []);
  // generous culling window in base coords (tilt shows more at the far edge)
  const vx0 = c[0] - W / cam.z, vx1 = c[0] + W / cam.z, vy0 = c[1] - 1.6 * HT / cam.z, vy1 = c[1] + HT / cam.z;
  const vis = geoms.filter((p: any) => p.b[1][0] >= vx0 && p.b[0][0] <= vx1 && p.b[1][1] >= vy0 && p.b[0][1] <= vy1);
  const T = geoTransform({point(this: any, x: number, y: number) {
    const [fx, fy] = flat(x, y, cam, c);
    const r = tiltXY(fx - W / 2, fy - OY);
    this.stream.point(r[0], r[1]);
  }});
  const pathGen = geoPath({stream: (s: any) => P0.stream(T.stream(s))} as any);
  const drawn = vis.map((p: any) => ({a3: p.a3, d: pathGen(p.geom as any) || ''})).filter((p: any) => p.d);
  // horizon line where the plane meets the "sky"
  return (
    <svg width={W} height={HT} style={{position: 'absolute', left: 0, top: 0}}>
      <defs>
        <linearGradient id="seaG" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={COL.seaDeep} /><stop offset="100%" stopColor={COL.sea} /></linearGradient>
      </defs>
      <rect width={W} height={HT} fill="url(#seaG)" />
      {drawn.map((p: any, i: number) => <path key={'x' + p.a3 + i} d={p.d} fill="#15130f" transform="translate(0 5)" />)}
      {drawn.map((p: any, i: number) => <path key={'h' + p.a3 + i} d={p.d} fill="none" stroke="#3f7a78" strokeOpacity={0.55} strokeWidth={7} strokeLinejoin="round" />)}
      {drawn.map((p: any, i: number) => {
        const hot = (mode.focus || []).includes(p.a3);
        return <path key={p.a3 + i} d={p.d} fill={countryFill(p.a3, mode)} stroke={hot ? COL.gold : COL.border} strokeWidth={hot ? 2.4 : 1} />;
      })}
    </svg>
  );
};

export const History: React.FC = () => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const cam = cameraAt(t);
  const scene = D.scenes[cam.k];
  // map mode is cumulative: once Bangladesh is born it stays
  const mode: any = {};
  for (let i = 0; i <= cam.k; i++) Object.assign(mode, D.scenes[i].mode || {});
  if (!scene.mode?.ussr) mode.ussr = scene.mode?.ussr;
  if (!scene.mode?.usa) mode.usa = scene.mode?.usa;
  if (!scene.mode?.china) mode.china = scene.mode?.china;
  mode.focus = scene.mode?.focus || [];
  const glide = Math.min(2.2, Math.max(1.0, (scene.dur || 4) * 0.35));
  const fadeOut = cam.k + 1 < D.scenes.length ? D.scenes[cam.k + 1].start : D.total;
  const outA = interpolate(t, [fadeOut - 0.35, fadeOut], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const tilt: React.CSSProperties = {};
  const mapEls = (scene.els || []).filter((e: any) => e.at || e.from);
  const cardEls = (scene.els || []).filter((e: any) => !(e.at || e.from));
  const covered = (D.cutaways || []).some((c: any) => t > c.at + 0.4 && t < c.at + c.dur - 0.4);
  return (
    <AbsoluteFill style={{background: 'linear-gradient(#0b1a1d, #16343a)'}}>
      <AbsoluteFill style={tilt}>
      {!covered && <MapLayer cam={cam} mode={mode} />}
      {/* labels drawn on the map surface */}
      {(D.mapLabels || []).filter((l: any) => cam.z >= (l.minZ || 0) && cam.z <= (l.maxZ || 999) && (!l.from || cam.k >= l.from) && (l.until === undefined || cam.k < l.until)).map((l: any, i: number) => (
        <Element key={'ml' + i} el={{type: 'label', ...l}} cam={cam} appear={-10} t={t} />
      ))}
      <AbsoluteFill style={{opacity: outA, transformStyle: 'preserve-3d'}}>
        {mapEls.map((el: any, i: number) => (
          <Element key={cam.k + '-m' + i} el={el} cam={cam} appear={scene.start + glide * 0.6 + (el.delay ?? i * 0.7)} t={t} stand={1} />
        ))}
      </AbsoluteFill>
      </AbsoluteFill>
      {/* sky haze at the horizon */}
      <AbsoluteFill style={{background: 'linear-gradient(rgba(8,16,18,.95) 0%, rgba(8,16,18,.0) 22%)', pointerEvents: 'none'}} />
      <AbsoluteFill style={{opacity: outA}}>
        {cardEls.map((el: any, i: number) => (
          <Element key={cam.k + '-c' + i} el={el} cam={cam} appear={scene.start + glide * 0.6 + (el.delay ?? i * 0.7)} t={t} />
        ))}
      </AbsoluteFill>
      {/* paper grain + vignette */}
      <AbsoluteFill style={{mixBlendMode: 'overlay', opacity: 0.22}}><Img src={staticFile('hist/grain.png')} style={{width: '100%', height: '100%'}} /></AbsoluteFill>
      <AbsoluteFill style={{background: 'radial-gradient(ellipse at center, transparent 55%, rgba(0,0,0,.6) 100%)'}} />
      {/* channel mark */}
      <div style={{position: 'absolute', left: 36, top: 30, display: 'flex', fontFamily: SANS, fontWeight: 800, fontSize: 30, opacity: 0.9}}>
        <div style={{background: '#d90f1d', color: '#fff', padding: '0 12px'}}>BORDER</div>
        <div style={{background: '#fff', color: '#d90f1d', padding: '0 12px'}}>NEWS</div>
      </div>
      {(D.cutaways || []).map((c: any, i: number) => (
        <Sequence key={'cut' + i} from={Math.round(c.at * FPS)} durationInFrames={Math.round(c.dur * FPS)}>
          <Cutaway c={c} />
        </Sequence>
      ))}
      {scene.cta && <Cta t={t - scene.start} />}
      <Audio src={staticFile('hist/voice.m4a')} />
    </AbsoluteFill>
  );
};

const Cta: React.FC<{t: number}> = ({t}) => {
  const {fps} = useVideoConfig();
  const s = spring({frame: Math.round(t * fps) - 10, fps, config: {damping: 12}});
  return (
    <AbsoluteFill style={{alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 30, background: `rgba(10,12,12,${0.55 * s})`}}>
      <div style={{transform: `scale(${s * 1.8})`, display: 'flex', fontFamily: SANS, fontWeight: 800, fontSize: 44}}>
        <div style={{background: '#d90f1d', color: '#fff', padding: '2px 18px'}}>BORDER</div>
        <div style={{background: '#fff', color: '#d90f1d', padding: '2px 18px'}}>NEWS</div>
      </div>
      <div style={{marginTop: 50, opacity: s, color: COL.cream, fontFamily: SERIF, fontWeight: 800, fontSize: 56}}>अगली कहानी कौन सी? कमेंट में बताइए</div>
      <div style={{opacity: s, background: COL.red, color: COL.cream, fontFamily: SERIF, fontWeight: 800, fontSize: 48, padding: '10px 44px', border: `4px solid ${COL.gold}`, borderRadius: 60}}>फ़ॉलो करें</div>
    </AbsoluteFill>
  );
};

const Cutaway: React.FC<{c: any}> = ({c}) => {
  const f = useCurrentFrame();
  const n = Math.round(c.dur * FPS);
  const a = interpolate(f, [0, 10, n - 10, n], [0, 1, 1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const s = interpolate(f, [0, n], [1.04, 1.12]);
  return (
    <AbsoluteFill style={{opacity: a, background: '#000'}}>
      <AbsoluteFill style={{transform: `scale(${s})`}}>
        <OffthreadVideo src={staticFile('hist/' + c.file)} startFrom={Math.round((c.from || 0) * FPS)} muted style={{width: '100%', height: '100%', objectFit: 'cover'}} />
      </AbsoluteFill>
      <AbsoluteFill style={{background: 'radial-gradient(ellipse at center, transparent 50%, rgba(0,0,0,.55) 100%)'}} />
      <div style={{position: 'absolute', top: 0, left: 0, right: 0, height: 70, background: '#000'}} />
      <div style={{position: 'absolute', bottom: 0, left: 0, right: 0, height: 70, background: '#000'}} />
    </AbsoluteFill>
  );
};
