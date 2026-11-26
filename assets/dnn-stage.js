(() => {
  'use strict';

  const NS = 'http://www.w3.org/2000/svg';
  const KEYFRAMES = Object.freeze([0, .36, .64, 1]);
  const DURATION = 2750;
  const W = 700, H = 286, MID = 145;
  let serial = 0;

  const clamp = n => Math.max(0, Math.min(1, n));
  const ease = n => n * n * (3 - 2 * n);
  const blend = (a, b, t) => a + (b - a) * t;

  function svg(doc, name, attributes = {}, content) {
    const element = doc.createElementNS(NS, name);
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
    if (content != null) element.textContent = content;
    return element;
  }

  function html(doc, name, part, content) {
    const element = doc.createElement(name);
    if (part) element.className = `dnn-stage__${part}`;
    if (content != null) element.textContent = content;
    return element;
  }

  function layerSummary(layers, activation) {
    if (!layers.length) return activation || '';
    const size = layers.every(n => n === layers[0])
      ? `每层 ${layers[0]} 个神经元`
      : `${layers.join(' / ')} 个神经元`;
    return [`${layers.length} 层隐藏层`, size, activation].filter(Boolean).join(' · ');
  }

  function makeFields(doc, kind, title, fields) {
    const panel = html(doc, 'div', `fields dnn-stage__fields--${kind}`);
    panel.append(html(doc, 'p', 'field-title', title));
    const list = html(doc, 'ul', 'field-list');
    fields.forEach((field, i) => {
      const item = doc.createElement('li');
      const port = html(doc, 'span', 'field-port', String(i + 1).padStart(2, '0'));
      port.setAttribute('aria-hidden', 'true');
      const label = html(doc, 'span', 'field-label');
      const annotation = field.match(/^(.+?)(（[^）]+）)$/);
      if (annotation) label.append(doc.createTextNode(annotation[1]), html(doc, 'span', 'field-detail', annotation[2]));
      else label.textContent = field;
      item.append(port, label);
      list.append(item);
    });
    panel.append(list);
    return panel;
  }

  function lattice(doc, inputs, hidden, outputs) {
    const make = (name, attrs, text) => svg(doc, name, attrs, text);
    const field = make('svg', {class: 'dnn-stage__graph', viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true', focusable: 'false'});
    const id = `dnn-optics-${++serial}`;
    const defs = make('defs');
    const metal = make('linearGradient', {id: `${id}-metal`, x2: '100%', y2: '0%'});
    metal.append(
      make('stop', {offset: 0, 'stop-color': '#092035', 'stop-opacity': '.22'}),
      make('stop', {offset: '.52', 'stop-color': '#155170', 'stop-opacity': '.34'}),
      make('stop', {offset: '1', 'stop-color': '#09263b', 'stop-opacity': '.06'})
    );
    const core = make('radialGradient', {id: `${id}-core`, cx: '.35', cy: '.28', r: '.9'});
    core.append(make('stop', {offset: 0, 'stop-color': '#2e82a5'}), make('stop', {offset: 1, 'stop-color': '#082039'}));
    const plane = make('linearGradient', {id: `${id}-plane`, x2: '0%', y2: '100%'});
    plane.append(make('stop', {offset: 0, 'stop-color': '#23546c', 'stop-opacity': '.14'}), make('stop', {offset: 1, 'stop-color': '#183b58', 'stop-opacity': '.02'}));
    defs.append(metal, core, plane);
    field.append(defs);

    const frame = make('path', {class: 'dnn-stage__frame', d: 'M3 27v-16H19M681 11h16v16M697 259v16h-16M19 275H3v-16M4 145H696M16 238H684M16 51H684'});
    field.append(frame);
    const counts = [inputs, ...hidden.map(n => Math.min(5, n)), outputs];
    const layers = counts.map((count, i) => {
      const x = blend(35, 665, i / (counts.length - 1));
      const gap = Math.min(i === 0 || i === counts.length - 1 ? 46 : 37, 156 / Math.max(1, count - 1));
      return {x, points: Array.from({length: count}, (_, j) => MID + (j - (count - 1) / 2) * gap)};
    });

    const plates = make('g');
    const routes = make('g');
    const beams = make('g');
    const nodes = make('g');
    const packets = make('g', {class: 'dnn-stage__packets'});
    const banks = layers.map(({x, points}, i) => {
      const endpoint = i === 0 || i === layers.length - 1;
      const g = make('g', {class: 'dnn-stage__bank'});
      if (!endpoint) {
        plates.append(
          make('path', {class: 'dnn-stage__plate-back', fill: `url(#${id}-plane)`, d: `M${x - 13} 62l15 -10h16v159l-15 13h-16Z`}),
          make('path', {class: 'dnn-stage__plate', fill: `url(#${id}-metal)`, d: `M${x - 14} 63h22l6 6v152l-6 6h-22Z`}),
          make('path', {class: 'dnn-stage__ticks', d: `M${x - 1} 67h7m-7 5h7m-7 146h7m-7 5h7`})
        );
      }
      const label = endpoint ? (i === 0 ? 'IN' : 'OUT') : `H${i}`;
      plates.append(make('text', {class: 'dnn-stage__bank-label', x, y: 35, 'text-anchor': 'middle'}, label));
      points.forEach(y => {
        if (endpoint) {
          const edge = i === 0 ? 9 : 691;
          g.append(make('path', {class: 'dnn-stage__terminal-line', d: `M${edge} ${y}H${x}`}),
            make('rect', {class: 'dnn-stage__terminal', x: x - 6, y: y - 6, width: 12, height: 12, rx: 2, transform: `rotate(45 ${x} ${y})`}));
        } else {
          g.append(make('circle', {class: 'dnn-stage__lens-rim', cx: x, cy: y, r: 11}),
            make('circle', {class: 'dnn-stage__lens', cx: x, cy: y, r: 6.2, fill: `url(#${id}-core)`}));
        }
        g.append(make('circle', {class: 'dnn-stage__lens-point', cx: x, cy: y, r: endpoint ? 1.8 : 1.55}));
      });
      nodes.append(g);
      return g;
    });

    function trace(from, ay, to, by) {
      const dx = (to.x - from.x) * .46;
      return `M${from.x} ${ay}C${from.x + dx} ${ay} ${to.x - dx} ${by} ${to.x} ${by}`;
    }

    const links = layers.slice(0, -1).map((from, i) => {
      const to = layers[i + 1];
      const guides = [];
      for (const ay of from.points) for (const by of to.points) guides.push(trace(from, ay, to, by));
      routes.append(make('path', {class: 'dnn-stage__route', d: guides.join(' ')}));
      const strands = [.05, .5, .95].map((u, j) => {
        const v = i % 2 && j !== 1 ? 1 - u : u;
        const ay = from.points[Math.round(u * (from.points.length - 1))];
        const by = to.points[Math.round(v * (to.points.length - 1))];
        return {ay, by, d: trace(from, ay, to, by)};
      });
      const beam = make('g', {class: 'dnn-stage__beam'});
      const d = strands.map(s => s.d).join(' ');
      beam.append(make('path', {class: 'dnn-stage__beam-halo', d}), make('path', {class: 'dnn-stage__beam-light', d}));
      beams.append(beam);
      strands.forEach(strand => {
        const point = make('g', {visibility: 'hidden'});
        point.append(make('circle', {class: 'dnn-stage__packet-halo', r: 8}), make('circle', {class: 'dnn-stage__packet-light', r: 3.2}));
        packets.append(point);
        strand.point = point;
      });
      return {from, to, beam, strands};
    });

    const indicator = make('g');
    const forward = make('path', {class: 'dnn-stage__direction dnn-stage__direction--forward', d: 'M225 255H475m-8-7 8 7-8 7'});
    const reverse = make('path', {class: 'dnn-stage__direction dnn-stage__direction--reverse', d: 'M475 255H225m8-7-8 7 8 7'});
    const detector = make('g', {class: 'dnn-stage__detector'});
    detector.append(make('path', {d: 'M641 100v-10h48v10M689 190v10h-48v-10M665 200v31h-99'}),
      make('text', {x: 560, y: 236, 'text-anchor': 'end'}, 'RMSE'));
    indicator.append(forward, reverse, detector);
    field.append(plates, routes, beams, nodes, packets, indicator);
    return {field, links, banks};
  }

  function createDnnStage(root, network) {
    const doc = root.ownerDocument;
    const motion = doc.defaultView?.matchMedia('(prefers-reduced-motion: reduce)');
    const header = html(doc, 'div', 'header');
    const type = html(doc, 'p', 'type', network.type || '多层前馈 DNN');
    const architecture = html(doc, 'p', 'architecture', layerSummary(network.hiddenLayers, network.activation));
    header.append(type, architecture);

    const fieldsIn = makeFields(doc, 'input', '输入', network.inputs);
    const fieldsOut = makeFields(doc, 'output', '输出', network.outputs);
    const {field, links, banks} = lattice(doc, network.inputs.length, network.hiddenLayers, network.outputs.length);
    const figure = html(doc, 'div', 'figure');
    const diagram = html(doc, 'div', 'diagram');
    diagram.append(field);
    figure.append(fieldsIn, diagram, fieldsOut);

    const steps = html(doc, 'ol', 'steps');
    steps.setAttribute('aria-label', 'DNN 训练过程');
    const stepInfo = [
      ['正向传播', '由工况与应变预测三个量。'],
      ['误差计算', '对照实测，计算 RMSE。'],
      ['反向传播', '梯度逐层回传，更新权重。']
    ];
    const marks = ['→', '≠', '←'];
    const stepNodes = stepInfo.map(([title, copy], i) => {
      const item = html(doc, 'li', 'step');
      const label = html(doc, 'div', 'step-label');
      const mark = html(doc, 'span', 'step-mark', marks[i]);
      mark.setAttribute('aria-hidden', 'true');
      label.append(mark, html(doc, 'strong', 'step-title', title));
      item.append(label, html(doc, 'p', 'step-copy', copy));
      steps.append(item);
      return item;
    });
    const stage = html(doc, 'div', 'body');
    stage.append(header, figure, steps);
    root.replaceChildren(stage);

    let previousPhase, previousT, previousMotion;
    function render(progress) {
      const t = Number.isFinite(progress) ? clamp(progress) : 0;
      const reduced = Boolean(motion?.matches);
      const phase = t >= 1 ? 'complete' : t >= KEYFRAMES[2] ? 'reverse' : t >= KEYFRAMES[1] ? 'loss' : 'forward';
      if (t === previousT && reduced === previousMotion) return;
      previousT = t;
      previousMotion = reduced;
      if (phase !== previousPhase) {
        previousPhase = phase;
        root.dataset.dnnPhase = phase;
        const active = phase === 'forward' ? 0 : phase === 'loss' ? 1 : 2;
        stepNodes.forEach((item, i) => {
          item.classList.toggle('is-past', i < active || phase === 'complete');
          if (i === active && phase !== 'complete') item.setAttribute('aria-current', 'step');
          else item.removeAttribute('aria-current');
        });
      }

      const count = links.length;
      const backward = phase === 'reverse';
      const traveling = phase === 'forward' || backward;
      const delta = backward ? (t - KEYFRAMES[2]) / (1 - KEYFRAMES[2]) : t / KEYFRAMES[1];
      // Leave a short dwell at the destination so the hand-off is visible before changing state.
      const head = backward ? count * (1 - clamp(delta / .9)) : count * clamp(delta / .9);
      banks.forEach((bank, i) => {
        const intensity = phase === 'loss' ? (i === count ? .96 : .11) : phase === 'complete' ? .46
          : reduced ? (i === (backward ? 0 : count) ? .9 : .44) : .12 + .88 * ease(clamp(1 - Math.abs(head - i) / 1.45));
        bank.style.setProperty('--dnn-energy', intensity.toFixed(3));
      });
      links.forEach(({from, to, beam, strands}, i) => {
        const dist = Math.abs(head - (i + .5));
        const intensity = phase === 'complete' ? .33 : phase === 'loss' ? .08
          : reduced ? .64 : .07 + .85 * ease(clamp(1 - dist / 1.32));
        beam.style.opacity = intensity.toFixed(3);
        const raw = head - i;
        const show = !reduced && traveling && raw > 0 && raw < 1;
        for (const {ay, by, point} of strands) {
          if (show) {
            const dx = (to.x - from.x) * .46;
            const inv = 1 - raw;
            // Evaluate the same cubic as the illuminated optical path; packets ride on the fibers.
            const x = inv ** 3 * from.x + 3 * inv ** 2 * raw * (from.x + dx)
              + 3 * inv * raw ** 2 * (to.x - dx) + raw ** 3 * to.x;
            point.setAttribute('transform', `translate(${x.toFixed(2)} ${blend(ay, by, ease(raw)).toFixed(2)})`);
            point.setAttribute('visibility', 'visible');
          } else if (point.getAttribute('visibility') !== 'hidden') {
            point.setAttribute('visibility', 'hidden');
          }
        }
      });
    }

    render.duration = DURATION;
    render.keyframes = KEYFRAMES;
    render(0);
    return render;
  }

  window.createDnnStage = createDnnStage;
})();
