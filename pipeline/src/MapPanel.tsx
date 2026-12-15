import React, {useMemo} from 'react';
import {geoMercator, geoPath} from 'd3-geo';
import {feature} from 'topojson-client';
import world from 'world-atlas/countries-110m.json';
import {interpolate, useCurrentFrame} from 'remotion';
import {C, FONT} from './theme';

const all: any = feature(world as any, (world as any).objects.countries);
// Free map data draws disputed Indian borders wrongly: never draw a map that shows them.
export const NO_MAP = ['India', 'Pakistan', 'China', 'Afghanistan', 'Nepal', 'Bhutan', 'Bangladesh', 'Myanmar', 'Tajikistan'];
export const canMap = (countries: string[] = []) =>
  countries.length > 0 && !countries.some((c) => NO_MAP.includes(c));


// Hindi country names for the map label (English name shown if missing)
const HI: Record<string, string> = {
  'United States of America': 'अमेरिका', 'Russia': 'रूस', 'Ukraine': 'यूक्रेन', 'Israel': 'इसराइल', 'Palestine': 'फ़लस्तीन', 'Iran': 'ईरान', 'Iraq': 'इराक़',
  'Saudi Arabia': 'सऊदी अरब', 'Yemen': 'यमन', 'Syria': 'सीरिया', 'Lebanon': 'लेबनान', 'Jordan': 'जॉर्डन', 'Egypt': 'मिस्र', 'Turkey': 'तुर्की', 'Qatar': 'क़तर', 'Ghana': 'घाना',
  'United Arab Emirates': 'यूएई', 'Oman': 'ओमान', 'Kuwait': 'कुवैत', 'Bahrain': 'बहरीन', 'United Kingdom': 'ब्रिटेन', 'France': 'फ़्रांस', 'Germany': 'जर्मनी',
  'Italy': 'इटली', 'Spain': 'स्पेन', 'Portugal': 'पुर्तगाल', 'Poland': 'पोलैंड', 'Sweden': 'स्वीडन', 'Norway': 'नॉर्वे', 'Finland': 'फ़िनलैंड', 'Denmark': 'डेनमार्क',
  'Netherlands': 'नीदरलैंड', 'Belgium': 'बेल्जियम', 'Switzerland': 'स्विट्ज़रलैंड', 'Austria': 'ऑस्ट्रिया', 'Czechia': 'चेक गणराज्य', 'Hungary': 'हंगरी', 'Romania': 'रोमानिया',
  'Greece': 'ग्रीस', 'Serbia': 'सर्बिया', 'Belarus': 'बेलारूस', 'Moldova': 'मोल्दोवा', 'Georgia': 'जॉर्जिया', 'Armenia': 'आर्मेनिया', 'Azerbaijan': 'अज़रबैजान',
  'Kazakhstan': 'कज़ाख़स्तान', 'Japan': 'जापान', 'South Korea': 'दक्षिण कोरिया', 'North Korea': 'उत्तर कोरिया', 'Taiwan': 'ताइवान', 'Philippines': 'फ़िलीपींस',
  'Vietnam': 'वियतनाम', 'Thailand': 'थाईलैंड', 'Cambodia': 'कंबोडिया', 'Malaysia': 'मलेशिया', 'Indonesia': 'इंडोनेशिया', 'Australia': 'ऑस्ट्रेलिया', 'New Zealand': 'न्यूज़ीलैंड',
  'Sri Lanka': 'श्रीलंका', 'Canada': 'कनाडा', 'Mexico': 'मेक्सिको', 'Cuba': 'क्यूबा', 'Uzbekistan': 'उज़्बेकिस्तान', 'Eritrea': 'इरिट्रिया', 'Haiti': 'हैती', 'Venezuela': 'वेनेज़ुएला', 'Colombia': 'कोलंबिया', 'Ecuador': 'इक्वाडोर',
  'Peru': 'पेरू', 'Brazil': 'ब्राज़ील', 'Bolivia': 'बोलीविया', 'Paraguay': 'पराग्वे', 'Argentina': 'अर्जेंटीना', 'Chile': 'चिली', 'Uruguay': 'उरुग्वे',
  'Sudan': 'सूडान', 'S. Sudan': 'दक्षिण सूडान', 'Ethiopia': 'इथियोपिया', 'Somalia': 'सोमालिया', 'Kenya': 'कीनिया', 'Nigeria': 'नाइजीरिया', 'Niger': 'नाइजर', 'Mali': 'माली',
  'Chad': 'चाड', 'Libya': 'लीबिया', 'Tunisia': 'ट्यूनीशिया', 'Algeria': 'अल्जीरिया', 'Morocco': 'मोरक्को', 'Dem. Rep. Congo': 'कांगो', 'South Africa': 'दक्षिण अफ़्रीका',
  'Mozambique': 'मोज़ाम्बिक', 'Gambia': 'गाम्बिया', 'Senegal': 'सेनेगल', 'Cameroon': 'कैमरून', 'Angola': 'अंगोला', 'Uganda': 'युगांडा', 'Tanzania': 'तंज़ानिया',
  'Greenland': 'ग्रीनलैंड', 'Ireland': 'आयरलैंड', 'Lithuania': 'लिथुआनिया', 'Latvia': 'लातविया', 'Estonia': 'एस्टोनिया', 'Cyprus': 'साइप्रस', 'Mongolia': 'मंगोलिया',
};

export const MapPanel: React.FC<{countries: string[]; w: number; h: number; local: number; tilt?: boolean}> = ({countries, w, h, local, tilt = false}) => {
  const frame = useCurrentFrame();
  // label point = centre of the country's main landmass
  const lab = (g: any, f: any, fits: any[]) => {
    const big = fits.find((x: any) => x.properties.name === f.properties.name);
    return big ? g.centroid(big) : null;
  };
  const small = (g: any, f: any) => {
    const b = g.bounds(f);
    return isFinite(b[0][0]) && Math.max(b[1][0] - b[0][0], b[1][1] - b[0][1]) < 40;
  };
  const {paths, hl} = useMemo(() => {
    const focus = all.features.filter((f: any) => countries.includes(f.properties.name));
    // drop far-off territories (Alaska/Hawaii etc.) from the fit by using largest polygon only
    const fitFeats = focus.map((f: any) => {
      if (f.geometry.type !== 'MultiPolygon') return f;
      const polys = f.geometry.coordinates;
      const area = (p: any) => {
        const ring = p[0]; let a = 0;
        for (let i = 0; i < ring.length - 1; i++) a += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
        return Math.abs(a);
      };
      const big = polys.slice().sort((a: any, b: any) => area(b) - area(a))[0];
      return {...f, geometry: {type: 'Polygon', coordinates: big}};
    });
    const proj = geoMercator().fitExtent(tilt ? [[w * 0.3, h * 0.28], [w * 0.7, h * 0.72]] : [[w * 0.22, h * 0.2], [w * 0.78, h * 0.8]], {type: 'FeatureCollection', features: fitFeats} as any);
    // never zoom in so far that small countries become a blob
    if (proj.scale() > 2600) {
      const c = proj.invert!([w / 2, h / 2])!;
      proj.scale(2600).center(c).translate([w / 2, h / 2]);
      proj.rotate([0, 0]);
      const p2 = geoMercator().scale(2600).center(c as any).translate([w / 2, h / 2]);
      const g2 = geoPath(p2);
      return {paths: all.features.map((f: any) => ({name: f.properties.name, d: g2(f) || '', c: lab(g2, f, fitFeats), small: small(g2, f)})), hl: countries};
    }
    const gp = geoPath(proj);
    return {paths: all.features.map((f: any) => ({name: f.properties.name, d: gp(f) || '', c: lab(gp, f, fitFeats), small: small(gp, f)})), hl: countries};
  }, [countries.join('|'), w, h, tilt]);

  const zoom = interpolate(local, [0, 40, 400], [0.78, 1, 1.08], {extrapolateRight: 'clamp'});
  const pulse = 0.55 + 0.45 * Math.sin(frame / 6);
  return (
    <svg width={w} height={h} style={{display: 'block', transform: tilt ? 'perspective(1100px) rotateX(28deg) scale(1.42)' : undefined, transformOrigin: '50% 45%'}}>
      <defs>
        <radialGradient id="sea" cx="50%" cy="50%" r="70%">
          <stop offset="0%" stopColor="#13284f" />
          <stop offset="100%" stopColor="#060c1d" />
        </radialGradient>
        <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="6" result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>
      <rect width={w} height={h} fill="url(#sea)" />
      <g transform={`translate(${w / 2} ${h / 2}) scale(${zoom}) translate(${-w / 2} ${-h / 2})`}>
        {paths.filter((p) => !hl.includes(p.name)).map((p, i) => (
          <path key={i} d={p.d} fill="#13244a" stroke="#2c4f8a" strokeWidth={1} />
        ))}
        {/* 3D: country raised from the map with a thick side wall */}
        {paths.filter((p) => hl.includes(p.name)).map((p, i) => {
          const st = 8 + i * 14;
          const draw = interpolate(local, [st, st + 36], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
          const fill = interpolate(local, [st + 26, st + 44], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
          const lift = 14 * fill;
          const top = i === 0 ? C.red : '#c4141f';
          return (
            <g key={'h' + i}>
              {fill > 0 && Array.from({length: 7}).map((_, k) => (
                <path key={k} d={p.d} fill="#5a0509" fillOpacity={fill} transform={`translate(0 ${(lift * (7 - k)) / 7 - lift + 14})`} />
              ))}
              <g transform={`translate(0 ${-lift + 14 * 0})`}>
                <path d={p.d} fill={top} fillOpacity={fill} stroke="none" />
                <path d={p.d} pathLength={1} fill="none" stroke={C.yellow} strokeWidth={4} strokeLinejoin="round"
                  strokeDasharray="1 1" strokeDashoffset={draw} strokeOpacity={draw > 0 ? 1 : pulse} filter="url(#glow)" />
              </g>
            </g>
          );
        })}
        {/* small countries (e.g. Lebanon, Qatar) get a pulsing ring so they are clearly highlighted too */}
        {paths.filter((p) => hl.includes(p.name) && p.c && isFinite(p.c[0]) && p.small).map((p, i) => {
          const o = interpolate(local, [30, 44], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
          const r = 40 + 10 * Math.sin(frame / 5);
          return (
            <g key={'r' + i} opacity={o}>
              <circle cx={p.c[0]} cy={p.c[1]} r={r} fill={C.red} fillOpacity={0.35} stroke={C.yellow} strokeWidth={5} />
              <circle cx={p.c[0]} cy={p.c[1]} r={9} fill={C.red} stroke={C.yellow} strokeWidth={3} />
            </g>
          );
        })}
        {/* country names on the map */}
        {paths.filter((p) => hl.includes(p.name) && p.c && isFinite(p.c[0])).map((p, i) => {
          const st = 8 + i * 14 + 40;
          const o = interpolate(local, [st, st + 12], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
          const label = HI[p.name] || p.name;
          const fs = Math.round(Math.max(30, Math.min(52, w / 18)) / zoom);
          return (
            <g key={'l' + i} opacity={o} transform={`translate(${p.c[0]} ${p.c[1] - (p.small ? 80 : 14) - 20 * (1 - o)})`}>
              <text textAnchor="middle" dominantBaseline="middle" fontFamily={FONT} fontWeight={800} fontSize={fs}
                fill="#fff" stroke="#000" strokeWidth={6} paintOrder="stroke" style={{letterSpacing: 1}}>{label}</text>
            </g>
          );
        })}
      </g>
    </svg>
  );
};
