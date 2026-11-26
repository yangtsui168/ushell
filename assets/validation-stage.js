/* 分折训练：随机切分示意 → 按文献分组 → 折外误差对比。只渲染，不持有计时器。 */
(function () {
  'use strict';
  const clamp = (v) => Math.min(1, Math.max(0, v));
  const steps = (from, to, count) => Array.from({ length: count }, (_, i) => from + (to - from) * i / (count - 1));
  const FOLDS = [14.45, 18.30, 15.73, 19.85, 16.27];
  const OURS = 16.86;
  const BASE = 24.51;
  const SCALE = 28;

  window.createValidationStage = function (root) {
    if (!root) return null;
    const random = Array.from({ length: 24 }, (_, i) => i < 15 ? 'train' : 'test');
    root.innerHTML = `<div class="val__surface">
      <div class="val__row" data-row="random">
        <div class="val__head"><b>按样本随机切分</b><span>示意</span></div>
        <div class="val__chips" data-chips="random">
          ${random.map((kind) => `<i class="val__chip${kind === 'test' ? ' is-test' : ''}"></i>`).join('')}
          <span class="val__split"></span>
          <svg class="val__leakline" viewBox="0 0 240 34" preserveAspectRatio="none" aria-hidden="true"><path d="M135 4C146 27 166 27 176 4"/></svg>
        </div>
        <p class="val__note" data-note="leak"><i></i>同一篇文献的试件，同时落在训练与检验两侧</p>
      </div>
      <div class="val__row" data-row="group">
        <div class="val__head"><b>按文献分组</b><span>本项目采用的五折</span></div>
        <div class="val__chips" data-chips="group">
          ${Array.from({ length: 24 }, (_, i) => `<i class="val__chip is-group${i >= 15 && i < 20 ? ' is-hold' : ''}"></i>`).join('')}
        </div>
        <p class="val__note is-blue" data-note="group"><i></i>整篇文献留作检验，模型没见过该来源</p>
      </div>
      <div class="val__bars">
        <div class="val__bar is-ours"><em>折外 MAE</em><div class="val__track"><i class="val__fill" data-fill="ours"></i></div><b>${OURS.toFixed(2)}</b></div>
        <div class="val__bar is-base"><em>中位数基线</em><div class="val__track"><i class="val__fill" data-fill="base"></i></div><b>${BASE.toFixed(2)}</b></div>
        <div class="val__folds">${FOLDS.map((v, i) => `<div class="val__fold" data-fold="${i}"><span>${v.toFixed(2)}</span><i></i></div>`).join('')}</div>
      </div>
    </div>`;

    const q = (sel, all) => all ? [...root.querySelectorAll(sel)] : root.querySelector(sel);
    const rowA = q('[data-chips="random"]');
    const rowB = q('[data-chips="group"]');
    const chipsA = [...rowA.querySelectorAll('.val__chip')];
    const chipsB = [...rowB.querySelectorAll('.val__chip')];
    const split = q('.val__split');
    const leakPath = q('.val__leakline path');
    const noteLeak = q('[data-note="leak"]');
    const noteGroup = q('[data-note="group"]');
    const fillOurs = q('[data-fill="ours"]');
    const fillBase = q('[data-fill="base"]');
    const folds = q('.val__fold', true);
    const leakIdx = [13, 17, 21];

    function render(t) {
      const p = clamp(t);
      // 01 随机切分的样本网格
      chipsA.forEach((chip, i) => { chip.dataset.on = String(p > .02 + i * .0042); });
      split.dataset.on = String(p > .13);
      // 02 泄漏：同一文献的样本被拆到两侧
      leakIdx.forEach((idx, i) => {
        chipsA[idx].classList.toggle('is-leak', p > .26 + i * .03);
      });
      leakPath.dataset.on = String(p > .36);
      noteLeak.dataset.on = String(p > .26);
      // 03 按文献分组：整组留出
      chipsB.forEach((chip, i) => { chip.dataset.on = String(p > .48 + i * .0035); });
      noteGroup.dataset.on = String(p > .60);
      // 04 折外误差
      const grow = clamp((p - .70) / .18);
      fillOurs.style.transform = `scaleX(${(OURS / SCALE) * grow})`;
      fillBase.style.transform = `scaleX(${(BASE / SCALE) * grow})`;
      folds.forEach((fold, i) => {
        const h = clamp((p - .80 - i * .028) / .10);
        fold.lastElementChild.style.height = `${(FOLDS[i] / BASE) * 34 * h}px`;
        fold.classList.toggle('is-current', h > 0);
      });
      root.dataset.valPhase = p >= 1 ? 'done' : p > .70 ? 'bars' : p > .46 ? 'group' : p > .24 ? 'leak' : 'split';
      root.dataset.valLeak = String(leakPath.dataset.on);
    }

    render(0);
    return { render, duration: 9000, keyframes: [0, .24, .46, .70, 1] };
  };
})();
