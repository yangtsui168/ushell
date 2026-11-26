(() => {
  'use strict';
  const id = name => document.getElementById(name);
  const play = id('play'), regions = id('regions');
  const image = id('captured'), preview = id('preview'), capture = id('capture');
  const empty = id('capture-empty'), badge = id('capture-kind'), live = id('live');
  const steps = [...document.querySelectorAll('.steps li')];
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const samples = {2:'03',5:'06'};
  const route = [0,1,2,3,7,6,5,4,8,9,10,11];
  const states = ['move','capture','infer','result'];
  const names = ['移动','拍照','识别','记录'];
  const idFor = index => `${'ABC'[Math.floor(index/4)]}${index%4+1}`;
  const coords = index => ({x:(index%4+.5)/4,y:(Math.floor(index/4)+.5)/3});
  const dock = {x:.03,y:.07};
  const done = new Set();
  const tiles = Array.from({length:12},(_,index)=>{
    const card=document.createElement('li');card.textContent=idFor(index);
    if(samples[index])card.dataset.sample='true';regions.append(card);return card;
  });
  let phase='idle', index=-1, place=-1, point=dock, from=dock, to=dock;
  let elapsed=0, last=0, frame=0, running=false, started=false, isVisible=true, hold=0, manual=false;
  const LOOP_HOLD=4500;
  const gantry = window.createGantry?.(id('gantry'));
  if (!gantry) return;
  const note=media.matches?null:document.createElement('span');
  if(note){note.className='loop-note';note.textContent='自动循环';note.hidden=true;play.after(note);}
  function setButton() {
    play.dataset.playing=String(running);
    play.firstElementChild.textContent=media.matches ? (phase==='done' || phase==='idle'?'逐区查看':'下一个分区') : running?'暂停巡检':phase==='done'?'重播巡检':phase==='idle'?'播放巡检':'继续巡检';
    if(note)note.hidden=manual||phase==='idle';
  }
  function clearHold() {if(hold){clearTimeout(hold);hold=0;}}
  function scheduleLoop() {
    if(manual||media.matches)return;
    clearHold();
    hold=setTimeout(()=>{
      hold=0;
      if(!running && isVisible && !document.hidden)start();
    },LOOP_HOLD);
  }
  function drawTexture(region) {
    const ctx=preview.getContext('2d'), {width:w,height:h}=preview;
    let seed=1837*(region+9);
    const random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
    const light=ctx.createLinearGradient(0,0,w,h);light.addColorStop(0,'#c6c5c1');light.addColorStop(.52,'#b6b6b1');light.addColorStop(1,'#8f9696');
    ctx.fillStyle=light;ctx.fillRect(0,0,w,h);
    for(let p=0;p<3100;p++){
      ctx.fillStyle=random()<.55?`rgba(44,49,52,${(random()*.24).toFixed(2)})`:`rgba(254,254,237,${(random()*.35).toFixed(2)})`;
      const size=random()*1.9+.45;ctx.fillRect(random()*w,random()*h,size*1.6,size);
    }
  }
  function showFrame() {
    const stem=samples[index], hasFrame=index>=0 && phase!=='move' && phase!=='idle';
    const result=phase==='result' || phase==='done';
    capture.dataset.phase=phase;
    empty.hidden=hasFrame;empty.textContent=phase==='move'?'相机移动中 · 等待触发':'等待相机到位';
    image.hidden=!(hasFrame && stem);preview.hidden=!(hasFrame && !stem);badge.hidden=!hasFrame;
    if(!hasFrame)return;
    if(stem){
      const url=`assets/panel-${stem}-${result?'vt6':'rgb'}.webp`;
      if(image.getAttribute('src')!==url)image.src=url;
      image.alt=result?'Harvard UHPC 样板的 VT6 分割结果与人工标注对照':'Harvard UHPC 样板输入图';
      badge.textContent=result?'VT6 分割结果 · Harvard UHPC':'Harvard UHPC 样板输入';
    } else {
      if(preview.dataset.tile!==String(index)){drawTexture(index);preview.dataset.tile=String(index);}
      badge.textContent='相机模拟帧';
    }
  }
  function update() {
    const step=phase==='done'?3:states.indexOf(phase), region=index<0?'—':idFor(index), stem=samples[index];
    steps.forEach((el,i)=>{
      el.classList.toggle('is-current',i===step);el.classList.toggle('is-past',i<step);
      if(i===step)el.setAttribute('aria-current','step');else el.removeAttribute('aria-current');
    });
    id('region-id').textContent=`分区 ${region}`;
    id('machine-phase').textContent=phase==='idle'?'待机':phase==='done'?'巡检完成':`${region} / ${names[step]}`;
    id('progress-num').textContent=String(done.size).padStart(2,'0');
    tiles.forEach((tile,i)=>{
      tile.dataset.view=!done.has(i)?'idle':samples[i]?'review':'done';tile.dataset.active=String(i===index && phase!=='done');
      tile.setAttribute('aria-label',`${idFor(i)}，${!done.has(i)?'待巡检':samples[i]?'待人工复核':'已扫描'}`);
    });
    const check=phase==='result' && !!stem;
    live.dataset.tone=check?'review':'';
    const text={idle:['巡检路线待启动','相机从 A1 开始，依次覆盖三行分区。'],move:[`${region} · 相机移动`,'X/Y 滑轨定位到下一拍摄点。'],capture:[`${region} · 停稳拍照`,'当前画面绑定到分区编号。'],infer:[`${region} · 送入视觉模型`,stem?'关联 VT6 裂缝分割结果。':'相机图像进入识别队列。'],result:check?[`${region} · 疑似裂缝待复核`,'保留位置、输入图和分割结果，以便同位复拍。']:[`${region} · 记录拍摄位置`,'按分区归档图像与拍摄位置。'],done:['12 区巡检回放完成','A3、B2 的疑似裂缝位置进入人工复核队列。']}[phase];
    live.querySelector('strong').textContent=text[0];live.querySelector('p').textContent=text[1];
    showFrame();setButton();
  }
  function duration() {
    if(phase==='move')return 285+Math.hypot(to.x-from.x,to.y-from.y)*300;
    if(phase==='capture')return 255;
    if(phase==='infer')return samples[index]?440:212;
    return samples[index]?1350:240;
  }
  function draw() {
    const progress=phase==='idle'||phase==='done'?1:Math.min(1,elapsed/duration());
    if(phase==='move'){
      const t=progress*progress*(3-2*progress);
      point={x:from.x+(to.x-from.x)*t,y:from.y+(to.y-from.y)*t};
    }
    gantry.render({...point,phase,progress,activeIndex:index,completed:[...done],flagged:[...done].filter(i=>samples[i])});
  }
  function select(placeIndex) {
    place=placeIndex;index=route[place];from=point;to=coords(index);phase='move';elapsed=0;
  }
  function advance() {
    elapsed=0;
    if(phase==='move'){point=to;phase='capture';}
    else if(phase==='capture')phase='infer';
    else if(phase==='infer'){phase='result';done.add(index);}
    else if(place+1<route.length)select(place+1);
    else {phase='done';running=false;update();draw();scheduleLoop();return;}
    update();draw();
  }
  function tick(now) {
    frame=0;if(!running)return;
    if(last)elapsed+=Math.min(now-last,85);
    last=now;
    if(elapsed>=duration())advance();else if(isVisible && (phase==='move'||phase==='capture'))draw();
    if(running)frame=requestAnimationFrame(tick);
  }
  function pause() {running=false;cancelAnimationFrame(frame);frame=last=0;clearHold();setButton();}
  function start() {clearHold();started=true;done.clear();point=dock;select(0);running=true;update();draw();frame=requestAnimationFrame(tick);}
  function stepWithoutMotion() {
    if(phase==='idle' || phase==='done'){done.clear();place=-1;}
    if(place+1>=route.length){phase='done';update();draw();return;}
    select(place+1);point=to;phase='result';done.add(index);update();draw();
  }
  play.addEventListener('click',()=>{
    started=true;
    if(running){manual=true;pause();return;}
    if(media.matches){manual=true;stepWithoutMotion();return;}
    manual=false;
    if(phase==='idle'||phase==='done')start();
    else {running=true;setButton();frame=requestAnimationFrame(tick);}
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden && running)pause();});
  media.addEventListener?.('change',()=>{if(media.matches && running)pause();else setButton();});
  if('ResizeObserver' in window)new ResizeObserver(draw).observe(id('machine-view'));
  else window.addEventListener('resize',draw);
  if('IntersectionObserver' in window)new IntersectionObserver(([entry])=>{
    isVisible=entry.isIntersecting;
    if(isVisible && !started && !media.matches && !document.hidden)start();
    else if(isVisible && !running && phase==='done' && !manual && !media.matches && !document.hidden)start();
    if(isVisible)draw();
  },{threshold:.35}).observe(id('machine-view'));
  update();draw();play.disabled=false;
})();
