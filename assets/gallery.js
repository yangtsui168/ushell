/* Offline photo deck. Only an active drag or a settling spring requests frames. */
(() => {
  'use strict';

  const DWELL_MS = 5600;
  const INTENT_PX = 8;
  const wrap = (value, count) => ((value % count) + count) % count;
  const nearestOffset = (value, period) => wrap(value + period / 2, period) - period / 2;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  function initGallery(gallery) {
    const track = gallery.querySelector('.gallery-track');
    if (!track || gallery.hasAttribute('data-gallery-ready')) return;
    const slides = Array.from(track.querySelectorAll('.gallery-slide'));
    const count = slides.length;
    if (!count) return;

    const prev = gallery.querySelector('[data-gallery-prev]');
    const next = gallery.querySelector('[data-gallery-next]');
    const toggle = gallery.querySelector('[data-gallery-toggle]');
    const counter = gallery.querySelector('[data-gallery-counter]');
    const dotRow = gallery.querySelector('.gallery-dots');
    const dots = dotRow ? Array.from(dotRow.querySelectorAll('button')) : [];
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const labels = slides.map(slide => {
      const caption = slide.querySelector('figcaption');
      if (!caption) return '';
      const text = caption.textContent.trim();
      const serial = caption.firstElementChild;
      return serial?.matches('b') && /^\d+$/.test(serial.textContent.trim())
        ? text.slice(serial.textContent.trim().length).trim()
        : text;
    });
    const status = document.createElement('span');
    status.className = 'gallery-status';
    status.setAttribute('role', 'status');
    gallery.append(status);

    let index = Math.max(0, slides.findIndex(slide => slide.classList.contains('is-current')));
    let position = index;
    let target = index;
    let velocity = 0;
    let timer = null;
    let frame = null;
    let lastFrame = 0;
    let drag = null;
    let inView = false;
    let hovered = false;
    let paused = false;
    let reduced = media.matches;
    let suppressClickUntil = 0;

    // Clip the composition outside its 3D scene so clipping cannot flatten the photo layers.
    const viewport = document.createElement('div');
    viewport.className = 'gallery-viewport';
    track.before(viewport);
    viewport.append(track);

    const plates = slides.map((slide, slot) => ({ image: slide.querySelector('img'), slot }));
    // Two images still need both adjacent poses. Duplicate only their paint surfaces,
    // never the captions or accessibility nodes, and reuse the cached local files.
    if (count === 2) {
      plates.slice().forEach(({ image, slot }) => {
        if (!image) return;
        const plate = document.createElement('div');
        const copy = image.cloneNode(false);
        copy.alt = '';
        copy.removeAttribute('id');
        plate.className = 'gallery-slide gallery-visual-copy';
        plate.setAttribute('aria-hidden', 'true');
        plate.append(copy);
        track.append(plate);
        plates.push({ image: copy, slot: slot + 2 });
      });
    }
    const period = count === 2 ? 4 : count;
    const digits = Math.max(2, String(count).length);
    const format = value => String(value).padStart(digits, '0');

    if (count < 2) gallery.setAttribute('data-gallery-single', '');
    for (const button of [prev, next, toggle]) {
      if (button) button.disabled = count < 2;
    }
    if (dotRow) {
      while (dots.length < count) {
        const i = dots.length;
        const button = document.createElement('button');
        button.type = 'button';
        button.setAttribute('aria-label', `第 ${i + 1} 张${labels[i] ? `，${labels[i]}` : ''}`);
        dotRow.append(button);
        dots.push(button);
      }
      dots.forEach((button, i) => {
        button.hidden = i >= count;
        button.disabled = count < 2;
        if (i < count) button.addEventListener('click', () => goTo(i));
      });
      dotRow.hidden = count < 2;
    }

    function select(value, announce = false) {
      const changed = value !== index;
      index = value;
      slides.forEach((slide, i) => {
        const current = i === index;
        slide.classList.toggle('is-current', current);
        if (current) slide.removeAttribute('aria-hidden');
        else slide.setAttribute('aria-hidden', 'true');
      });
      dots.forEach((button, i) => {
        if (i === index) button.setAttribute('aria-current', 'true');
        else button.removeAttribute('aria-current');
      });
      if (counter) counter.textContent = `${format(index + 1)} / ${format(count)}`;
      if (announce && changed) {
        status.textContent = `第 ${index + 1} 张，共 ${count} 张${labels[index] ? `：${labels[index]}` : ''}`;
      }
    }

    function draw() {
      for (const { image, slot } of plates) {
        if (!image) continue;
        if (reduced || count < 2) {
          image.style.transform = '';
          image.style.opacity = slot === index ? '1' : '0';
          continue;
        }
        const distance = nearestOffset(slot - position, period);
        const depth = Math.abs(distance);
        // Fade before crossing the modular seam; the returning card is already hidden.
        if (depth >= 1.47) {
          image.style.opacity = '0';
          continue;
        }
        const angle = -distance * 43;
        image.style.transform = `translate3d(${distance * 39}%,0,${-depth * 118}px) rotateY(${angle}deg)`;
        image.style.opacity = String(depth <= 1 ? 1 - 0.12 * depth : 0.88 * (1.47 - depth) / 0.47);
      }
    }

    function clearTimer() {
      if (timer !== null) window.clearTimeout(timer);
      timer = null;
    }

    function canRotate() {
      return count > 1 && !reduced && !paused && inView && !hovered && !document.hidden &&
        !gallery.contains(document.activeElement) && !drag && frame === null;
    }

    function schedule() {
      clearTimer();
      if (!canRotate()) return;
      timer = window.setTimeout(() => {
        timer = null;
        if (canRotate()) settle(target + 1);
      }, DWELL_MS);
    }

    function stopFrames() {
      if (frame !== null) window.cancelAnimationFrame(frame);
      frame = null;
      lastFrame = 0;
    }

    function snap() {
      stopFrames();
      position = target = index;
      velocity = 0;
      draw();
    }

    function tick(now) {
      frame = null;
      const dt = lastFrame ? Math.min((now - lastFrame) / 1000, 0.034) : 1 / 60;
      lastFrame = now;
      // Analytic critically damped spring, in cards and cards/second.
      const delta = position - target;
      const omega = 14;
      const decay = Math.exp(-omega * dt);
      const momentum = velocity + omega * delta;
      position = target + (delta + momentum * dt) * decay;
      velocity = (velocity - omega * momentum * dt) * decay;
      if (Math.abs(position - target) < 0.0015 && Math.abs(velocity) < 0.025) {
        snap();
        schedule();
        return;
      }
      draw();
      frame = window.requestAnimationFrame(tick);
    }

    function settle(destination, announce = false, initialVelocity = velocity) {
      clearTimer();
      target = destination;
      select(wrap(destination, count), announce);
      if (reduced || !inView || document.hidden) {
        snap();
        schedule();
        return;
      }
      velocity = initialVelocity;
      if (frame === null) frame = window.requestAnimationFrame(tick);
    }

    function step(delta) {
      if (count > 1 && !drag?.active) settle(target + delta, true);
    }

    function goTo(i) {
      if (count < 2 || drag?.active) return;
      const delta = nearestOffset(i - index, count);
      // A tie uses the button's order, but still takes the shortest route.
      settle(target + (Math.abs(delta) === count / 2 && i > index ? -delta : delta), true);
    }

    function syncToggle() {
      if (!toggle) return;
      toggle.hidden = reduced || count < 2;
      toggle.textContent = paused ? '播放' : '暂停';
      toggle.setAttribute('aria-label', paused ? '播放自动轮播' : '暂停自动轮播');
    }

    function pointerDown(event) {
      if (!event.isPrimary) {
        if (drag) finishDrag(null, true);
        return;
      }
      if (count < 2 || event.button !== 0 || drag || event.target.closest('a, button, figcaption, [contenteditable]')) return;
      drag = {
        id: event.pointerId, x: event.clientX, y: event.clientY,
        stepWidth: Math.max(110, track.clientWidth * 0.31), active: false, samples: []
      };
      clearTimer();
    }

    function record(dragState, event) {
      dragState.samples.push({ x: event.clientX, t: event.timeStamp });
      while (dragState.samples.length > 1 && (dragState.samples.length > 5 || event.timeStamp - dragState.samples[0].t > 95)) {
        dragState.samples.shift();
      }
    }

    function pointerMove(event) {
      if (!drag || drag.id !== event.pointerId) return;
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      record(drag, event);
      if (!drag.active) {
        if (Math.abs(dy) >= INTENT_PX && Math.abs(dy) >= Math.abs(dx)) {
          finishDrag(null, true);
          return;
        }
        if (Math.abs(dx) < INTENT_PX || Math.abs(dx) < Math.abs(dy) * 1.2) return;
        drag.active = true;
        drag.from = position;
        drag.anchor = Math.round(position);
        stopFrames();
        velocity = 0;
        gallery.setAttribute('data-gallery-dragging', '');
        // Defer capture until horizontal intent; never call preventDefault on touch pointers.
        if (track.setPointerCapture) track.setPointerCapture(event.pointerId);
      }
      if (!reduced) {
        const proposed = drag.from - dx / drag.stepWidth;
        const bounded = clamp(proposed, drag.anchor - 1, drag.anchor + 1);
        const extra = proposed - bounded;
        position = bounded + 0.26 * extra / (1 + Math.abs(extra));
        if (frame === null) {
          frame = window.requestAnimationFrame(() => {
            frame = null;
            draw();
          });
        }
      }
    }

    function finishDrag(event, cancelled = false) {
      if (!drag || (event && drag.id !== event.pointerId)) return;
      const completed = drag;
      drag = null;
      if (!completed.active) {
        schedule();
        return;
      }
      gallery.removeAttribute('data-gallery-dragging');
      stopFrames();
      if (track.hasPointerCapture?.(completed.id)) track.releasePointerCapture(completed.id);
      suppressClickUntil = performance.now() + 320;
      if (cancelled) {
        settle(target, false, 0);
        return;
      }
      const dx = event.clientX - completed.x;
      const first = completed.samples[0];
      const elapsed = first ? event.timeStamp - first.t : 0;
      const speed = elapsed > 0 && elapsed <= 100 ? (event.clientX - first.x) / elapsed : 0;
      if (reduced) {
        if (Math.abs(dx) >= 28) step(dx < 0 ? 1 : -1);
        else schedule();
        return;
      }
      const releaseVelocity = clamp(-speed * 1000 / completed.stepWidth, -5, 5);
      const projected = position + releaseVelocity * 0.15;
      const landing = clamp(Math.round(projected), completed.anchor - 1, completed.anchor + 1);
      settle(landing, true, releaseVelocity);
    }

    prev?.addEventListener('click', () => step(-1));
    next?.addEventListener('click', () => step(1));
    toggle?.addEventListener('click', () => {
      paused = !paused;
      syncToggle();
      schedule();
    });
    gallery.addEventListener('keydown', event => {
      if (count < 2 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
        event.target.closest('input, textarea, select, [contenteditable]')) return;
      const { key } = event;
      if (key === 'ArrowLeft') step(-1);
      else if (key === 'ArrowRight') step(1);
      else if (key === 'Home') goTo(0);
      else if (key === 'End') goTo(count - 1);
      else return;
      event.preventDefault();
    });
    gallery.addEventListener('pointerenter', event => {
      if (event.pointerType !== 'mouse') return;
      hovered = true;
      schedule();
    });
    gallery.addEventListener('pointerleave', event => {
      if (event.pointerType !== 'mouse') return;
      hovered = false;
      schedule();
    });
    gallery.addEventListener('focusin', clearTimer);
    gallery.addEventListener('focusout', () => queueMicrotask(schedule));
    track.addEventListener('pointerdown', pointerDown, { passive: true });
    track.addEventListener('pointermove', pointerMove, { passive: true });
    track.addEventListener('pointerup', event => finishDrag(event), { passive: true });
    track.addEventListener('pointercancel', event => finishDrag(event, true), { passive: true });
    track.addEventListener('lostpointercapture', event => {
      // Touch initially captures on the photo itself; transferring to the track is not a cancellation.
      if (event.target === track) finishDrag(event, true);
    }, { passive: true });
    track.addEventListener('pointerleave', event => {
      if (drag && !drag.active) finishDrag(event, true);
    });
    track.addEventListener('dragstart', event => {
      if (event.target.matches('img')) event.preventDefault();
    });
    track.addEventListener('click', event => {
      if (event.detail > 0 && performance.now() < suppressClickUntil) event.stopPropagation();
    }, true);

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        finishDrag(null, true);
        snap();
      }
      schedule();
    });
    const onMotionChange = () => {
      reduced = media.matches;
      finishDrag(null, true);
      snap();
      syncToggle();
      schedule();
    };
    if (media.addEventListener) media.addEventListener('change', onMotionChange);
    else media.addListener(onMotionChange);
    // Measure the flat clipping frame after scroll/layout. A 3D subtree can
    // keep stale intersection bounds after a compositor scroll jump.
    let viewFrame = null;
    function checkView() {
      viewFrame = null;
      const {top, bottom, height} = viewport.getBoundingClientRect();
      const visibleHeight = Math.min(bottom, window.innerHeight) - Math.max(0, top);
      const nextView = height > 0 && visibleHeight >= height * 0.4;
      if (nextView === inView) return;
      inView = nextView;
      if (!inView && !drag?.active) snap();
      schedule();
    }
    function queueViewCheck() {
      if (viewFrame === null) viewFrame = window.requestAnimationFrame(checkView);
    }
    window.addEventListener('scroll', queueViewCheck, { passive: true });
    window.addEventListener('resize', queueViewCheck, { passive: true });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(queueViewCheck, { threshold: [0, 0.4, 1] }).observe(viewport);
    }

    select(index);
    draw();
    syncToggle();
    gallery.setAttribute('data-gallery-ready', '');
    queueViewCheck();
  }

  const init = () => document.querySelectorAll('[data-gallery]').forEach(initGallery);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
