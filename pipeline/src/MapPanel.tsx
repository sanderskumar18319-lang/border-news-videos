import React, {useMemo} from 'react';
import {geoMercator, geoPath} from 'd3-geo';
import {feature} from 'topojson-client';
import world from 'world-atlas/countries-110m.json';
import {interpolate, useCurrentFrame} from 'remotion';
import {C} from './theme';

const all: any = feature(world as any, (world as any).objects.countries);
// Free map data draws disputed Indian borders wrongly: never draw a map that shows them.
export const NO_MAP = ['India', 'Pakistan', 'China', 'Afghanistan', 'Nepal', 'Bhutan', 'Bangladesh', 'Myanmar', 'Tajikistan'];
export const canMap = (countries: string[] = []) =>
  countries.length > 0 && !countries.some((c) => NO_MAP.includes(c));

export const MapPanel: React.FC<{countries: string[]; w: number; h: number; local: number}> = ({countries, w, h, local}) => {
  const frame = useCurrentFrame();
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
    const proj = geoMercator().fitExtent([[w * 0.22, h * 0.2], [w * 0.78, h * 0.8]], {type: 'FeatureCollection', features: fitFeats} as any);
    // never zoom in so far that small countries become a blob
    if (proj.scale() > 2600) {
      const c = proj.invert!([w / 2, h / 2])!;
      proj.scale(2600).center(c).translate([w / 2, h / 2]);
      proj.rotate([0, 0]);
      const p2 = geoMercator().scale(2600).center(c as any).translate([w / 2, h / 2]);
      return {paths: all.features.map((f: any) => ({name: f.properties.name, d: geoPath(p2)(f) || ''})), hl: countries};
    }
    const gp = geoPath(proj);
    return {paths: all.features.map((f: any) => ({name: f.properties.name, d: gp(f) || ''})), hl: countries};
  }, [countries.join('|'), w, h]);

  const zoom = interpolate(local, [0, 40, 400], [0.78, 1, 1.08], {extrapolateRight: 'clamp'});
  const pulse = 0.55 + 0.45 * Math.sin(frame / 6);
  return (
    <svg width={w} height={h} style={{display: 'block'}}>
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
        {paths.filter((p) => hl.includes(p.name)).map((p, i) => {
          // the country's border is drawn line by line, then it fills with colour (one country after another)
          const st = 8 + i * 14;
          const draw = interpolate(local, [st, st + 36], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
          const fill = interpolate(local, [st + 26, st + 44], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
          return (
            <g key={'h' + i}>
              <path d={p.d} fill={i === 0 ? C.red : '#a50c17'} fillOpacity={fill} stroke="none" />
              <path d={p.d} pathLength={1} fill="none" stroke={C.yellow} strokeWidth={4} strokeLinejoin="round"
                strokeDasharray="1 1" strokeDashoffset={draw} strokeOpacity={draw > 0 ? 1 : pulse} filter="url(#glow)" />
            </g>
          );
        })}
      </g>
    </svg>
  );
};
