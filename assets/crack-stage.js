(function () {
  'use strict';

  const script = document.currentScript;
  const asset = (name) => script && script.src ? new URL(name, script.src).href : `assets/${name}`;
  const DURATION = 7100; // ms; playback belongs to the enclosing page.
  const KEYFRAMES = [0, 0.32, 0.75, 1]; // Stable stops for manual/reduced-motion playback.
  // A displayed source tile (column 2, row 2 of a 4×4 grid), not the model's tiling parameters.
  const TILE = { x: 25, y: 25, size: 25 };
  const steps = [
    { label: '样板取样', heading: '先找到样板上的裂缝', copy: '读取 A3 对应的 Harvard UHPC 样板输入。', view: '样板输入图', code: 'RGB', alt: 'Harvard UHPC 03 号样板输入图：黑底上的浅色裂缝。' },
    { label: '局部切片', heading: '按网格查看局部', copy: '放大原图一格，保留它在整张图上的位置。', view: '输入网格示意', code: 'RGB / PATCH', alt: '在输入图上示意四乘四网格，放大第二行第二列的原图局部。' },
    { label: '结果对照', heading: '在同一位置对比裂缝', copy: '回放已保存的 VT6 对照图，区分重合、额外预测与漏检。', view: 'VT6 与人工标注对照', code: 'VT6', alt: '同一坐标下的 VT6 与人工标注对照：重合为绿、额外预测为红、漏检为蓝。' },
    { label: '分区回写', heading: '凭区号找回原位置', copy: '以 A3 关联样板输入与对照图，供同位复拍和人工复核。', view: 'VT6 与人工标注对照', code: 'VT6 / A3', alt: 'VT6 对照图关联至演示分区 A3，待人工复核。' }
  ];

  const clamp = (n) => Math.max(0, Math.min(1, n));
  const ease = (n) => n * n * (3 - 2 * n);
  const fade = (p, a, b) => ease(clamp((p - a) / (b - a)));
  const mix = (a, b, p) => a + (b - a) * p;
  const idList = ['A', 'B', 'C'].flatMap((row) => [1, 2, 3, 4].map((col) => `${row}${col}`));

  window.createCrackStage = function createCrackStage(root) {
    root.classList.add('v4-crack-stage');
    root.innerHTML = `
      <div class="v4c-mast">
        <span class="v4c-mast-label"><span class="v4c-mark" aria-hidden="true"></span><b>A3</b><span>Harvard UHPC</span></span>
        <span class="v4c-mast-note">样板识别回放</span>
      </div>
      <div class="v4c-layout">
        <figure class="v4c-figure">
          <figcaption class="v4c-figcap">
            <b data-v4c="view-label"></b><span data-v4c="view-code" aria-hidden="true"></span>
          </figcaption>
          <div class="v4c-view" data-v4c="view" role="img">
            <img class="v4c-img" data-v4c="rgb" alt="" width="453" height="434" decoding="async" draggable="false">
            <img class="v4c-img v4c-vt6" data-v4c="vt6" alt="" width="453" height="434" decoding="async" draggable="false">
            <div class="v4c-grid" aria-hidden="true"></div>
            <div class="v4c-focus" aria-hidden="true"></div>
            <div class="v4c-patch" data-v4c="patch" aria-hidden="true">
              <span class="v4c-patch-image"><img data-v4c="patch-rgb" alt="" width="453" height="434" decoding="async" draggable="false"></span>
              <span class="v4c-patch-tag">输入细节</span>
            </div>
            <span class="v4c-beam" aria-hidden="true"></span>
          </div>
          <ul class="v4c-legend" aria-label="VT6 对照图例">
            <li><i class="v4c-green" aria-hidden="true"></i>重合</li>
            <li><i class="v4c-red" aria-hidden="true"></i>额外预测</li>
            <li><i class="v4c-blue" aria-hidden="true"></i>漏检</li>
          </ul>
        </figure>
        <div class="v4c-readout">
          <ol class="v4c-steps" aria-label="识别回放步骤">
            ${steps.map(({ label }, i) => `<li><span class="v4c-step-no" aria-hidden="true">0${i + 1}</span><span>${label}</span></li>`).join('')}
          </ol>
          <div class="v4c-caption">
            <h3 data-v4c="heading"></h3>
            <p data-v4c="copy"></p>
          </div>
          <section class="v4c-writeback" aria-label="演示巡检分区回写">
            <div class="v4c-docket">
              <div><span class="v4c-region-label">Region ID</span><strong>A3</strong></div>
              <small data-v4c="record-status"></small>
            </div>
            <ol class="v4c-regions" aria-label="三行四列巡检分区">
              ${idList.map((id) => `<li${id === 'A3' ? ' class="v4c-target"' : ''}>${id}</li>`).join('')}
            </ol>
          </section>
        </div>
      </div>`;

    const byName = (name) => root.querySelector(`[data-v4c="${name}"]`);
    const view = byName('view');
    const patch = byName('patch');
    const heading = byName('heading');
    const copy = byName('copy');
    const viewLabel = byName('view-label');
    const viewCode = byName('view-code');
    const recordStatus = byName('record-status');
    const markers = [...root.querySelectorAll('.v4c-steps li')];
    const image = asset('panel-03-rgb.webp');
    byName('rgb').src = image;
    byName('patch-rgb').src = image;
    byName('vt6').src = asset('panel-03-vt6.webp');
    patch.style.setProperty('--v4c-patch-scale', `${10000 / TILE.size}%`);
    patch.style.setProperty('--v4c-patch-x', `${-100 * TILE.x / TILE.size}%`);
    patch.style.setProperty('--v4c-patch-y', `${-100 * TILE.y / TILE.size}%`);

    let lastProgress;
    let lastPhase;
    let lastScan;
    let lastWriteback;

    function render(progress) {
      const p = Number.isFinite(progress) ? clamp(progress) : 0;
      if (p === lastProgress) return;
      lastProgress = p;

      const phase = p < 0.23 ? 0 : p < 0.45 ? 1 : p < 0.87 ? 2 : 3;
      const patchIn = fade(p, 0.24, 0.32);
      const patchOut = 1 - fade(p, 0.39, 0.47);
      const focusIn = fade(p, 0.11, 0.29);
      // Both source layers stay in identical frames. This clip reveals, rather than composites or recolors, the original result.
      const reveal = fade(p, 0.45, 0.73);
      const scanning = reveal > 0 && reveal < 1;
      const beam = Math.min(fade(p, 0.45, 0.47), 1 - fade(p, 0.71, 0.73));
      const written = p >= 0.94;

      view.style.setProperty('--v4c-focus-x', `${mix(8, TILE.x, focusIn)}%`);
      view.style.setProperty('--v4c-focus-y', `${mix(9, TILE.y, focusIn)}%`);
      view.style.setProperty('--v4c-focus-size', `${mix(83, TILE.size, focusIn)}%`);
      view.style.setProperty('--v4c-focus-alpha', `${0.85 * (1 - fade(p, 0.40, 0.47))}`);
      view.style.setProperty('--v4c-grid-alpha', `${patchIn * patchOut}`);
      view.style.setProperty('--v4c-scan', `${100 * reveal}%`);
      view.style.setProperty('--v4c-cover', `${100 * (1 - reveal)}%`);
      view.style.setProperty('--v4c-beam-alpha', `${beam}`);
      root.style.setProperty('--v4c-record-progress', `${100 * fade(p, 0.87, 0.94)}%`);

      if (phase !== lastPhase) {
        const step = steps[phase];
        root.dataset.phase = `${phase + 1}`;
        heading.textContent = step.heading;
        copy.textContent = step.copy;
        markers.forEach((marker, i) => {
          marker.classList.toggle('v4c-done', i < phase);
          if (i === phase) marker.setAttribute('aria-current', 'step');
          else marker.removeAttribute('aria-current');
        });
      }
      if (phase !== lastPhase || lastScan !== scanning) {
        const step = steps[phase];
        viewLabel.textContent = scanning ? '输入 → VT6 对照' : step.view;
        viewCode.textContent = scanning ? 'RGB → VT6' : step.code;
        view.setAttribute('aria-label', scanning ? '以同一坐标逐步揭示 VT6 对照图。' : step.alt);
      }
      if (phase !== lastPhase || lastWriteback !== written) {
        root.dataset.written = written ? 'true' : 'false';
        recordStatus.textContent = written ? '待人工复核' : phase === 3 ? '关联记录中' : '已绑定分区';
      }
      lastPhase = phase;
      lastScan = scanning;
      lastWriteback = written;
    }

    render(0);
    return { render, duration: DURATION, keyframes: [...KEYFRAMES] };
  };
})();
