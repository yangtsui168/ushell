/* Projected X/Y inspection gantry. Coordinates: X right, Y toward the viewer, Z up. */
(function () {
  'use strict';

  const EYE = [5.1, 16.9, 13.9];
  const LOOK = [0, 0, 2.04];
  const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
  const FRAME_X = 4.42, FRAME_Y = 2.85, RAIL_Z = 3.9;
  const BED_X = 3.91, BED_Y = 2.5, DECK_Z = 0.68;
  const GRID_X = 3.69, GRID_Y = 2.28;
  const BLUE = '#1264c2';
  const clamp = (number, fallback) => Number.isFinite(number) ? Math.max(0, Math.min(1, number)) : fallback;
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const difference = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const scale = (a, t) => [a[0] * t, a[1] * t, a[2] * t];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (a) => scale(a, 1 / Math.hypot(...a));
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const toward = unit(difference(LOOK, EYE));
  const cameraRight = unit(cross(Z, toward));
  const cameraUp = cross(toward, cameraRight);

  function project(point) {
    const ray = difference(point, EYE), depth = dot(ray, toward);
    return [dot(ray, cameraRight) / depth, -dot(ray, cameraUp) / depth];
  }

  const fixed = [];
  let target = fixed;

  function face(points, normal, skin, detail, axis) {
    if (normal && dot(normal, difference(EYE, points[0])) <= 0) return;
    let n = normal || unit(cross(difference(points[1], points[0]), difference(points[2], points[0])));
    if (dot(n, difference(EYE, points[0])) < 0) n = scale(n, -1);
    target.push({ points, normal: n, plane: dot(n, points[0]), skin, detail, axis, screen: points.map(project) });
  }

  function meshBox(origin, axes, widths, skin, styles) {
    // Faces use local U/V coordinates; finishes follow real edges under projection.
    const point = (p) => add(origin, add(scale(axes[0], p[0]), add(scale(axes[1], p[1]), scale(axes[2], p[2]))));
    for (let a = 0; a < 3; a++) {
      const u = (a + 1) % 3, v = (a + 2) % 3;
      for (let sign = -1; sign < 2; sign += 2) {
        const normal = scale(axes[a], sign);
        const at = (i, j) => {
          const p = [0, 0, 0];
          p[a] = sign * widths[a] / 2;
          p[u] = i * widths[u] / 2;
          p[v] = j * widths[v] / 2;
          return point(p);
        };
        const points = [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)];
        if (dot(normal, difference(EYE, points[0])) <= 0) continue;
        const appearance = styles && styles(a, sign, u, v);
        face(points, normal, (appearance && appearance.skin) || skin, appearance && appearance.detail, appearance && appearance.axis);
      }
    }
  }

  function box(x, y, z, dx, dy, dz, skin, styles) {
    meshBox([x, y, z], [X, Y, Z], [dx, dy, dz], skin, styles);
  }

  function gradient(ctx, a, b, stops) {
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-7) return stops[0];
    const g = ctx.createLinearGradient(...a, ...b);
    stops.forEach((color, index) => g.addColorStop(index / (stops.length - 1), color));
    return g;
  }

  function skin(stops, edge) { return { stops, edge }; }
  const AL = skin(['#6a7681', '#dce2e7', '#a9b4bf', '#f3f6f7', '#8d9ba7'], 'rgba(55,68,82,.48)');
  const AL_TOP = skin(['#a7b3bd', '#f6f8f9', '#cbd4dc', '#e7ebee'], 'rgba(90,106,120,.42)');
  const BRUSHED = skin(['#53616e', '#aebbc7', '#f4f7f8', '#9daab6', '#788896'], 'rgba(57,73,87,.55)');
  const DARK = skin(['#101721', '#303c48', '#171f2a'], 'rgba(9,17,24,.70)');
  const RAIL = skin(['#263340', '#748594', '#222d37'], 'rgba(25,38,51,.67)');
  const CAMERA = skin(['#171e28', '#414c5a', '#212b37', '#131b25'], 'rgba(5,13,25,.85)');
  const BLUE_METAL = skin(['#102c50', '#2e79cc', '#184c85'], 'rgba(21,55,97,.75)');
  const PAD = skin(['#51606b', '#8f9da7', '#586672'], 'rgba(53,66,79,.55)');
  const GROUT = skin(['#889299', '#a6afb4', '#c6cdd1'], 'rgba(89,103,112,.51)');
  const FOV_SIDE = skin(['rgba(49,157,255,.20)', 'rgba(54,146,241,.095)', 'rgba(70,153,241,.028)']);
  const FOV_FRONT = skin(['rgba(42,126,228,.11)', 'rgba(63,152,238,.035)']);

  function polyPath(ctx, points, close) {
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
    if (close) ctx.closePath();
  }

  function stroke(ctx, points, color, width, dash, close) {
    polyPath(ctx, points, close);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    if (dash) ctx.setLineDash(dash);
    ctx.stroke();
    if (dash) ctx.setLineDash([]);
  }

  function flat(ctx, points, color) {
    polyPath(ctx, points, true);
    ctx.fillStyle = color;
    ctx.fill();
  }

  function disc(ctx, point, radius, color) {
    ctx.beginPath();
    ctx.arc(...point, radius, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }

  function annotation(ctx, text, point, size, color, weight, align) {
    // Draw text at a normal font size, then scale it into the projected view.
    ctx.save();
    ctx.translate(...point);
    ctx.scale(.001,.001);
    ctx.font = `${weight} ${size}px Consolas, monospace`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(text,0,0);
    ctx.restore();
  }

  function gridPoint(corners, u, v) {
    return mix(mix(corners[0], corners[1], u), mix(corners[3], corners[2], u), v);
  }

  function discs(ctx, centers, radius, color, dx=0, dy=0) {
    ctx.beginPath();
    for (const [x,y] of centers) {
      ctx.moveTo(x+dx+radius,y+dy);
      ctx.arc(x+dx,y+dy,radius,0,2*Math.PI);
    }
    ctx.fillStyle=color;
    ctx.fill();
  }

  function fasteners(ctx, points, bits, radius) {
    const centers=bits.map(([u,v])=>project(gridPoint(points,u,v)));
    discs(ctx,centers,radius*1.16,'#44515b');
    discs(ctx,centers,radius*.91,'#dde5eb',-radius*.13,-radius*.2);
    discs(ctx,centers,radius*.43,'#596873');
  }

  function trim(mainAxis, slots, fastenerCount) {
    return (a, sign, u) => {
      if (a === mainAxis) return;
      const alongU = u === mainAxis;
      return {
        skin: a === 2 ? AL_TOP : AL,
        axis: alongU ? 1 : 0,
        detail(ctx, points) {
          const at = (length, crossSection) => project(gridPoint(points, alongU ? length : crossSection, alongU ? crossSection : length));
          slots.forEach((p) => {
            stroke(ctx, [at(.009, p), at(.991, p)], 'rgba(47,62,77,.63)', .00092);
            stroke(ctx, [at(.011, p + .057), at(.989, p + .057)], 'rgba(249,252,255,.70)', .00051);
          });
          if (fastenerCount && a === 2) {
            const holes=Array.from({length:fastenerCount},(_,i)=>at((i+.5)/fastenerCount,.46));
            discs(ctx,holes,.00068,'#536374');
          }
        }
      };
    };
  }

  function brace(a, b, planeNormal) {
    const axis = unit(difference(b, a));
    const normal = unit(cross(planeNormal, axis));
    meshBox(mix(a, b, .5), [axis, normal, planeNormal], [Math.hypot(...difference(b, a)), .19, .11], AL, trim(0, [.42]));
    [0.09, 0.91].forEach((t) => {
      const p = mix(a, b, t);
      box(...p, .17, .17, .17, AL_TOP, plate);
    });
  }

  const fourBolts = [[.17,.17], [.83,.17], [.17,.83], [.83,.83]];
  function plate() { return { detail: (ctx, p) => fasteners(ctx, p, fourBolts, .00145) }; }
  function bridgeEnd() { return { detail: (ctx, p) => fasteners(ctx, p, fourBolts, .00135) }; }

  function railProfile(ctx, points, axis, count) {
    const at = (length, across) => project(gridPoint(points, axis ? length : across, axis ? across : length));
    stroke(ctx, [at(.01,.26), at(.99,.26)], 'rgba(224,232,237,.82)', .00065);
    const holes=Array.from({length:count},(_,i)=>at((i+.5)/count,.56));
    discs(ctx,holes,.00077,'#b9c5d0');
  }

  function rampSkin(palette, axis, count) {
    return (a, sign, u) => a === 2 || a === 1 ? {
      skin: palette, axis,
      detail: (ctx, p) => railProfile(ctx, p, u === axis, count)
    } : null;
  }

  function cylinder(x, y, base, height, radius, material, cap, resolution) {
    const n = resolution || 22;
    const ring = [];
    for (let i = 0; i < n; i++) {
      const angle = Math.PI * 2 * i / n;
      ring.push([x + radius * Math.cos(angle), y + radius * Math.sin(angle), base]);
    }
    const lift = (p) => add(p, [0, 0, height]);
    for (let i = 0; i < n; i++) {
      const a = ring[i], b = ring[(i + 1) % n];
      const normal = unit([a[0] + b[0] - 2*x, a[1] + b[1] - 2*y, 0]);
      const lambert = (dot(normal, unit([-.25, 1, .3])) + 1) / 2;
      const hot = Math.pow(lambert, 4);
      face([a,b,lift(b),lift(a)], normal, skin([
        `rgb(${material + 29*hot | 0},${material + 6 + 32*hot | 0},${material + 14 + 39*hot | 0})`,
        `rgb(${material + 11 + 41*hot | 0},${material + 19 + 39*hot | 0},${material + 27 + 38*hot | 0})`
      ]), null, 1);
    }
    face(ring.map(lift), Z, cap || DARK);
  }

  function makeStatic() {
    for (const x of [-FRAME_X, FRAME_X]) {
      for (const y of [-FRAME_Y, FRAME_Y]) {
        box(x, y, .041, .64, .67, .082, DARK);
        box(x, y, .104, .61, .64, .105, BRUSHED, plate);
        box(x, y, (RAIL_Z - .09)/2, .35, .35, RAIL_Z - .35, AL, trim(2, [.27,.63]));
        box(x, y, .29, .415, .415, .22, AL, (a) => a === 2 ? null : plate());
        box(x, y, RAIL_Z - .21, .42, .42, .12, DARK, plate);
        brace([x, y, RAIL_Z - 1.1], [x, y * .65, RAIL_Z - .22], X);
        if (y < 0) brace([x, y, RAIL_Z - 1.04], [x * .78, y, RAIL_Z - .23], Y);
      }
      box(x, 0, RAIL_Z, .37, 2*FRAME_Y + .54, .33, AL, trim(1, [.29,.60], 28));
      box(x, 0, RAIL_Z + .183, .125, 2*FRAME_Y + .31, .052, RAIL, rampSkin(RAIL, 1, 27));
      for (const y of [-FRAME_Y-.22, FRAME_Y+.22]) box(x, y, RAIL_Z + .047, .415, .17, .275, DARK, bridgeEnd);
      box(x, -FRAME_Y-.29, RAIL_Z + .09, .38, .35, .36, CAMERA, bridgeEnd);
    }
    box(0, -FRAME_Y, RAIL_Z - .15, 2*FRAME_X-.24, .27, .27, AL, trim(0, [.40]));
    for (const x of [-3.23, 0, 3.23]) {
      for (const y of [-2.28, 2.28]) {
        box(x,y,.045,.56,.65,.09,PAD, plate);
        box(x,y,.197,.345,.32,.26,AL,trim(2,[.44]));
      }
    }
    box(0, 0, .365, 2*BED_X-.07, 2*BED_Y-.07, .14, DARK);
    // Structural UHPC inset and stainless upstands, built separately to keep shadows and edge reflections physical.
    box(0, 0, .53, 2*BED_X-.17, 2*BED_Y-.17, .296, GROUT, (a, sign, u) => {
      if (a === 2 && sign === 1) return { skin: GROUT, detail: deckBase };
      return { detail: frontGrain, axis: u === 2 ? 0 : 1 };
    });
    for (const x of [-BED_X, BED_X]) {
      box(x, 0, .563, .105, 2*BED_Y+.05, .39, BRUSHED, (a, s, u) => ({skin: a === 2 ? AL_TOP : BRUSHED, detail: a !== 2 ? rimBrushed : null, axis: u === 2 ? 0 : 1}));
    }
    box(0, -BED_Y, .563, 2*BED_X-.08, .105, .39, BRUSHED, (a) => ({skin: a === 2 ? AL_TOP : BRUSHED, detail: a !== 2 ? rimBrushed : null, axis: 0}));
    // Front section window exposes UHPC aggregate, framed in folded stainless.
    box(-2.72, BED_Y, .53, 2.30, .105, .32, BRUSHED, () => ({detail: rimBrushed, axis: 0}));
    box(1.18, BED_Y, .393, 5.48, .105, .045, BRUSHED);
    box(1.18, BED_Y, .678, 5.48, .105, .052, AL_TOP);
  }

  function noise(seed, count) {
    let s = seed;
    function random() { s = (Math.imul(s,1664525)+1013904223) >>> 0; return s / 4294967296; }
    return Array.from({length:count}, () => [random(),random(),random(),random()]);
  }
  const deckNoise = noise(4217, 765);
  const faceNoise = noise(6731, 275);

  function grain(ctx, points, samples, darken) {
    const tones = darken ? ['#505e69','#e9eef0','#798891'] : ['#8d9aa3','#e9edf0','#a8b4bd'];
    for (let i = 0; i < tones.length; i++) {
      ctx.fillStyle = tones[i];
      ctx.globalAlpha = darken ? .64 : .45;
      ctx.beginPath();
      for (let j = i; j < samples.length; j += tones.length) {
        const [u,v,a,b] = samples[j];
        const s = project(gridPoint(points,u,v));
        const r = (darken ? .0012 : .0009) * (.27 + a*a);
        ctx.rect(s[0],s[1],r*(.9+b),r*.58);
      }
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function rimBrushed(ctx, points) {
    // Tangential hairlines read as a directional brushed metal finish, not a texture file.
    for (let k = 1; k < 9; k++) {
      const v = k/9;
      stroke(ctx, [project(gridPoint(points,.01,v)),project(gridPoint(points,.99,v))], k%3 ? 'rgba(255,255,255,.22)' : 'rgba(62,81,99,.14)', .00036);
    }
  }

  function frontGrain(ctx, points) { grain(ctx, points, faceNoise, true); }

  function deckBase(ctx, points) {
    const p = points.map(project);
    const base = gradient(ctx, p[0], p[2], ['#aeb9c2','#dce2e5','#bbc7d0','#cbd2d8']);
    flat(ctx, p, base);
    grain(ctx, points, deckNoise, false);
  }

  function worldRect(x0, y0, x1, y1, z) {
    return [[x0,y0,z],[x1,y0,z],[x1,y1,z],[x0,y1,z]];
  }

  function cell(index) {
    const col = index % 4, row = Math.floor(index / 4);
    const x0 = -GRID_X + col * GRID_X / 2, y0 = -GRID_Y + row * 2 * GRID_Y / 3;
    return [x0, y0, x0 + GRID_X / 2, y0 + 2 * GRID_Y / 3];
  }

  function deckState(ctx, state) {
    const z = DECK_Z + .001;
    const rectangle = (bound, color, inset) => {
      const [x0,y0,x1,y1] = bound;
      flat(ctx,worldRect(x0+inset,y0+inset,x1-inset,y1-inset,z).map(project),color);
    };
    for (let i = 0; i < 12; i++) {
      const active = i === state.index, flagged = state.flags.has(i);
      if (flagged) rectangle(cell(i),'rgba(174,92,46,.20)',.023);
      else if (state.done.has(i)) rectangle(cell(i),'rgba(49,110,158,.16)',.023);
      if (active) rectangle(cell(i),state.phase === 'capture' ? 'rgba(40,141,242,.32)' : 'rgba(46,125,216,.24)',.023);
    }
    const dash = [.0041,.0026];
    for (let i = 0; i <= 4; i++) {
      const x = -GRID_X + i * GRID_X / 2;
      stroke(ctx,[[x,-GRID_Y,z],[x,GRID_Y,z]].map(project),'rgba(249,252,255,.79)',.00162,dash);
      stroke(ctx,[[x,-GRID_Y,z],[x,GRID_Y,z]].map(project),'rgba(37,96,167,.88)',.00089,dash);
    }
    for (let i = 0; i <= 3; i++) {
      const y = -GRID_Y + i * 2 * GRID_Y / 3;
      stroke(ctx,[[-GRID_X,y,z],[GRID_X,y,z]].map(project),'rgba(249,252,255,.79)',.00162,dash);
      stroke(ctx,[[-GRID_X,y,z],[GRID_X,y,z]].map(project),'rgba(37,96,167,.88)',.00089,dash);
    }
    for (let i = 0; i < 12; i++) {
      const bounds = cell(i), [x0,y0,x1,y1] = bounds;
      const current = i === state.index, flagged = state.flags.has(i), completed = state.done.has(i);
      if (current || flagged) {
        const margin = .07, size = .25, ink = flagged ? '#a14f2c' : '#096acf';
        for (const [x,y,dx,dy] of [[x0+margin,y0+margin,1,1],[x1-margin,y0+margin,-1,1],[x1-margin,y1-margin,-1,-1],[x0+margin,y1-margin,1,-1]]) {
          stroke(ctx,[[x+dx*size,y,z],[x,y,z],[x,y+dy*size,z]].map(project),'rgba(246,252,255,.8)',.0035);
          stroke(ctx,[[x+dx*size,y,z],[x,y,z],[x,y+dy*size,z]].map(project),ink,.00196);
        }
      }
      const label = project([x0+.11,y1-.16,z]);
      annotation(ctx,`${'ABC'[Math.floor(i/4)]}${i%4+1}`,label,7.7,flagged ? '#76351e' : current ? '#074f9b' : '#34495c',current ? 700 : 600,'left');
      if (completed || flagged) {
        const center = project([x1-.13,y1-.15,z]);
        disc(ctx,center,.0035,flagged ? '#a24d2b' : '#336d96');
        if (flagged) {
          const [a,b] = center;
          stroke(ctx,[[a,b-.00165],[a,b+.00033]],'#fff',.00062);
          disc(ctx,[a,b+.0015],.00037,'#fff');
        } else {
          const [a,b] = center;
          stroke(ctx,[[a-.0016,b],[a-.00045,b+.0011],[a+.00162,b-.00113]],'#fff',.00068);
        }
      }
    }
  }

  function makeBridge(px, py, phase) {
    const z = RAIL_Z + .16;
    box(0, py, z, 2*FRAME_X+.26, .375, .255, AL, trim(0,[.28,.58],30));
    box(0, py+.214, z, 2*FRAME_X+.08, .07, .088, RAIL, rampSkin(RAIL,0,35));
    box(0, py-.15, z+.147, 2*FRAME_X-.19, .095, .046, RAIL, rampSkin(RAIL,0,28));
    for (const x of [-FRAME_X,FRAME_X]) {
      box(x,py,z+.003,.45,.67,.36,DARK,bridgeEnd);
      box(x,py,z+.207,.49,.70,.055,AL_TOP,bridgeEnd);
      box(x,py-.32,z-.04,.44,.27,.28,CAMERA,bridgeEnd);
    }
    // Segmented drag chain travels with the bridge and follows the head along X.
    const back = py - .31, anchor = .10, traveler = px + .12;
    // The U-bend translates at half carriage speed, keeping the two cable runs' total length fixed.
    const bend = (anchor + traveler) / 2 - 2.03;
    function links(from, to, offset, chipZ) {
      const d = to-from, n = Math.ceil(Math.abs(d)/.19);
      if (n < 1) return;
      for (let i=0;i<n;i++) {
        const x = from+d*(i+.5)/n;
        box(x,back+offset,chipZ,Math.max(.038,Math.abs(d)/n-.013),.12,.09,DARK,(a,sign,u) => {
          if (a !== 2) return;
          return { detail: (ctx,p) => stroke(ctx,[project(gridPoint(p,.20,.50)),project(gridPoint(p,.78,.50))],'#8799aa',.00054) };
        });
      }
    }
    links(bend,anchor,0,z+.15);
    links(bend,traveler,0,z+.32);
    box(anchor,back+.059,z+.11,.124,.252,.057,RAIL);
    box(traveler,back+.13,z+.32,.19,.30,.075,DARK);
    for (let i=0;i<6;i++) {
      const angle = (i+.5)*Math.PI/6;
      const bx = bend - .123*Math.sin(angle), bz = z+.235 - .095*Math.cos(angle);
      meshBox([bx,back,bz],[[Math.cos(angle),0,-Math.sin(angle)],Y,[Math.sin(angle),0,Math.cos(angle)]],[.066,.12,.08],DARK);
    }
    const mountY = py + .09;
    box(px, mountY, z+.055, .59,.60,.39, DARK, bridgeEnd);
    box(px, mountY, z+.263, .57,.53,.047, AL_TOP, bridgeEnd);
    box(px, py+.095, z-.19, .42,.374,.18, AL, bridgeEnd);
    box(px-.152, py+.14, z-.36, .067,.09,.34, AL_TOP);
    box(px+.152, py+.14, z-.36, .067,.09,.34, AL_TOP);
    box(px, py+.077, z-.499, .44,.40,.10, AL_TOP, bridgeEnd);
    box(px, py, z-.73, .415,.39,.39, CAMERA, (a, sign, u) => a === 2 ? bridgeEnd() : {
      detail(ctx,p) {
        const acrossZ = u !== 2;
        const at = (x,v) => project(gridPoint(p,acrossZ ? x:v,acrossZ ? v:x));
        for (let i=0;i<4;i++) {
          const v=.16+i*.13;
          stroke(ctx,[at(.13,v),at(.87,v)],'rgba(8,15,26,.66)',.00102);
          stroke(ctx,[at(.14,v+.03),at(.86,v+.03)],'rgba(139,155,172,.34)',.00048);
        }
        disc(ctx,at(.72,.78),.00165,phase === 'capture' ? '#b9efff' : '#76bff6');
      }
    });
    box(px,py,z-.942,.421,.397,.075,BLUE_METAL);
    cylinder(px,py,z-1.04,.113,.137,26);
    cylinder(px,py,z-1.16,.134,.141,21);
    cylinder(px,py,z-1.194,.042,.149,37);
    cylinder(px,py,z-1.239,.052,.134,19);
    return z-1.239;
  }

  function makeFov(px, py, lens, state) {
    if (state.phase === 'done') return;
    const z = DECK_Z + .013;
    const live = state.phase === 'capture';
    const found = state.phase === 'result' && state.flags.has(state.index);
    const primary = state.phase === 'capture' || state.phase === 'infer';
    const halfX = live ? .77 : .68, halfY = live ? .61 : .54;
    const top = worldRect(px-.059,py-.047,px+.059,py+.047,lens-.009);
    const foot = worldRect(px-halfX,py-halfY,px+halfX,py+halfY,z);
    const clear = state.phase === 'move' || state.phase === 'idle';
    const skinA = !clear ? FOV_SIDE : skin(['rgba(45,143,254,.105)','rgba(66,151,248,.039)','rgba(53,134,220,.012)']);
    // The open frustum points down the optical axis; no simulated camera or hardware is accessed.
    for (let i=0;i<4;i++) {
      const j=(i+1)%4;
      face([top[i],top[j],foot[j],foot[i]],null,i%2 === 0 ? skinA : FOV_FRONT);
    }
    const intensity = live ? .37 + .31*Math.exp(-state.progress*4.5) : primary ? .2 : .105;
    const illuminated=worldRect(Math.max(-BED_X+.083,px-halfX),Math.max(-BED_Y+.083,py-halfY),
      Math.min(BED_X-.083,px+halfX),Math.min(BED_Y-.083,py+halfY),z);
    face(illuminated,Z,skin([`rgba(48,151,255,${intensity})`]), (ctx, p) => {
      const screen = p.map(project);
      stroke(ctx, screen, found ? 'rgba(148,75,46,.70)' : 'rgba(16,97,188,.59)', .00087, [.0022,.0019], true);
      const shouldFlash = live ? (.38 + .54 * Math.exp(-5*state.progress)) : 0;
      if (shouldFlash) flat(ctx,screen,`rgba(244,252,255,${shouldFlash * .49})`);
      if (primary || state.phase === 'result') {
        const a = project([px,py-.13,z]), b = project([px,py+.13,z]), c = project([px-.13,py,z]), d = project([px+.13,py,z]);
        stroke(ctx,[a,b],'rgba(250,254,255,.95)',.00113);
        stroke(ctx,[c,d],'rgba(250,254,255,.95)',.00113);
      }
    });
  }

  // BSP painter ordering: split faces against genuine world-space planes so rails,
  // lens and overlay remain correctly occluded even when the carriage crosses them.
  const EPSILON=1e-6;

  function choosePlane(list) {
    if (list.length<7) return 0;
    let chosen=0, best=Infinity;
    const step=Math.max(1,Math.floor(list.length/7));
    for (let k=0;k<list.length;k+=step) {
      const {normal:n,plane}=list[k].face;
      let area=0, spread=0;
      for (const part of list) {
        let pos=false, neg=false;
        for (const p of part.points) {
          const d=dot(n,p)-plane;
          if (d>EPSILON) pos=true;
          if (d< -EPSILON) neg=true;
          if (pos && neg) break;
        }
        if (pos && neg) area+=1+Math.abs(part.weight)*25;
        else if (pos) spread++;
        else if (neg) spread--;
      }
      const cost=area*8+Math.abs(spread)*.45;
      if (cost<best) { chosen=k; best=cost; }
      if (cost<=.45) break;
    }
    return chosen;
  }

  function splitOrder(ctx, list) {
    if (!list.length) return;
    const pick=choosePlane(list);
    const first=list[pick].face, plane=first.plane, n=first.normal;
    const front=[], back=[], aligned=[];
    for (let i=0;i<list.length;i++) {
      const part=list[i];
      if (i===pick) { aligned.push(part); continue; }
      const values=part.points.map((p)=>dot(n,p)-plane);
      const pos=values.some((v)=>v>EPSILON), neg=values.some((v)=>v< -EPSILON);
      if (!pos && !neg) { aligned.push(part); continue; }
      if (!neg) { front.push(part); continue; }
      if (!pos) { back.push(part); continue; }
      const a=[], b=[];
      for (let j=0;j<values.length;j++) {
        const k=(j+1)%values.length, d=values[j], e=values[k], p=part.points[j];
        if (d>=-EPSILON) a.push(p);
        if (d<=EPSILON) b.push(p);
        if ((d>EPSILON && e< -EPSILON) || (d< -EPSILON && e>EPSILON)) {
          const q = mix(p,part.points[k],d/(d-e));
          a.push(q); b.push(q);
        }
      }
      if (a.length>2) front.push({face:part.face,points:a,weight:part.weight/2});
      if (b.length>2) back.push({face:part.face,points:b,weight:part.weight/2});
    }
    splitOrder(ctx,back);
    aligned.forEach((part)=>paintFace(ctx,part));
    splitOrder(ctx,front);
  }

  function paintFace(ctx, part) {
    const f=part.face, split=part.points!==f.points, s=f.screen;
    if (split) {
      ctx.save();
      // Clip the complete face; material highlights and hardware details stay continuous.
      polyPath(ctx,part.points.map(project),true);
      ctx.clip();
    }
    const stops=f.skin.stops;
    // Gradients across the narrow profile dimension visually separate the brushed planes.
    const end = s[f.axis === 1 ? s.length-1 : 1];
    flat(ctx,s,stops.length === 1 ? stops[0] : gradient(ctx,s[0],end,stops));
    if (f.skin.edge) stroke(ctx,s,f.skin.edge,.00055,null,true);
    if (f.detail) f.detail(ctx,f.points);
    if (split) ctx.restore();
  }

  function floor(ctx) {
    const z=-.016;
    const bottom=project([0,3.8,z]), top=project([0,-3.8,z]);
    for (let i=-7;i<=7;i++) {
      const x=i*.88;
      stroke(ctx,[[x,-3.64,z],[x,4.17,z]].map(project),'rgba(96,122,144,.14)',.00038);
    }
    for (let i=-5;i<=5;i++) {
      const y=i*.77;
      stroke(ctx,[[-5.82,y,z],[5.82,y,z]].map(project),'rgba(96,122,144,.14)',.00038);
    }
    flat(ctx,worldRect(-5.82,-3.8,5.82,4.05,z).map(project),gradient(ctx,top,bottom,['rgba(244,247,249,.26)','rgba(238,242,245,.11)','rgba(231,237,241,.16)']));
    // Projected contact-shadow layers, kept soft without temporary images or canvas filters.
    const shadows = [[0,.02,4.13,2.66,.026]];
    for (const x of [-FRAME_X,FRAME_X]) for (const y of [-FRAME_Y,FRAME_Y]) shadows.push([x+.06,y+.06,.36,.37,.042]);
    for (const [x,y,rx,ry,alpha] of shadows) {
      const center=project([x,y,0]);
      const right=project([x+rx,y,0]), near=project([x,y+ry,0]);
      ctx.save();
      ctx.transform(right[0]-center[0],right[1]-center[1],near[0]-center[0],near[1]-center[1],...center);
      const g=ctx.createRadialGradient(0,0,.14,0,0,1.37);
      g.addColorStop(0,`rgba(42,56,69,${alpha*5.8})`);
      g.addColorStop(.72,`rgba(42,56,69,${alpha*3.2})`);
      g.addColorStop(1,'rgba(42,56,69,0)');
      ctx.fillStyle=g;
      ctx.fillRect(-1.4,-1.4,2.8,2.8);
      ctx.restore();
    }
    const origin = [-4.79,3.61,.012];
    [['X',X],['Y',Y]].forEach(([name,axis]) => {
      const end = add(origin,scale(axis,.48)), start = project(origin), tip = project(end);
      const v = difference([tip[0],tip[1],0],[start[0],start[1],0]);
      const d = scale(unit(v),.0035);
      stroke(ctx,[start,tip],'rgba(29,91,148,.77)',.00083);
      flat(ctx,[tip,[tip[0]-d[0]-d[1]*.37,tip[1]-d[1]+d[0]*.37],[tip[0]-d[0]+d[1]*.37,tip[1]-d[1]-d[0]*.37]],'rgba(29,91,148,.74)');
      annotation(ctx,name,[tip[0]+d[0]*1.7,tip[1]+d[1]*1.7],7.9,BLUE,600,'center');
    });
  }

  makeStatic();
  const fitCorners=[];
  for (const x of [-4.83,4.83]) for (const y of [-3.25,3.35]) {
    fitCorners.push(project([x,y,0]));
    fitCorners.push(project([x,y<0 ? -3.24 : 3.13,4.59]));
  }
  const left=Math.min(...fitCorners.map((p)=>p[0])), right=Math.max(...fitCorners.map((p)=>p[0]));
  const top=Math.min(...fitCorners.map((p)=>p[1])), bottom=Math.max(...fitCorners.map((p)=>p[1]));
  const phases = ['idle','move','capture','infer','result','done'];
  const asIndexSet = (value) => new Set(Array.isArray(value) ? value.filter((n)=>Number.isInteger(n) && n>=0 && n<12) : []);

  window.createGantry=function createGantry(canvas) {
    const ctx=canvas && canvas.getContext('2d');
    if (!ctx) throw new TypeError('createGantry requires a canvas with a 2D rendering context.');
    let previous = '';
    return {
      render(input) {
        const state = input || {};
        const width=canvas.clientWidth, height=canvas.clientHeight;
        if (width<1 || height<1) return;
        const dpr=Math.min(3,window.devicePixelRatio || 1);
        const pixelW=Math.max(1,Math.round(width*dpr)), pixelH=Math.max(1,Math.round(height*dpr));
        const x=clamp(state.x,.5), y=clamp(state.y,.51);
        const modeled={
          phase: phases.includes(state.phase) ? state.phase : 'idle',
          progress:clamp(state.progress,0),
          index: Number.isInteger(state.activeIndex) && state.activeIndex>=0 && state.activeIndex<12 ? state.activeIndex : -1,
          done:asIndexSet(state.completed), flags:asIndexSet(state.flagged)
        };
        const progress = modeled.phase === 'capture' ? modeled.progress : 0;
        const key=[pixelW,pixelH,x,y,modeled.phase,progress,modeled.index,[...modeled.done].join(','),[...modeled.flags].join(',')].join('|');
        if (key===previous && canvas.width===pixelW && canvas.height===pixelH) return;
        if (canvas.width!==pixelW) canvas.width=pixelW;
        if (canvas.height!==pixelH) canvas.height=pixelH;
        ctx.setTransform(1,0,0,1,0,0);
        const background=ctx.createLinearGradient(0,0,pixelW*.58,pixelH);
        background.addColorStop(0,'#fafaf8');
        background.addColorStop(.72,'#f0f3f6');
        background.addColorStop(1,'#e9eef2');
        ctx.fillStyle=background;
        ctx.fillRect(0,0,pixelW,pixelH);
        const fit=Math.min(pixelW*.95/(right-left),pixelH*.95/(bottom-top));
        ctx.setTransform(fit,0,0,fit,pixelW*.5-(left+right)*fit*.5,pixelH*.497-(top+bottom)*fit*.5);
        ctx.lineCap='round'; ctx.lineJoin='round';
        floor(ctx);
        const px=(2*x-1)*GRID_X, py=(2*y-1)*GRID_Y;
        target=[];
        face(worldRect(-GRID_X,-GRID_Y,GRID_X,GRID_Y,DECK_Z+.001),Z,skin(['rgba(255,255,255,0)']),(context)=>deckState(context,modeled));
        const lens=makeBridge(px,py,modeled.phase);
        makeFov(px,py,lens,modeled);
        const dynamic=target;
        target=fixed;
        // Large surfaces first keep partitioning efficient; grouping same planes also limits overdraw.
        const sc=project([0,0,0]);
        const scene=fixed.concat(dynamic).map((f)=>({face:f,points:f.points,
          weight:f.screen.reduce((s,p,i)=>{const q=f.screen[(i+1)%f.screen.length];return s+(p[0]-sc[0])*(q[1]-sc[1])-(p[1]-sc[1])*(q[0]-sc[0]);},0)
        }));
        scene.sort((a,b)=>Math.abs(b.weight)-Math.abs(a.weight));
        splitOrder(ctx,scene);
        previous=key;
      }
    };
  };
})();
