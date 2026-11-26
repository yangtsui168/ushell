(() => {
  'use strict';

  const duration = 8500;
  const keyframes = Object.freeze([0, .58, 1]);
  const clamp = n => Math.max(0, Math.min(1, n));
  const smooth = (p, start, end) => {
    const t = clamp((p - start) / (end - start));
    return t * t * (3 - 2 * t);
  };

  // Diagram-space constants only. Both illustrative distributions share the
  // same center and x scale. They are not derived from the trained model.
  const WIDTH = 336;
  const BASE = 59;
  const CENTER = 208;
  const TARGET = 148;
  const Q05 = -1.64485363;
  const point = (x, sd) => {
    const z = (x - CENTER) / sd;
    return `${x.toFixed(2)} ${(BASE - 1160 / sd * Math.exp(-.5 * z * z)).toFixed(2)}`;
  };

  function distribution(caseId, sd, outcome) {
    const lower = CENTER + Q05 * sd;
    const path = (from, to) => Array.from({length: 65}, (_, i) => point(from + (to - from) * i / 64, sd)).join(' L');
    const main = path(2, WIDTH - 2);
    const tail = path(2, lower);
    const ceiling = point(lower, sd).split(' ')[1];
    return `<div class="trust-stage__density${caseId === 'B' ? ' trust-stage__density--hold' : ''}">
      <b>${caseId} <span>${outcome}</span></b>
      <svg viewBox="0 0 ${WIDTH} 66" width="${WIDTH}" height="66" preserveAspectRatio="none" focusable="false" aria-hidden="true">
        <path class="trust-stage__curve-fill" d="M${main} V${BASE} H2 Z"/>
        <path class="trust-stage__curve-line" d="M${main}"/>
        <path class="trust-stage__axis" d="M2 ${BASE} H${WIDTH - 2} m-5 -4 5 4 -5 4"/>
        <g class="trust-stage__bound-mark">
          <path class="trust-stage__tail" d="M${tail} V${BASE} H2 Z"/>
          <path class="trust-stage__bound-stem" d="M${lower} ${ceiling} V${BASE}"/>
          <path class="trust-stage__diamond" d="M${lower} ${BASE - 5} l5 5 -5 5 -5 -5 Z"/>
        </g>
      </svg>
    </div>`;
  }

  function createTrustStage(root) {
    if (!root) return null;
    root.innerHTML = `<div class="trust-stage__surface">
      <div class="trust-stage__header"><b>原理示意</b><span>用三组示例看筛选</span></div>
      <ol class="trust-stage__rail" aria-label="可信配比筛选流程">
        <li class="trust-stage__panel" data-trust-step="domain">
          <div class="trust-stage__heading"><span aria-hidden="true">01</span><b>检查适用域</b></div>
          <p class="trust-stage__copy">按配比、纤维和养护条件找近邻。</p>
          <figure class="trust-stage__domain" aria-label="候选 A、B 靠近参考样本，候选 C 缺少可比近邻">
            <svg class="trust-stage__domain-map" viewBox="0 0 240 130" width="240" height="130" aria-hidden="true" focusable="false">
              <path class="trust-stage__region" d="M19 86C14 57 27 30 53 21c35-13 74-4 89 17 17 26 4 58-17 70-23 14-85 17-106-22Z"/>
              <g class="trust-stage__refs"><circle cx="41" cy="75" r="3"/><circle cx="62" cy="42" r="3"/><circle cx="84" cy="63" r="3"/><circle cx="70" cy="93" r="3"/><circle cx="113" cy="91" r="3"/><circle cx="124" cy="53" r="3"/></g>
              <path class="trust-stage__near trust-stage__reference-link" pathLength="1" d="M54 72L41 75"/>
              <path class="trust-stage__near trust-stage__reference-link" pathLength="1" d="M101 55L84 63"/>
              <path class="trust-stage__far" d="M207 40L124 53"/>
              <path class="trust-stage__far-trace trust-stage__reference-link" pathLength="1" d="M207 40L124 53"/>
              <circle class="trust-stage__candidate" cx="54" cy="72" r="4.8"/><circle class="trust-stage__candidate" cx="101" cy="55" r="4.8"/><circle class="trust-stage__candidate trust-stage__candidate--out" cx="207" cy="40" r="4.8"/>
              <g class="trust-stage__map-label"><text x="52" y="62">A</text><text x="96" y="45">B</text><text x="205" y="29">C</text></g>
            </svg>
            <figcaption><i aria-hidden="true"></i>近邻参考范围与样本</figcaption>
          </figure>
          <div class="trust-stage__decisions">
            <p><b>A / B<span> · 域内</span></b><span>进入下界复核</span></p>
            <p><b>C<span> · 域外</span></b><span>停止推荐，先补试</span></p>
          </div>
        </li>
        <li class="trust-stage__panel" data-trust-step="bound">
          <div class="trust-stage__heading"><span aria-hidden="true">02</span><b>复核强度下界</b></div>
          <p class="trust-stage__copy">用单侧 95% 下界复核 28 天预测强度。</p>
          <figure class="trust-stage__bound" aria-label="用同一个强度目标判断。A 的下界高于目标，通过；B 的下界低于目标，退回调整。">
            <div class="trust-stage__plot" style="--trust-target:${TARGET / WIDTH * 100}%">
              <div class="trust-stage__threshold" aria-hidden="true"><span>强度目标</span></div>
              ${distribution('A', 26, '通过')}
              ${distribution('B', 51, '退回调整')}
            </div>
            <figcaption><span><i aria-hidden="true"></i>单侧下界</span><span aria-hidden="true">28 天预测强度 →</span></figcaption>
          </figure>
        </li>
        <li class="trust-stage__panel" data-trust-step="trial">
          <div class="trust-stage__heading"><span aria-hidden="true">03</span><b>试配确认</b></div>
          <p class="trust-stage__copy">A 仅进入试配，不直接用于工程。</p>
          <figure class="trust-stage__trial" aria-label="制作同批试件，以强度实测值对照验收要求">
            <svg class="trust-stage__press" viewBox="0 0 210 127" width="210" height="127" aria-hidden="true" focusable="false">
              <path class="trust-stage__press-frame" d="M48 106V17H162V106 M44 17H166 M38 107H172 M32 112H178"/>
              <path class="trust-stage__press-guide" d="M105 32v62"/>
              <path class="trust-stage__specimen" d="M88 77l23-7 20 7v22l-23 8-20-8Z"/>
              <path class="trust-stage__specimen-detail" d="M88 77l20 8 23-8m-23 8v22 M120 86l5-2m-5 6 5-2"/>
              <g class="trust-stage__ram"><path d="M99 18h12v32H99z M81 50h48v8H81z"/></g>
              <path class="trust-stage__motor" d="M94 18h22v18H94Z"/>
              <path class="trust-stage__press-force" d="M68 50v20m-4-4 4 4 4-4 M143 50v20m-4-4 4 4 4-4"/>
            </svg>
            <figcaption>测同批试件的强度</figcaption>
          </figure>
          <p class="trust-stage__trial-note">以实测结果对照验收要求。</p>
        </li>
      </ol>
      <p class="trust-stage__scope"><strong>95%</strong> 是单侧可靠度设计目标。下方展示的是预测误差。</p>
    </div>`;

    const surface = root.querySelector('.trust-stage__surface');
    const steps = [...surface.querySelectorAll('[data-trust-step]')];
    const motion = root.ownerDocument.defaultView?.matchMedia('(prefers-reduced-motion: reduce)');
    let active;
    function render(progress) {
      const p = Number.isFinite(progress) ? clamp(progress) : 0;
      const phase = p < .28 ? 0 : p < .69 ? 1 : 2;
      if (phase !== active) {
        steps.forEach((step, i) => {
          if (i === phase) step.setAttribute('aria-current', 'step');
          else step.removeAttribute('aria-current');
        });
        active = phase;
      }
      const scene = p === 1 ? 'complete' : steps[phase].dataset.trustStep;
      if (root.dataset.trustScene !== scene) root.dataset.trustScene = scene;
      const staticFrame = motion?.matches;
      const compare = staticFrame ? 1 : smooth(p, .02, .20);
      const curves = staticFrame ? 1 : smooth(p, .28, .44);
      const bounds = staticFrame ? 1 : smooth(p, .42, .56);
      const contact = staticFrame ? 1 : smooth(p, .73, .92);
      surface.style.setProperty('--trust-compare', compare);
      surface.style.setProperty('--trust-curves', curves);
      surface.style.setProperty('--trust-bounds', bounds);
      surface.style.setProperty('--trust-contact', contact);
    }
    render(0);
    return {render, duration, keyframes};
  }

  window.createTrustStage = createTrustStage;
})();
