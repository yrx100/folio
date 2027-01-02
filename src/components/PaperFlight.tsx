// SPDX-License-Identifier: MPL-2.0
import { useLayoutEffect, useRef } from 'react';
import { useReducedMotion } from '@/utils/motion';

// The path starts below the copy, passes behind the folder and banks above
// the peaks. Only its final loop remains visible after the plane comes to rest.
const route = 'M-705 532 C-330 370 -55 780 68 258 C96 142 197 9 315 88 C375 128 403 50 353 42 C284 31 308 200 528 52';
const duration = 2550;
const wings = [
  [48, 0, 0], [-38, -42, 1], [-22, -3, 1], [-18, 0, -23],
  [-22, 3, 1], [-38, 42, 1],
];
const folds = [[0, 1, 2], [0, 2, 3], [0, 3, 4], [0, 4, 5]];

// Project four rigid triangular facets. Banking changes the silhouette and
// depth order of the folds, independently of the path's tangent.
function projectPlane(group: SVGGElement, bank: number, scale: number) {
  const s = Math.sin(bank);
  const c = Math.cos(bank);
  const vertices = wings.map(([x, y, z]) => {
    const depth = y * s + z * c;
    const perspective = scale * 430 / (430 - depth);
    return { x: (x - depth * .28) * perspective, y: (y * c - z * s) * perspective, depth };
  });
  const order = folds.map((indices, i) => ({
    i, depth: indices.reduce((sum, j) => sum + vertices[j].depth, 0),
    points: indices.map(j => vertices[j].x + ',' + vertices[j].y).join(' '),
  })).sort((a, b) => a.depth - b.depth);
  order.forEach(({ points, i }, index) => {
    const polygon = group.children[index];
    polygon.setAttribute('points', points);
    polygon.setAttribute('fill', 'url(#paper-face-' + i + ')');
  });
}

export function PaperFlight() {
  const path = useRef<SVGPathElement>(null);
  const trail = useRef<SVGPathElement>(null);
  const plane = useRef<SVGGElement>(null);
  const reduced = useReducedMotion();

  useLayoutEffect(() => {
    const flight = plane.current!;
    const guide = path.current!;
    const line = trail.current!;
    const length = guide.getTotalLength();
    let frame = 0;
    let start = 0;

    function draw(time: number) {
      start ||= time;
      const t = reduced ? 1 : Math.max(0, Math.min((time - start) / duration, 1));
      const position = length * (1 - Math.pow(1 - t, 1.65));
      const point = guide.getPointAtLength(position);
      const before = guide.getPointAtLength(Math.max(position - 2, 0));
      const after = guide.getPointAtLength(position + 2);
      const angle = Math.atan2(after.y - before.y, after.x - before.x) * 180 / Math.PI;
      const bank = .92 + Math.sin(t * 4 * Math.PI) * .26 + Math.sin(t * Math.PI) * .24;
      const scale = 1 - Math.sin(t * Math.PI) * .28;
      projectPlane(flight, bank, scale);
      flight.setAttribute('transform', 'translate(' + point.x + ' ' + point.y + ') rotate(' + angle + ')');
      // Use a mask to keep the tiny dashes fixed on the page as the trail grows.
      const tail = Math.min(505, Math.max(0, position - 20));
      line.style.strokeDasharray = tail + ' ' + length;
      line.style.strokeDashoffset = String(tail - Math.max(0, position - 20));
      if (t < 1) frame = requestAnimationFrame(draw);
    }
    draw(performance.now());
    return () => cancelAnimationFrame(frame);
  }, [reduced]);

  return (
    <svg viewBox="0 0 640 570" aria-hidden="true" className="paper-flight">
      <defs>
        {[
          ['#ffae56', '#ff6b27'], ['#ce471c', '#ee561e'],
          ['#a83218', '#db4618'], ['#ff8b39', '#fa4c18'],
        ].map(([light, shadow], i) => (
          <linearGradient id={'paper-face-' + i} key={i} x1="0" y1="0" x2="0.7" y2="1">
            <stop stopColor={light} />
            <stop offset="1" stopColor={shadow} />
          </linearGradient>
        ))}
        <mask id="trail-reveal" maskUnits="userSpaceOnUse" x="-750" y="-50" width="1450" height="800">
          <path ref={trail} d={route} strokeWidth="5" stroke="white" fill="none" />
        </mask>
      </defs>
      <path ref={path} d={route} stroke="currentColor" strokeDasharray="5 9" strokeWidth="2.1"
        strokeLinecap="round" fill="none" mask="url(#trail-reveal)" />
      <g ref={plane} className="paper-plane">
        {folds.map((_, i) => <polygon key={i} />)}
      </g>
    </svg>
  );
}
