(() => {
  'use strict';
  const $ = name => document.getElementById(name);
  const ns = 'http://www.w3.org/2000/svg';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const color = ['#1a50cc','#a64a29','#087970','#7751aa','#a46900','#3d6481','#b33470','#346b25'];
  const foldColors = ['#2256c5','#8252af','#0d746c','#a44a2d','#3d6591'];
  const format = new Intl.NumberFormat('zh-CN', {maximumFractionDigits: 2});
  const clamp = t => Math.max(0, Math.min(1,t));
  const interp = (x,a,b,c,d) => c + clamp((x-a)/(b-a)) * (d-c);
  const ease = t => t * t * (3 - 2 * t);
  let uid = 0;
  function svg(name, attrs = {}, text) {
    const el = document.createElementNS(ns, name);
    for (const [k,v] of Object.entries(attrs)) el.setAttribute(k,v);
    if (text != null) el.textContent = text;
    return el;
  }
  function child(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text != null) el.textContent = text;
    return el;
  }
  function clock(update) {
    let frame = 0, generation = 0;
    return {
      stop() { generation++; cancelAnimationFrame(frame); },
      run(duration, from = 0, done, finishReduced = true) {
        this.stop(); const token = generation;
        if (reduce.matches || from >= 1) { if (finishReduced) update(1); if (done) done(); return; }
        let start;
        const tick = now => {
          if (token !== generation) return;
          if (start === undefined) start = now;
          const t = reduce.matches ? 1 : clamp(from + (now-start)/duration);
          update(t);
          if (t < 1) frame = requestAnimationFrame(tick); else if (done) done();
        };
        update(from); frame = requestAnimationFrame(tick);
      }
    };
  }
  function onceVisible(element, fn) {
    if (!('IntersectionObserver' in window)) { fn(); return; }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { observer.disconnect(); fn(); }
    }, {threshold: .23});
    observer.observe(element);
  }
  function ticks(axis, count) {
    const source = Array.isArray(axis.ticks) && axis.ticks.length ? axis.ticks : null;
    let step = axis.step;
    if (!(step > 0)) {
      const raw = (axis.max-axis.min)/count, scale = 10 ** Math.floor(Math.log10(raw));
      step = ([1,2,2.5,5,10].find(n => n >= raw/scale) || 10) * scale;
    }
    const values = source || Array.from({length:Math.min(40,Math.floor((axis.max-axis.min)/step+1.00001))},(_,i) => axis.min+i*step);
    if (values.length > count+1) {
      const stride = Math.ceil((values.length-1)/count);
      return values.filter((_,i) => i%stride===0);
    }
    return values;
  }
  function axes(config, width, height) {
    const pad = {l: width < 360 ? 45 : 53, r: width < 420 ? 23 : 35, t:35, b:62};
    const w = width-pad.l-pad.r, h = height-pad.t-pad.b;
    const x = v => pad.l + (v-config.x.min)/(config.x.max-config.x.min)*w;
    const y = v => pad.t + h - (v-config.y.min)/(config.y.max-config.y.min)*h;
    const el = svg('svg', {viewBox:`0 0 ${width} ${height}`, role:'img','aria-label':config.title});
    for (const v of ticks(config.y, 6)) {
      el.append(svg('line',{x1:pad.l,x2:pad.l+w,y1:y(v),y2:y(v),class:'plot-grid'}),svg('text',{x:pad.l-7,y:y(v)+4,'text-anchor':'end',class:'plot-label'},format.format(v)));
    }
    for (const v of ticks(config.x, width < 435 ? 4 : 8)) {
      el.append(svg('line',{x1:x(v),x2:x(v),y1:pad.t,y2:pad.t+h,class:'plot-grid'}),svg('text',{x:x(v),y:pad.t+h+22,'text-anchor':'middle',class:'plot-label'},format.format(v)));
    }
    el.append(svg('path',{d:`M${pad.l} ${pad.t}V${pad.t+h}H${pad.l+w}`,class:'plot-axis',fill:'none'}),svg('text',{x:pad.l,y:20,class:'plot-unit'},config.y.label),svg('text',{x:pad.l+w,y:height-11,'text-anchor':'end',class:'plot-unit'},config.x.label));
    return {el,x,y,pad,w,h};
  }
  function legend(entries) {
    const result = child('div','plot-legend');
    for (const [name,hex,type] of entries) {
      const item = child('span'); const swatch = child('i',type || ''); swatch.style.setProperty('--series',hex);
      item.append(swatch,document.createTextNode(name)); result.append(item);
    }
    return result;
  }
  function chart(element,{mode='lines',minHeight=238}={}) {
    let config, progress=1, layers=[], marker, clip, a, width=0, kind=mode;
    function set(next) { config=next; draw(true); }
    function draw(force) {
      if (!config) return;
      const nextWidth = Math.max(240, Math.round(element.clientWidth || 360));
      if (!force && nextWidth===width) return;
      width=nextWidth;
      const height = Math.min(417,Math.max(minHeight,width*(width < 460 ? .65 : .44)));
      a = axes(config,width,height);
      marker = clip = null;
      const {el,x,y,pad,w,h} = a;
      const defs=svg('defs'), chartId = `plot-clip-${++uid}`;
      const boundary = svg('clipPath',{id:chartId}); boundary.append(svg('rect',{x:pad.l-1,y:pad.t-1,width:w+2,height:h+2})); defs.append(boundary);
      const clipped = svg('g',{'clip-path':`url(#${chartId})`}); el.append(defs,clipped);
      const entries = [];
      if (kind==='points') {
        const series=config.series;
        clipped.append(svg('path',{d:`M${x(config.x.min)} ${y(config.y.min)}L${x(config.x.max)} ${y(config.y.max)}`,stroke:'#6e87ad','stroke-dasharray':'5 5',fill:'none'}));
        layers=series.map((s,i) => {
          const hue=foldColors[i], group=svg('g',{'data-fold':i,fill:hue});
          const d=s.points.map(([xp,yp])=>`M${x(xp).toFixed(2)} ${y(yp).toFixed(2)}h.02`).join('');
          group.append(svg('path',{d,stroke:hue,'stroke-width':'4','stroke-linecap':'round',fill:'none'}));clipped.append(group);return group;
        });
        entries.push(['实测＝预测','#6e87ad','dashed']);
      } else {
        if (kind==='rig') {
          const id=`reveal-${uid}`; const clipPath=svg('clipPath',{id});
          clip=svg('rect',{x:pad.l-1,y:pad.t-3,width:0,height:h+6}); clipPath.append(clip);defs.append(clipPath);
          clipped.setAttribute('clip-path',`url(#${id})`);
        }
        layers=config.series.map((s,i) => {
          const isDash = kind==='fit' && i===1;
          const hue=kind==='rig' ? '#a75526' : (s.color || color[i%color.length]);
          const length=s.points.length;
          const d=s.points.map(([xp,yp],j) => `${j===0?'M':'L'}${x(xp).toFixed(2)} ${y(yp).toFixed(2)}`).join('');
          const path=svg('path',{d,stroke:hue,fill:'none','stroke-width':kind==='fit' ? 3.1 : 2.65,'stroke-linejoin':'round','stroke-linecap':'round','data-series':i});
          if (isDash) path.setAttribute('stroke-dasharray','6 4');
          const id=`sweep-${uid}-${i}`, mask=svg('mask',{id,maskUnits:'userSpaceOnUse',x:pad.l-8,y:pad.t-8,width:w+16,height:h+16});
          const stroke=svg('path',{d,fill:'none',stroke:'white','stroke-width':7,'stroke-linecap':'butt','stroke-linejoin':'round',pathLength:100,'stroke-dasharray':'100 100'});
          if (kind!=='rig') { mask.append(stroke);defs.append(mask);path.setAttribute('mask',`url(#${id})`); }
          clipped.append(path);
          if (length===1) clipped.append(svg('circle',{cx:x(s.points[0][0]),cy:y(s.points[0][1]),r:3,fill:hue}));
          entries.push([s.name,hue,isDash?'dashed':'']);
          return {path,stroke};
        });
        if (kind==='rig') { marker=svg('circle',{r:4.3,fill:'#a75526',stroke:'white','stroke-width':1.3});el.append(marker); }
      }
      element.dataset.chart = config.id || config.title;
      element.replaceChildren(el,legend(entries));
      render(progress);
    }
    function render(t) {
      progress = t;
      if (!config || !a) return;
      if (kind==='points') {
        layers.forEach((g,i) => {
          const active=t<0 || i===t;
          g.style.opacity=t<0 ? '.43' : active ? '.78' : '.08';
          if (active) g.parentNode.append(g);
        });
      } else if (kind==='rig') {
        const points=config.series[0].points;
        const v=t;
        clip.setAttribute('width',Math.max(0,a.x(v)-a.pad.l+1));
        marker.style.display=t <= 0 ? 'none' : '';
        if (t > 0) {
          const index=points.findIndex(([xx])=>xx>=v);
          const [px,py]=index<=0 ? (index===0 ? points[0] : points.at(-1)) : points[index];
          const [lx,ly]=index>0 ? points[index-1] : [px,py];
          const portion=px===lx ? 1 : (v-lx)/(px-lx);
          marker.setAttribute('cx',a.x(v)); marker.setAttribute('cy',a.y(ly+portion*(py-ly)));
        }
      } else {
        layers.forEach(({path,stroke},i) => {
          const pct=kind==='fit' ? (i===0 ? ease(clamp(t/.62)) : ease(clamp((t-.31)/.69))) : ease(clamp((t - Math.min(i,4)*.05)/(1 - Math.min(i,4)*.05)));
          path.style.opacity=pct===0?'0':'1'; stroke.setAttribute('stroke-dashoffset',((1-pct)*100).toFixed(2));
        });
      }
    }
    if ('ResizeObserver' in window) new ResizeObserver(()=>draw(false)).observe(element);
    return {set,render};
  }

  function drawOnce(element, instance, duration) {
    if (reduce.matches) return;
    onceVisible(element, () => clock(instance.render).run(duration));
  }
  // Looping is the default: the stage replays after a short dwell so a reader who
  // arrives mid-scroll still sees the whole sequence. Any manual pause stops it.
  function loopNote(button) {
    const note=child('span','loop-note','自动循环');
    button.after(note);
    return note;
  }
  function motion(panel, button, duration, draw, keyframes, hold=1700) {
    let progress=reduce.matches ? 1 : 0, playing=false, requested=false, timer=0;
    const ticker=clock(t=>{progress=t;draw(t);});
    const label=button.textContent.replace(/^播放/,'');
    const note=reduce.matches?null:loopNote(button);
    function clearTimer(){if(timer){clearTimeout(timer);timer=0;}}
    function sync() {
      button.textContent=reduce.matches?'下一阶段':(playing?'暂停':progress>=1?'重新播放':progress>0?'继续':'播放')+label;
      if(note)note.hidden=requested;
    }
    function pause() {clearTimer();ticker.stop();playing=false;sync();}
    function replay() {
      timer=setTimeout(()=>{
        timer=0;if(!playing||document.hidden)return;
        progress=0;draw(0);run();
      },hold);
    }
    function run() {clearTimer();playing=true;sync();ticker.run(duration,progress>=1?0:progress,reduce.matches?null:replay);}
    draw(progress);pause();
    button.addEventListener('click',()=>{
      requested=true;
      if (playing) {pause();return;}
      if (reduce.matches) {progress=keyframes.find(t=>t>progress+.001)??0;draw(progress);pause();return;}
      run();
    });
    onceVisible(panel,()=>{if (!requested && !reduce.matches) run();});
    document.addEventListener('visibilitychange',()=>{if(document.hidden && playing) pause();});
  }
  const selected = new Map((window.structureCharts || []).map(c=>[c.id,c]));
  for (const box of document.querySelectorAll('[data-structure]')) {
    const data=selected.get(box.dataset.structure);
    if (data) {
      const plot=chart(box,{minHeight:220});plot.set(data);drawOnce(box,plot,750);
    }
  }
  const mix = window.mixEvidence;
  if (mix) {
    const scatter=chart($('fold-plot'),{mode:'points',minHeight:227});
    const axis={min:50,max:300,step:50};
    const msg=$('fold-summary');
    const summary=msg.textContent;
    scatter.set({id:'oof',title:'28 天实测与折外预测散点',x:{...axis,label:'实测（MPa）'},y:{...axis,label:'预测（MPa）'},series:mix.folds.map(points=>({points}))});
    const rows=mix.folds.map((_,i)=>{
      const el=child('li');el.append(child('b','',`第 ${i+1} 折`),child('span','','折外'));return el;
    });
    $('fold-grid').replaceChildren(...rows);
    let previous;
    function showFold(i) {
      if(previous===i)return;previous=i;scatter.render(i);
      rows.forEach((el,j)=>{el.classList.toggle('is-current',i===j);el.lastChild.textContent=i<0?'折外':i===j?'检验':'训练';});
      msg.textContent=i<0?summary:`第 ${i+1} 折 · ${mix.folds[i].length} 个检验样本 · MAE ${mix.foldMae[i].toFixed(2)} MPa`;
    }
    showFold(-1);
    if(!reduce.matches)onceVisible($('fold-plot'),()=>clock(t=>showFold(t>=1?-1:Math.min(4,Math.floor(t*5)))).run(3150));
  }
  const model=window.constitutiveEvidence;
  if (model?.charts?.length) {
    const first=model.charts[0];
    const ui=chart($('rig-chart'),{mode:'rig',minHeight:222});
    ui.set({...first,id:'specimen',title:'受压试验应力–应变曲线',series:[first.series[0]]});
    const pts=first.series[0].points;
    const peak=pts.reduce((a,b)=>a[1]>b[1]?a:b);
    const crossing=pts.findIndex(([,y])=>y>=.8*peak[1]);
    const [x0,y0]=pts[Math.max(0,crossing-1)], [x1,y1]=pts[Math.max(0,crossing)];
    const engagement=y1===y0 ? x1 : interp(.8*peak[1],y0,y1,x0,x1);
    const end=pts.at(-1)[0];
    const stageCopy=['压头下移，接触试件','传感器独立记录试件荷载','四柱接入旁路，试件荷载独立计量','峰后应力下降，继续采集荷载与变形'];
    const rig=window.createCompressionRig?.($('compression-rig'));
    let currentStep=-1;
    function renderRig(t) {
      rig?.render(t);
      const x=t<.44 ? interp(t,.22,.44,0,engagement) : t<.61 ? interp(t,.44,.61,engagement,peak[0]) : interp(t,.61,.86,peak[0],end);
      ui.render(x);
      const s=t<.22?0:t<.44?1:t<.61?2:3;
      if (currentStep===s) return;
      currentStep=s;$('rig-status').textContent=stageCopy[s];
      [...$('rig-stages').children].forEach((el,i)=>{el.classList.toggle('is-current',i===s);el.classList.toggle('is-past',i<s);});
    }
    motion($('rig-chart'),$('rig-play'),3800,renderRig,[.22,.44,.61,1],2100);
    const render=window.createDnnStage?.($('dnn-stage'),model.network);
    if(typeof render==='function') motion($('dnn-stage'),$('network-play'),render.duration || 2750,render,render.keyframes || [0,.36,.64,1],2600);
    for (const c of model.charts) {
      const card=child('article','fit-entry');
      const box=child('div','plot');
      const maxima=c.series.map(s=>Math.max(...s.points.map(([,y])=>y)));
      const suffix=`峰值相差 ${Math.abs(maxima[0]-maxima[1]).toFixed(1)} MPa`;
      card.append(child('h4','',c.title.replace(/^案例\s*/,'').replace(/^[A-C]\s*[·：:]\s*/,'')),box,child('p','fit-value',suffix));
      $('fit-grid').append(card);
      const cmp=chart(box,{mode:'fit',minHeight:209});cmp.set(c);drawOnce(box,cmp,1120);
    }
  }
  function reveal(element) {
    if(reduce.matches || !element.animate)return;
    const parts=element.hasAttribute('data-sequence') ? [...element.children] : element.matches('.chapter-head') ? [...element.children] : [element];
    parts.forEach((el,i)=>el.animate([{opacity:.68,transform:'translate3d(0,12px,0)'},{opacity:1,transform:'translate3d(0,0,0)'}],{duration:620,delay:Math.min(i,5)*70,easing:'cubic-bezier(.22,1,.36,1)',fill:'both'}));
  }
  document.querySelectorAll('[data-reveal],[data-sequence]').forEach(el => onceVisible(el,()=>reveal(el)));
  // Each scene renders a deterministic pose. Playback never locks out seeking or pausing.
  function mountScene(root, button, factory, controls=null, hold=1700) {
    const scene=factory?.(root);
    if(!scene?.render) {button.disabled=true;return;}
    const label=button.textContent.replace(/^播放/,'');
    const steps=scene.keyframes || [0,1];
    const marks=steps;
    const cue=scene.stageViews || steps;
    const buttons=controls?.buttons || [];
    const range=controls?.range;
    const note=reduce.matches?null:loopNote(button);
    let progress=0, playing=false, requested=false, lastStep=-1, timer=0;
    const ticker=clock(paint);
    function paint(t) {
      progress=clamp(t);
      scene.render(progress);
      if (range) {
        const value=Math.round(progress*1000);
        if (Number(range.value)!==value) range.value=value;
        const index=marks.reduce((active,start,i)=>progress+1e-6>=start?i:active,0);
        if (index!==lastStep) {
          lastStep=index;
          buttons.forEach((b,i)=>{if(i===index)b.setAttribute('aria-current','step');else b.removeAttribute('aria-current');});
          range.setAttribute('aria-valuetext',buttons[index]?.textContent || '');
        }
      }
    }
    function syncLabel() {
      root.dataset.playback=playing?'playing':progress>=1?'done':progress>0?'paused':'ready';
      button.textContent=reduce.matches?'下一阶段':(playing?'暂停':progress>=1?'重新播放':progress>0?'继续':'播放')+label;
      if(note)note.hidden=requested;
    }
    function clearTimer(){if(timer){clearTimeout(timer);timer=0;}}
    function pause() {clearTimer();ticker.stop();playing=false;syncLabel();}
    function replay() {
      timer=setTimeout(()=>{
        timer=0;if(!playing||document.hidden)return;
        progress=0;paint(0);run();
      },hold);
    }
    function run() {clearTimer();playing=true;syncLabel();ticker.run(scene.duration || 6000,progress>=1?0:progress,reduce.matches?null:replay);}
    function seek(t) {requested=true;pause();paint(t);syncLabel();}
    paint(reduce.matches?1:0);syncLabel();
    // Pointer focus precedes click; let click pause from the actual running state.
    button.addEventListener('pointerdown',()=>{requested=true;});
    button.addEventListener('click',()=>{
      requested=true;
      if(playing) {pause();return;}
      if(reduce.matches) {seek(cue.find(t=>t>progress+.001)??cue[0]);return;}
      run();
    });
    buttons.forEach((b,i)=>b.addEventListener('click',()=>seek(cue[i])));
    if(range) {
      range.addEventListener('pointerdown',()=>{requested=true;pause();});
      range.addEventListener('input',()=>seek(Number(range.value)/1000));
    }
    const panel=root.parentElement;
    panel.addEventListener('focusin',()=>{if(!requested && playing)pause();});
    if ('IntersectionObserver' in window) {
      const view=new IntersectionObserver(([entry])=>{
        if(!entry.isIntersecting || entry.intersectionRatio<.22) {if(playing)pause();return;}
        if(requested || reduce.matches || document.hidden || panel.contains(document.activeElement))return;
        if(!playing)run();
      },{threshold:[0,.12,.22]});
      view.observe(root);
    }
    document.addEventListener('visibilitychange',()=>{if(document.hidden && playing)pause();});
    reduce.addEventListener?.('change',()=>{
      if(playing)pause();
      if(reduce.matches)paint(cue.find(t=>t>=progress)??1);
      syncLabel();
    });
  }
  mountScene($('trust-stage'),$('trust-play'),window.createTrustStage,null,1900);
  mountScene($('crack-stage'),$('crack-play'),window.createCrackStage,null,1900);
  mountScene($('validation-stage'),$('val-play'),window.createValidationStage,null,1600);
  mountScene($('erection-scene'),$('erection-play'),window.createErectionScene,{
    buttons:[...document.querySelectorAll('[data-erection-step]')],range:$('erection-scrub')
  },1400);

  // 试验实拍：整组照片循环轮播，悬停或聚焦时让位给读者
  (function gallery() {
    const box=document.querySelector('[data-gallery]');
    if (!box) return;
    const slides=[...box.querySelectorAll('.gallery-slide')];
    const dots=[...box.querySelectorAll('.gallery-dots button')];
    if (slides.length<2) return;
    let index=0, timer=0, held=false, visible=false;
    function show(next) {
      index=(next+slides.length)%slides.length;
      slides.forEach((slide,i)=>slide.classList.toggle('is-current',i===index));
      dots.forEach((dot,i)=>i===index?dot.setAttribute('aria-current','true'):dot.removeAttribute('aria-current'));
    }
    function stop() {if(timer){clearTimeout(timer);timer=0;}}
    function schedule() {
      stop();
      if (held || !visible || document.hidden || reduce.matches) return;
      timer=setTimeout(()=>{show(index+1);schedule();},5200);
    }
    dots.forEach((dot,i)=>dot.addEventListener('click',()=>{show(i);schedule();}));
    box.addEventListener('pointerenter',()=>{held=true;stop();});
    box.addEventListener('pointerleave',()=>{held=false;schedule();});
    box.addEventListener('focusin',()=>{held=true;stop();});
    box.addEventListener('focusout',()=>{held=false;schedule();});
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;visible?schedule():stop();},{threshold:[0,.35]}).observe(box);
    } else {visible=true;schedule();}
    document.addEventListener('visibilitychange',()=>document.hidden?stop():schedule());
    show(0);
  })();

  const navLinks=[...document.querySelectorAll('.nav a')];
  const navSections=navLinks.map(a=>document.querySelector(a.hash));
  const spineLinks=[...document.querySelectorAll('.spine a')];
  const spineRail=document.querySelector('.spine ol');
  let ticking=false;
  function pagePosition() {
    const bottom=Math.max(1,document.documentElement.scrollHeight-innerHeight);
    $('reading-progress').style.transform=`scaleX(${clamp(scrollY/bottom)})`;
    const cut=$('header').getBoundingClientRect().bottom+innerHeight*.27;
    let active=-1;
    navSections.forEach((section,i)=>{if(section.getBoundingClientRect().top<cut)active=i;});
    const passport=$('passport').getBoundingClientRect().top<cut;
    navLinks.forEach((a,i)=>{if(!passport && i===active)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current');});
    const current=passport?6:active;
    spineLinks.forEach((a,i)=>a.toggleAttribute('aria-current',i===current));
    if(spineRail)spineRail.style.setProperty('--fill',current<0?'0':((current+.55)/7).toFixed(3));
    const shell=document.querySelector('.shell-nav');
    if(passport)shell.setAttribute('aria-current','location');else shell.removeAttribute('aria-current');
    ticking=false;
  }
  function queuePosition(){if(!ticking){ticking=true;requestAnimationFrame(pagePosition);}}
  window.addEventListener('scroll',queuePosition,{passive:true});window.addEventListener('resize',queuePosition);pagePosition();
})();