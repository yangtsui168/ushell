/* UHPC compression rig | local Canvas 2.5D, fixed-platform reference frame.
 * Geometry: supplied CAD view and Xu et al. (2023), §2.4, Figs. 4–7.
 * Approx. 1 model unit = 100 mm for the measured core parts. Crosshead details,
 * clearances, visually amplified motion and force-path colors are illustrative.
 */
(function () {
  'use strict';

  const SEAT = .22, JOIN = .44, PEAK = .61, END = .85;
  const TAU = 2 * Math.PI;
  const az = 1.128, elevation = .255;
  const cx = Math.cos(az), cy = Math.sin(az);
  const tilt = Math.sin(elevation), rise = Math.cos(elevation);
  const clamp = t => Math.max(0, Math.min(1, t));
  const range = (t, a, b) => clamp((t - a) / (b - a));
  const ease = t => t * t * (3 - 2 * t);
  const tween = (t, a, b) => ease(range(t, a, b));
  const mix = (a, b, t) => a + (b - a) * t;
  const shadeBetween = (a, b, t) => {
    const values = [1, 3, 5].map((i) => Math.round(mix(parseInt(a.slice(i,i+2),16), parseInt(b.slice(i,i+2),16), t)));
    return `rgb(${values.join(',')})`;
  };
  const project = ([x, y, z]) => [cy * x - cx * y, tilt * (cx * x + cy * y) - rise * z];

  const STEEL = {
    top: '#b0beca', right: '#62788c', left: '#455c70', line: '#334a5c',
    radial: ['#3b5267', '#7790a4', '#c8d9e2', '#eff5f7', '#9fb4c2', '#556d82']
  };
  const FRAME = {
    top: '#738fa7', right: '#394f66', left: '#263d55', line: '#263747',
    radial: ['#243749', '#4d657e', '#8eaac3', '#b1c5d5', '#627d95', '#354c62']
  };
  const BASE = { top: '#a9b7c3', right: '#607385', left: '#526679', line: '#42546a' };
  const DECK = { top: '#99adb8', right: '#4c6779', left: '#38596c', line: '#406070' };
  const NUT = { top: '#adc5e0', right: '#5e82af', left: '#3c608d', line: '#345275' };
  const NUT_ON = { top: '#8eadef', right: '#3e6ccc', left: '#2b51a0', line: '#294d9d' };
  const CELL = {
    top: '#aab6d0', right: '#71809f', left: '#5d6b87', line: '#4e5d7b',
    radial: ['#455670', '#7889a9', '#bcc9da', '#e3eaf2', '#9eaec6', '#5f7091']
  };
  const HINGE = {
    top: '#d0ba9b', right: '#917c64', left: '#705d4c', line: '#645545',
    radial: ['#60554d', '#9b846c', '#d7c5a9', '#f2e4cd', '#b9a184', '#74634f']
  };
  const PTFE = { top: '#fff6df', right: '#e3d4b8', left: '#d4be9d', line: '#b6a789' };
  const CONCRETE = { top: '#e3dacf', right: '#c9baaa', left: '#a39281', line: '#887969' };
  const BRACKET = { top: '#c2ccd3', right: '#748499', left: '#566782', line: '#45576a' };
  const GAUGE = { top: '#b0c0d5', right: '#64779c', left: '#526183', line: '#414e70' };
  const PLUG = { top: '#66819c', right: '#3c5168', left: '#26394d', line: '#263a4d' };
  const OCHRE = '#a75526', BLUE = '#275ed2';
  const COLS = [[-2.4, 0], [0, -2.7], [2.4, 0], [0, 2.7]];
  const COLUMN_R = .24, PLATFORM_TOP = .37, DECK_TOP = .57;
  const SPECIMEN_Z = 2.34, SPECIMEN_H = 3, SPECIMEN_W = 1;
  const HEAD_BOTTOM = SPECIMEN_Z + SPECIMEN_H + .028 + .76;
  const NUT_OPEN = DECK_TOP + 6.60, NUT_LENGTH = 1.20;
  const FOOT_OFFSET = NUT_OPEN + .20 - HEAD_BOTTOM;
  const FRAME_BOX = (() => {
    const p = [];
    for (const x of [-4.16, 4.16]) for (const y of [-4.02, 4.02]) p.push(project([x, y, 0]));
    for (const x of [-1.3, 1.3]) for (const y of [-1.3, 1.3]) p.push(project([x, y, HEAD_BOTTOM + FOOT_OFFSET + 1.89]));
    return [Math.min(...p.map(pt => pt[0])), Math.max(...p.map(pt => pt[0])), Math.min(...p.map(pt => pt[1])), Math.max(...p.map(pt => pt[1]))];
  })();

  function state(p) {
    // Timing is normalized presentation progress, not load fraction or a controller.
    // Displacement is monotonic and meets the same interface from both load paths.
    const approaching = 1 - tween(p, 0, SEAT);
    const early = range(p, SEAT, JOIN);
    const middle = range(p, JOIN, PEAK);
    const late = range(p, PEAK, END);
    const squash = .058 * early + .077 * middle + .139 * late;
    const specimenTop = SPECIMEN_Z + SPECIMEN_H - squash;
    const head = HEAD_BOTTOM + .56 * approaching - squash;
    const foot = head + FOOT_OFFSET;
    const takeup = tween(p, .37, JOIN);
    const nutTop = p >= JOIN ? foot : mix(NUT_OPEN, foot, takeup);
    const centerLoad = p <= JOIN ? .8*tween(p, SEAT, JOIN)
      : p <= PEAK ? mix(.8, 1, tween(p, JOIN, PEAK)) : mix(1, .23, tween(p, PEAK, END));
    const bypassLoad = tween(p, JOIN, .74);
    const engaged = tween(p, JOIN, JOIN+.027);
    const nutSkin = Object.fromEntries(Object.entries(NUT).map(([key, tone]) => [key, shadeBetween(tone, NUT_ON[key], .34*engaged+.66*bypassLoad)]));
    return { head, foot, nutTop, specimenTop, takeup, centerLoad, bypassLoad, engaged, nutSkin,
      damage: tween(p, PEAK - .025, END), emphasis: 1 - .28 * tween(p, END, 1) };
  }

  function createCompressionRig(canvas) {
    if (!canvas || typeof canvas.getContext !== 'function') return { render() {} };
    const ctx = canvas.getContext('2d');
    if (!ctx) return { render() {} };
    let size = 1, originX = 0, originY = 0;
    const screen = (pt) => {
      const v = project(pt);
      return [originX + size * v[0], originY + size * v[1]];
    };

    function polygon(points, fill, edge, weight = .7) {
      if (points.length < 3) return;
      ctx.beginPath();
      ctx.moveTo(...points[0]);
      points.slice(1).forEach(pt => ctx.lineTo(...pt));
      ctx.closePath();
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (edge) { ctx.lineWidth = weight; ctx.strokeStyle = edge; ctx.stroke(); }
    }

    function line(points, color, weight = .8) {
      ctx.beginPath();
      ctx.moveTo(...points[0]);
      points.slice(1).forEach(pt => ctx.lineTo(...pt));
      ctx.strokeStyle = color;
      ctx.lineWidth = weight;
      ctx.stroke();
    }

    function grad(a, b, colors) {
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) < .001) return colors[0];
      const g = ctx.createLinearGradient(...a, ...b);
      colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
      return g;
    }

    function faceFinish(p, tone, bright, low) {
      return grad(p[0], [p[0][0], p[2][1]], [bright, tone, low]);
    }

    // Chamfered plate ring is rendered back to front, independently of the center assembly.
    function block(x, y, z, w, d, h, skin, bevel = 0) {
      const b = [[x-w/2, y-d/2], [x+w/2, y-d/2], [x+w/2, y+d/2], [x-w/2, y+d/2]];
      const cap = [[x-w/2+bevel, y-d/2+bevel], [x+w/2-bevel, y-d/2+bevel],
        [x+w/2-bevel, y+d/2-bevel], [x-w/2+bevel, y+d/2-bevel]];
      const bz = b.map(([u, v]) => screen([u, v, z]));
      const rz = b.map(([u, v]) => screen([u, v, z+h-bevel]));
      const tz = cap.map(([u, v]) => screen([u, v, z+h]));
      const right = [rz[1], rz[2], bz[2], bz[1]];
      const left = [rz[2], rz[3], bz[3], bz[2]];
      polygon(right, faceFinish(right, skin.right, skin.top, skin.left), skin.line, .55);
      polygon(left, faceFinish(left, skin.left, skin.right, skin.line), skin.line, .55);
      if (bevel) {
        polygon([tz[1], tz[2], rz[2], rz[1]], grad(tz[1], rz[2], [skin.top, skin.right]), skin.line, .45);
        polygon([tz[2], tz[3], rz[3], rz[2]], grad(tz[2], rz[3], [skin.top, skin.right]), skin.line, .45);
      }
      polygon(tz, grad(tz[0], tz[2], ['#e2e9ee', skin.top, skin.top]), skin.line, .55);
      if (w > 2) line([tz[1], tz[2], tz[3]], 'rgba(240,249,255,.54)', .75);
    }

    function ring(x, y, z, r, n = 40, start = 0, extent = TAU) {
      return Array.from({ length: n + 1 }, (_, i) => {
        const a = start + extent * i / n;
        return screen([x + r * Math.cos(a), y + r * Math.sin(a), z]);
      });
    }

    function disc(x, y, z, r, color, edge, weight) {
      polygon(ring(x, y, z, r), color, edge, weight);
    }

    function round(x, y, z0, z1, r0, r1, skin) {
      if (z1 <= z0) return;
      const bottom = ring(x, y, z0, r0, 22, az - Math.PI / 2, Math.PI);
      const top = ring(x, y, z1, r1, 22, az - Math.PI / 2, Math.PI);
      const l = screen([x - cy * Math.max(r0, r1), y + cx * Math.max(r0, r1), z0]);
      const r = screen([x + cy * Math.max(r0, r1), y - cx * Math.max(r0, r1), z0]);
      polygon(bottom.concat(top.reverse()), grad(l, r, skin.radial), skin.line, .5);
      disc(x, y, z1, r1, skin.top, skin.line, .57);
      line(ring(x, y, z1, r1 * .985, 16, az - Math.PI / 2, Math.PI), 'rgba(245,250,255,.43)', .7);
    }

    function hex(x, y, z0, z1, r, skin, rotation = 0, topDetail = true) {
      const phase = Math.PI / 6 + rotation;
      const b = ring(x, y, z0, r, 6, phase);
      const t = ring(x, y, z1, r, 6, phase);
      for (let i = 0; i < 6; i++) {
        const a = phase + (i + .5) * TAU / 6;
        if (Math.cos(a - az) <= 0) continue;
        const pane = [t[i], t[i + 1], b[i + 1], b[i]];
        polygon(pane, faceFinish(pane, Math.sin(a - az) < -.08 ? skin.right : skin.left, skin.top, skin.line), skin.line, .58);
      }
      polygon(t, grad(t[3], t[0], [skin.top, '#d8e4ee', skin.top]), skin.line, .6);
      if (topDetail) {
        disc(x, y, z1+.002, r*.56, '#4c6682', '#3e596f', .65);
        disc(x, y, z1+.004, r*.46, '#859aad', 'rgba(227,241,249,.6)', .55);
      }
    }

    function axialArrow(x, y, z, length, color, alpha, up = false) {
      if (alpha < .035) return;
      const a = screen([x, y, z]), b = screen([x, y, z + length]);
      const end = up ? b : a, start = up ? a : b;
      const direction = up ? 1 : -1;
      const tip = Math.max(3, size * .21);
      ctx.save();
      ctx.globalAlpha = alpha;
      line([start, [end[0], end[1] + tip * direction * .7]], 'rgba(248,251,255,.94)', Math.max(3.4, size*.105));
      line([start, [end[0], end[1] + tip * direction * .7]], color, Math.max(1.6, size*.058));
      const head = [end, [end[0]-tip*.65,end[1]+tip*direction], [end[0]+tip*.65,end[1]+tip*direction]];
      polygon(head, color, 'rgba(248,251,255,.93)', .7);
      ctx.restore();
    }

    function platform() {
      block(0, 0, .02, 8.2, 7.92, .19, FRAME, .045);
      block(0, 0, .21, 7.84, 7.56, PLATFORM_TOP-.21, BASE, .025);
      const stripeZ = .26;
      line([screen([3.921,-3.72,stripeZ]),screen([3.921,3.78,stripeZ]),screen([-3.86,3.781,stripeZ])], '#a87642', Math.max(1.2, size*.05));
      block(0, 0, PLATFORM_TOP, 6.90, 6.90, DECK_TOP-PLATFORM_TOP, DECK, .025);
      for (const [x, y] of [[-2.45, 1.2], [2.45, 1.2], [-2.93,-2.88], [2.93,2.88]]) {
        disc(x, y, DECK_TOP+.003, .131, '#3e596a', '#c3d2d9', .72);
        disc(x, y, DECK_TOP+.004, .075, '#263f50', null);
      }
    }

    function column(x, y, s, front) {
      const footHi = DECK_TOP + .25;
      hex(x, y, DECK_TOP, footHi, .49, NUT, 0, false);
      round(x, y, footHi, footHi+.07, .32, .28, STEEL);
      const shaftTop = s.nutTop - NUT_LENGTH;
      round(x, y, footHi+.07, shaftTop+.015, COLUMN_R, COLUMN_R, STEEL);
      if (size > 23) {
        for (let i=1;i<=4;i++) {
          const z = shaftTop - .055*i;
          line(ring(x, y, z, COLUMN_R+.004, 10, az-Math.PI/2, Math.PI), 'rgba(43,64,81,.40)', .7);
        }
      }
      hex(x, y, shaftTop, s.nutTop-.038, .512, s.nutSkin, -s.takeup * Math.PI / 5, false);
      // Slightly smaller hex at cap as the specular broken edge of the machined nut.
      hex(x, y, s.nutTop-.038, s.nutTop, .491, s.nutSkin, -s.takeup * Math.PI / 5);
      if (s.engaged > 0) {
        const offset = (front ? .39 : .34) * (Math.sign(cy*x-cx*y) || 1);
        const alpha = (.20*s.engaged+.80*s.bypassLoad)*s.emphasis*(front ? .97 : .64);
        axialArrow(x + cy*offset, y - cx*offset, shaftTop-2.1, 1.5, BLUE, alpha);
      }
    }

    function hinge(z) {
      block(0, 0, z, 1.34, 1.34, .15, HINGE, .028);
      round(0, 0, z+.15, z+.29, .52, .50, HINGE);
      round(0, 0, z+.29, z+.46, .50, .34, HINGE);
      round(0, 0, z+.46, z+.61, .34, .51, HINGE);
      block(0, 0, z+.61, 1.34, 1.34, .15, HINGE, .024);
    }

    // Pseudo-randomized once: aggregate is material texture, not particle motion.
    const grain = [[], []];
    for (let i = 0, seed = 27183; i < 138; i++) {
      const rand = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
      grain[i % 2].push([.04 + rand()*.92, .02 + rand()*.96, .006 + rand()*.021, rand()]);
    }
    const fissures = [
      [[.45,.95],[.42,.81],[.53,.71],[.44,.59],[.51,.45],[.39,.32],[.46,.17]],
      [[.48,.51],[.64,.47],[.68,.39],[.82,.35],[.9,.29]],
      [[.24,.75],[.32,.65],[.28,.55],[.32,.48],[.28,.38]],
      [[.67,.89],[.62,.75],[.71,.61],[.72,.45],[.67,.33],[.78,.20]],
      [[.7,.56],[.54,.50],[.49,.41],[.36,.37],[.34,.27]]
    ];

    function specimen(s) {
      const w = SPECIMEN_W / 2;
      const tall = s.specimenTop - SPECIMEN_Z;
      const delta = (SPECIMEN_H-tall) * .21;
      const probe = (side, u, v) => {
        const swell = delta * Math.sin(Math.PI * v);
        return screen(side === 0
          ? [w+swell, (2*u-1)*(w+swell), SPECIMEN_Z+tall*v]
          : [(1-2*u)*(w+swell), w+swell, SPECIMEN_Z+tall*v]);
      };
      for (let side=0; side<2; side++) {
        const border = [];
        for (let i=0; i<=8; i++) border.push(probe(side, 0, i/8));
        for (let i=8; i>=0; i--) border.push(probe(side, 1, i/8));
        const optical = side === 0 ? ['#ad9c89', '#d5c9b9', '#e2d8ca'] : ['#91816f', '#b4a493', '#cabcaa'];
        polygon(border, grad(probe(side, 0, 0), probe(side, 1, 1), optical), CONCRETE.line, .65);
        for (const [u, v, r, tone] of grain[side]) {
          const pt = probe(side,u,v);
          ctx.beginPath();
          ctx.ellipse(...pt, Math.max(.21, r*size), Math.max(.18, r*size*.69), tone*TAU, 0, TAU);
          ctx.fillStyle = tone>.52 ? 'rgba(254,247,230,.33)' : 'rgba(69,56,41,.23)';
          ctx.fill();
        }
        const paths = side === 0 ? fissures.slice(0, 3) : fissures.slice(3);
        paths.forEach((path, i) => {
          const shown = clamp((s.damage - i*.12) * 1.35);
          if (shown <= .014) return;
          const end = shown*(path.length-1);
          const stop = Math.floor(end);
          const crack = path.slice(0, stop+1).map(([u,v]) => probe(side, u, v));
          if (stop+1 < path.length) crack.push(probe(side, mix(path[stop][0], path[stop+1][0], end-stop), mix(path[stop][1], path[stop+1][1], end-stop)));
          if (crack.length > 1) {
            line(crack.map(([x,y]) => [x+.6,y+.3]), 'rgba(244,233,210,.62)', .9);
            line(crack, `rgba(71,53,42,${.35 + .51*shown})`, .54 + .72*shown);
          }
        });
      }
      polygon([probe(0,0,1),probe(0,1,1),probe(1,1,1),screen([-w,-w,s.specimenTop])], CONCRETE.top, CONCRETE.line, .55);
    }

    function measure(s) {
      const lo = SPECIMEN_Z + .49, hi = s.specimenTop - .42;
      for (const z of [lo, hi]) {
        const h = .10, reach = .60;
        // Two visible sides of the enclosing measurement collars, not bearing plates.
        block(reach, 0, z, .13, 1.32, h, BRACKET, .015);
        block(0, reach, z, 1.31, .13, h, BRACKET, .015);
        for (const side of [-.35,.35]) {
          block(reach+.071, side, z+.022, .067, .12, .061, PLUG, .01);
          block(side, reach+.071, z+.022, .12, .067, .061, PLUG, .01);
        }
      }
      // Bodies stay attached to the upper bracket while the lower core follows the lower bracket.
      for (const [x, y] of [[.76, -.19], [.28, .76]]) {
        const tip = hi-.38, butt = tip-.94;
        block(x, y, lo+.1, .20, .17, .095, BRACKET, .012);
        block(x, y, hi-.12, .20, .18, .126, BRACKET, .012);
        round(x, y, lo+.1, butt+.08, .034, .034, STEEL);
        round(x, y, tip-.01, hi-.07, .04, .04, STEEL);
        block(x,y,butt,.137,.137,tip-butt,GAUGE,.021);
        const a = screen([x+.070,y+.048,butt+.09]);
        const b = screen([x+.070,y+.048,tip-.09]);
        line([a,b], '#c6d7ec', .9);
      }
    }

    function assembly(s) {
      // This cell is below the LOWER hinge; the four bypass columns seat directly on the deck.
      round(0, 0, DECK_TOP, .66, 2.04, 2.05, FRAME);
      round(0, 0, .66, 1.31, 2.05, 2.05, CELL);
      round(0, 0, 1.31, 1.39, 2.05, 1.98, CELL);
      disc(0, 0, 1.392, 1.54, '#8496b2', '#637894', .64);
      for (const a of [az-.86, az+.73, az+Math.PI]) {
        const x = 1.77*Math.cos(a), y = 1.77*Math.sin(a);
        disc(x,y,1.395,.092,'#536a88','#dae2eb',.67);
        line([screen([x-.032,y-.02,1.399]),screen([x+.033,y+.021,1.399])], '#c3d1e1', .66);
      }
      round(0, 0, 1.39, 1.555, .91, .86, CELL);
      block(.98, 1.68, .69, .58, .43, .40, PLUG, .036);
      block(.98, 1.901, .82, .34, .035, .10, BRACKET, .009);
      const wire = [[1.15,1.91,.75],[1.24,2.02,.71],[1.36,2.13,.61],[1.66,2.3,.595],[2.11,2.29,.58],[2.37,2.1,.58],[2.57,2.08,.576]].map(screen);
      line(wire, '#263e51', Math.max(1, size*.043));
      line(wire.map(([x,y]) => [x,y-.34]), '#8393a5', .49);
      hinge(1.555);
      block(0,0,2.315,1.08,1.08,.025,PTFE);
      specimen(s);
      measure(s);
      block(0,0,s.specimenTop,1.09,1.09,.028,PTFE);
      hinge(s.specimenTop+.028);
      // Two opposing glyphs on the center line's upper/lower fittings, not a voltage readout.
      const mx = .62, my = .61;
      const alpha = Math.pow(s.centerLoad,.67)*s.emphasis;
      axialArrow(mx, my, s.specimenTop+.10, .66, OCHRE, alpha);
      axialArrow(mx, my, 1.56, .67, OCHRE, alpha, true);
    }

    function pressureHead(s) {
      // Central nose extends below the four landing pads, so the specimen is seated FIRST.
      // The crosshead and its pads translate together; no independent servo animation.
      const z = s.foot;
      block(0, 0, s.head, 1.47, 1.47, .15, STEEL, .025);
      round(0,0,s.head+.15,z+.035,.68,.71,FRAME);
      for (const [x,y] of COLS) round(x, y, z, z+.146, .478, .50, STEEL);
      block(0,0,z+.143,5.89,6.39,.31,FRAME,.060);
      block(0,0,z+.45,5.62,5.96,.155,STEEL,.045);
      // Cap is a simplified loading interface, not an assertion of actual actuator placement.
      round(0,0,z+.601,z+.70,1.19,1.17,FRAME);
      round(0,0,z+.70,z+.98,1.02,1.02,STEEL);
      round(0,0,z+.98,z+1.18,.80,.80,FRAME);
    }

    function backdrop(width, height) {
      ctx.fillStyle = grad([width*.33,0],[width*.67,height],['#f2f6f7','#edf3f6','#e4ebf1']);
      ctx.fillRect(0,0,width,height);
      const floorY = screen([0,0,0])[1];
      // Ghosted projection grid and contact shadow put the apparatus on a real visual plane.
      ctx.save();
      ctx.globalAlpha = .65;
      for (let i=-10; i<=10; i++) {
        const color = i % 5 ? 'rgba(96,126,148,.14)' : 'rgba(96,126,148,.22)';
        line([screen([i,-12,-.05]),screen([i,12,-.05])], color, .64);
        line([screen([-12,i,-.05]),screen([12,i,-.05])], color, .64);
      }
      ctx.restore();
      ctx.save();
      ctx.translate(0, floorY*.67);
      ctx.scale(1,.33);
      // The gradient is created in the scaled context to maintain the projected ellipse.
      const shade = ctx.createRadialGradient(originX+size*.18,floorY+size*.55,0,originX+size*.18,floorY+size*.55,size*5.72);
      shade.addColorStop(0,'rgba(28,45,59,.34)');
      shade.addColorStop(.66,'rgba(32,52,73,.17)');
      shade.addColorStop(1,'rgba(32,52,73,0)');
      ctx.fillStyle=shade;
      ctx.fillRect(originX-size*5.8,floorY-size*5.2,size*12,size*11.5);
      ctx.restore();
    }

    return { render(progress) {
      // Main site owns CSS and the ResizeObserver; the backing resolution follows CSS size + DPR.
      const bounds = canvas.getBoundingClientRect();
      const width = bounds.width, height = bounds.height;
      if (!(width > 0 && height > 0)) return;
      const dpr = window.devicePixelRatio || 1;
      const bw = Math.max(1,Math.round(width*dpr)), bh = Math.max(1,Math.round(height*dpr));
      if (canvas.width !== bw) canvas.width = bw;
      if (canvas.height !== bh) canvas.height = bh;
      ctx.setTransform(bw/width,0,0,bh/height,0,0);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const [minX,maxX,minY,maxY] = FRAME_BOX;
      const insetX = width < 360 ? .956 : .91;
      size = Math.min(width*insetX/(maxX-minX),height*.948/(maxY-minY));
      originX = (width-size*(maxX+minX))/2;
      originY = (height-size*(maxY+minY))/2;
      const s = state(Number.isFinite(progress) ? clamp(progress) : 0);
      backdrop(width,height);
      platform();
      for (let i=0;i<2;i++) column(...COLS[i],s,false);
      assembly(s);
      for (let i=2;i<4;i++) column(...COLS[i],s,true);
      pressureHead(s);
    } };
  }

  window.createCompressionRig = createCompressionRig;
})();
