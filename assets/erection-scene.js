/* Offline perspective renderer for the Plate.blend erection rig. No network or autonomous playback. */
(() => {
  'use strict';
  const duration = 12000;
  const keyframes = Object.freeze([0, .22, .38, .82]);
  const stageViews = Object.freeze([0, .29, .62, 1]);
  const labels = [
    '装运：叠合楼板固定于平板车上。', '到场：平板车停稳，吊具移入作业位置。',
    '起吊：四点吊索张紧，叠合楼板从运输车上抬升。', '就位：楼板对准支承并下放。'
  ];
  const rgb = (hex) => [16, 8, 0].map(k => ((hex >> k) & 255) / 255);
  const palette = Object.fromEntries(Object.entries({
    concrete: 0xe2eaf0, steel: 0x75b9e3, eye: 0x95b2c8, rig: 0x9db4c6, hook: 0xf5bc58,
    blue: 0x5285c4, deepBlue: 0x254971, glass: 0x73afcf, trim: 0x647d96, frame: 0x2b3a4f,
    rubber: 0x172130, hub: 0xa4bacb, lamp: 0xb7dbeb, alert: 0xe5a965, deck: 0x687e94,
    crib: 0xb98655, foundation: 0x4e6075, bearing: 0x708da7, lane: 0x5a708a, guide: 0x71d8ff,
  }).map(([key, color]) => [key, rgb(color)]));
  const clamp = (v) => Math.max(0, Math.min(1, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const ease = (x) => (x = clamp(x), x * x * (3 - 2 * x));
  const ramp = (p, a, b) => ease((p - a) / (b - a));
  const lerp3 = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
  const sub = (a, b) => a.map((v, i) => v - b[i]);
  const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
  const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
  const normal = (a) => { const d = Math.hypot(...a) || 1; return a.map(v => v / d); };

  // Column-major matrices; Z is up, matching Blender.
  function cameraMatrix(eye, aim, lens, aspect) {
    const forward = normal(sub(aim, eye)), x = normal(cross(forward, [0, 0, 1]));
    const y = cross(x, forward), z = forward.map(v => -v);
    const fy = 1 / Math.tan(lens * Math.PI / 360), fx = fy / aspect;
    const near = .2, far = 40, az = (far + near) / (near - far), bz = 2 * far * near / (near - far);
    return new Float32Array([
      fx*x[0], fy*y[0], az*z[0], -z[0], fx*x[1], fy*y[1], az*z[1], -z[1], fx*x[2], fy*y[2], az*z[2], -z[2],
      -fx*dot(x,eye), -fy*dot(y,eye), -az*dot(z,eye)+bz, dot(z,eye)
    ]);
  }
  function binary(value, Type) {
    const raw = atob(value), out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return new Type(out.buffer);
  }
  function polyhedron(faces) {
    const vertices = [], indices = [];
    for (const face of faces) {
      const n = normal(cross(sub(face[1],face[0]), sub(face[2],face[0]))), start = vertices.length / 6;
      for (const v of face) vertices.push(...v, ...n);
      for (let i=1; i<face.length-1; i++) indices.push(start, start+i, start+i+1);
    }
    return [new Float32Array(vertices), new Uint16Array(indices)];
  }
  function extrusion(points, width) {
    const near = points.map(([x,z]) => [x,-width/2,z]);
    const far = points.map(([x,z]) => [x,width/2,z]);
    return [near, [...far].reverse(), ...near.map((a,i) => {
      const j = (i + 1) % near.length; return [near[j],a,far[i],far[j]];
    })];
  }
  function tireMeshes() {
    const rings = [[-.50,0],[-.50,.39],[-.43,.48],[-.33,.5],[.33,.5],[.43,.48],[.50,.39],[.50,0]];
    const ring = ([y,r]) => Array.from({length: 24}, (_,i) => {
      const a = i * Math.PI/12; return [Math.cos(a)*r, y, Math.sin(a)*r];
    });
    const faces = [];
    for (let i = 0; i < rings.length - 1; i++) {
      const a = ring(rings[i]), b = ring(rings[i+1]);
      for (let j=0; j<a.length; j++) {
        const k = (j+1)%a.length;
        faces.push(i===0 ? [a[j],b[j],b[k]] : i===rings.length-2 ? [a[k],a[j],b[j]] : [a[k],a[j],b[j],b[k]]);
      }
    }
    return faces;
  }

  function scenePose(p, aspect, data) {
    // Site and vehicle motions are authored here, not claimed as motion from Plate.blend.
    const arrival = ramp(p, .035, .267), exit = ramp(p, .555, .792);
    const tx = mix(-1.43,0,arrival) + 6.8*exit;
    const loadX = p < .38 ? tx : .13*ramp(p,.82,.936);
    const loadY = 1.30*ramp(p,.822,.915);
    const settle = .646*ramp(p,.877,.978);
    const frame = p<.38?1:p<.50?mix(1,121,(p-.38)/.12):p<.82?mix(121,241,(p-.50)/.32):241;
    const sample=(frame-1)/4, si=Math.floor(sample);
    const rise=mix(data.slabLocation[si][2],data.slabLocation[Math.min(si+1,data.frames.length-1)][2],sample-si);
    const surface=.542-settle, hover=(1-ramp(p,.207,.327))*1.65+.50*ramp(p,.98,1);
    const portrait=aspect<1.40;
    const orbit=ramp(p,.20,.52), land=ramp(p,.80,.995);
    const sourceDir = data.camera.direction, loadZ=surface+rise;
    const arriveTilt=.09*ramp(p,.22,.29)*(1-ramp(p,.34,.52));
    const departingTruck=ramp(p,.41,.55)*(1-ramp(p,.553,.66));
    const aim=lerp3([mix(tx+.26,.08,orbit)+.24*departingTruck,.17,mix(.47,1.19,orbit)+arriveTilt-(portrait?.27:.12)*departingTruck], [loadX, .99, .67],land);
    const radius=mix(mix(4.19,3.75,orbit),3.60,land) * (portrait ? 1.14*Math.max(1,1.14/aspect) : 1);
    const azimuth=normal(lerp3([.44,-.90,0],[-sourceDir[0],-sourceDir[1],0],orbit));
    const eye=[aim[0]+azimuth[0]*radius,aim[1]+azimuth[1]*radius,aim[2]+mix(mix(2.32,1.55,orbit),2.37,land)];
    return {tx, exit, loadX, loadY, loadZ, surface, hover, settle, sample, eye,
      camera:cameraMatrix(eye,aim,portrait?41:39,aspect)};
  }
  const boxFaces = extrusion([[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]],1);
  const cabFaces = extrusion([[-.48,-.5],[.5,-.5],[.5,.12],[.26,.49],[-.36,.49],[-.48,.34]],1);
  const VERT = `
    attribute vec3 aPosition, aNormal;
    uniform mat4 uCamera, uModel;
    varying vec3 vWorld, vNormal;
    void main() {
      vec4 world = uModel * vec4(aPosition,1.0);
      mat3 r = mat3(uModel);
      vec3 lens = vec3(dot(r[0],r[0]),dot(r[1],r[1]),dot(r[2],r[2]));
      vNormal = r * (aNormal / max(lens,vec3(0.000001)));
      vWorld = world.xyz;
      gl_Position = uCamera * world;
    }`;
  const FRAG = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif
    varying vec3 vWorld, vNormal;
    uniform vec3 uEye, uColor, uSlab, uTruck;
    uniform float uMode;
    void main() {
      if (uMode > 1.5) {
        vec2 pt = vWorld.xy;
        vec2 cell = abs(fract(pt * 2.0 + 0.5) - 0.5);
        float line = 1.0-smoothstep(0.004,0.018,min(cell.x,cell.y));
        line *= 1.0-smoothstep(2.0,6.0,distance(pt,uSlab.xy));
        float glow = exp(-dot(pt-vec2(0.0,0.7),pt-vec2(0.0,0.7))*0.105);
        vec3 col = mix(vec3(0.065,0.097,0.15),vec3(0.21,0.266,0.35),glow) + vec3(0.11,0.15,0.20)*line*0.26;
        vec2 s = (pt-uSlab.xy)/vec2(1.42,0.68);
        vec2 t = (pt-uTruck.xy-vec2(0.32,0.0))/vec2(1.87,0.73);
        float shade = exp(-dot(s,s)*2.5) * (0.55-0.21*clamp(uSlab.z,0.0,1.0)) + exp(-dot(t,t)*2.36)*0.64;
        col *= 1.0-min(shade,0.85);
        gl_FragColor = vec4(col,1.0);
      } else {
        vec3 n = normalize(vNormal), view = normalize(uEye - vWorld);
        vec3 light = normalize(vec3(0.52,-0.66,1.0));
        float diffuse = max(dot(n,light),0.0);
        float fill = max(dot(n,normalize(vec3(-0.65,0.6,0.22))),0.0);
        float edge = pow(1.0-max(dot(view,n),0.0),3.0) * max(0.0,n.z+0.35);
        float spec = pow(max(dot(n,normalize(light+view)),0.0),mix(10.0,35.0,uMode));
        vec3 col = uColor*(0.48+0.49*diffuse+0.13*fill) + vec3(0.18,0.26,0.34)*(edge*0.52) + spec*vec3(0.19,0.21,0.22)*uMode;
        if (uMode < 0.1) {
          float grain = fract(sin(dot(floor(vWorld.xy*235.0),vec2(12.9898,78.233))) * 14358.5453);
          col *= 0.972 + 0.041*grain;
        }
        gl_FragColor = vec4(col,1.0);
      }
    }`;

  function setupGL(gl, data) {
    function shader(kind, source) {
      const s = gl.createShader(kind);
      gl.shaderSource(s, source); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
      return s;
    }
    const program = gl.createProgram(), vs = shader(gl.VERTEX_SHADER, VERT), fs = shader(gl.FRAGMENT_SHADER, FRAG);
    gl.attachShader(program,vs); gl.attachShader(program,fs); gl.linkProgram(program);
    gl.deleteShader(vs); gl.deleteShader(fs);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const uniform = Object.fromEntries(['Camera','Model','Eye','Color','Slab','Truck','Mode'].map(n => [n,gl.getUniformLocation(program,`u${n}`)]));
    const pos = gl.getAttribLocation(program,'aPosition'), nor = gl.getAttribLocation(program,'aNormal');
    gl.enableVertexAttribArray(pos); gl.enableVertexAttribArray(nor);
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(0,0,0,0);
    function upload(vertices, indices) {
      const v = gl.createBuffer(), i = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER,v); gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,i); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
      return {v,i,count:indices.length};
    }
    const imported = data.meshes.map(mesh => {
      const packed = binary(mesh.v,Int16Array);
      const vertices = Float32Array.from(packed,(v,i) => v/(i%6<3?data.positionScale:32767));
      return upload(vertices,binary(mesh.i,Uint16Array));
    });
    const parts = data.parts.map(part => ({...part, rows:binary(part.rows,Int16Array), mesh:imported[part.mesh]}));
    const box = upload(...polyhedron(boxFaces));
    const tire = upload(...polyhedron(tireMeshes()));
    const cab = upload(...polyhedron(cabFaces));
    const floor = upload(...polyhedron([[[-20,-20,0],[20,-20,0],[20,20,0],[-20,20,0]]]));
    const model = new Float32Array(16); model[15]=1;
    let lastMesh=null, lastColor=null, lastMode=-1;
    function mesh(m, col, mode=.36) {
      if (lastMesh !== m) {
        gl.bindBuffer(gl.ARRAY_BUFFER,m.v); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,m.i);
        gl.vertexAttribPointer(pos,3,gl.FLOAT,false,24,0); gl.vertexAttribPointer(nor,3,gl.FLOAT,false,24,12);
        lastMesh = m;
      }
      if (col !== lastColor) { gl.uniform3fv(uniform.Color,palette[col]); lastColor=col; }
      if (mode !== lastMode) { gl.uniform1f(uniform.Mode,mode); lastMode=mode; }
      gl.uniformMatrix4fv(uniform.Model,false,model);
      gl.drawElements(gl.TRIANGLES,m.count,gl.UNSIGNED_SHORT,0);
    }
    function solid(m, col, x,y,z, sx,sy,sz, twist=0, mode=.36) {
      const c=Math.cos(twist),s=Math.sin(twist);
      model[0]=sx*c; model[1]=0; model[2]=-sx*s;
      model[4]=0; model[5]=sy; model[6]=0;
      model[8]=sz*s; model[9]=0; model[10]=sz*c;
      model[12]=x; model[13]=y; model[14]=z;
      mesh(m,col,mode);
    }
    const cube = (col,x,y,z,sx,sy,sz) => solid(box,col,x,y,z,sx,sy,sz);
    function drawTruck(tx, p) {
      const tireRadius=.199;
      cube('frame',tx+.31,0,.296,3.33,.76,.16);
      cube('frame',tx+.37,0,.222,2.21,.58,.115);
      cube('deck',tx-.06,0,.45,2.68,1.15,.10);
      cube('trim',tx-.06,0,.505,2.62,1.10,.012);
      cube('frame',tx-1.37,0,.381,.095,1.18,.075);
      for (const x of [-.97,.93]) cube('crib',tx+x,0,.522,.155,.99,.028);
      if (p < .245) for (const x of [-.80,.81]) {
        cube('alert',tx+x,0,.611,.033,1.02,.007);
        for (const y of [-.513,.513]) cube('crib',tx+x,y,.555,.033,.008,.113);
      }
      for (const s of [-1,1]) {
        cube('deepBlue',tx-.07,s*.585,.443,2.62,.027,.083);
        for (const x of [-1.12,-.47,.24,.99]) cube('alert',tx+x,s*.602,.442,.08,.009,.022);
      }
      solid(cab,'blue',tx+1.62,0,.69,.78,1.03,.67,0,.55);
      solid(cab,'deepBlue',tx+1.62,0,.466,.82,1.07,.32);
      cube('frame',tx+1.97,0,.392,.22,1.12,.10);
      cube('deepBlue',tx+2.035,0,.53,.058,.72,.16);
      for (let j=0;j<3;j++) cube('trim',tx+2.067,0,.486+j*.034,.012,.66,.009);
      // A raked windshield with a highlight rather than flat painted graphics.
      solid(box,'glass',tx+1.923,0,.896,.31,.866,.026,1.08,.92);
      solid(box,'trim',tx+1.946,0,.902,.265,.018,.013,1.08,.78);
      for (const s of [-1,1]) {
        const y=s*.517;
        solid(cab,'glass',tx+1.62,y,.859,.61,.015,.249,0,.8);
        cube('deepBlue',tx+1.53,s*.527,.831,.033,.016,.19);
        cube('trim',tx+1.73,s*.528,.699,.081,.014,.019);
        cube('frame',tx+1.747,s*.588,.83,.032,.14,.029);
        cube('glass',tx+1.748,s*.659,.848,.065,.049,.137);
        cube('lamp',tx+2.08,s*.414,.455,.025,.21,.071);
        cube('alert',tx+2.083,s*.545,.452,.022,.042,.049);
        cube('alert',tx-1.426,s*.418,.374,.024,.138,.058);
        for (const x of [-1.015,-.55,1.64]) {
          const side=s*.503, twist=tx/tireRadius;
          solid(tire,'rubber',tx+x,side,.205,.40,.177,.40,twist,.13);
          solid(tire,'hub',tx+x,side+s*.089,.205,.212,.017,.212,twist,.9);
          solid(tire,'trim',tx+x,side+s*.101,.205,.084,.017,.084,twist,.6);
          for (let j=0;j<5;j++) {
            const a=twist+j*Math.PI*2/5;
            cube('frame',tx+x+Math.sin(a)*.063,side+s*.104,.205+Math.cos(a)*.063,.016,.01,.016);
          }
        }
      }
    }
    function drawSite(p) {
      const guide = p >= .82 && p < .973 ? 'guide' : 'lane';
      for (const x of [-.68, .94]) {
        cube('foundation',x,1.30,.12,.27,1.22,.24);
        cube('bearing',x,1.30,.286,.20,1.14,.092);
        for (const y of [.96,1.64]) cube('trim',x,y,.361,.213,.22,.058);
      }
      // A quiet, projected outline identifies the target bay without implying surveyed dimensions.
      for (const x of [-1.12,1.38]) for (const y of [.765,1.835]) {
        const sx=x<0?1:-1, sy=y<1?1:-1;
        cube(guide,x+sx*.10,y,.004,.20,.019,.009);
        cube(guide,x,y+sy*.10,.004,.019,.20,.009);
      }
      for (let i=-4;i<=5;i++) cube('lane',i*.59,-.905,.004,.31,.018,.008);
    }
    function drawRig(p, sample, offset, hover, cableShift) {
      const lo = Math.floor(sample), hi = Math.min(lo+1,data.frames.length-1), t = sample-lo;
      for (const part of parts) {
        const isRig = part.group === 'rig';
        if (isRig && p < .207) continue;
        const a = part.samples===1?0:lo*12, b=part.samples===1?0:hi*12;
        const r=part.rows, k=data.transformScale;
        for (let y=0;y<3;y++) for (let x=0;x<4;x++) model[x*4+y] = mix(r[a+y*4+x],r[b+y*4+x],t) / k;
        model[12]+=offset[0]; model[13]+=offset[1]; model[14]+=offset[2]+(isRig?hover:0);
        if (part.name === '钢丝绳') model[10]-=cableShift; // anchor stays high while the bundle descends.
        mesh(part.mesh,part.material,part.material==='concrete'?0:part.material==='steel'?.87:.50);
      }
    }
    return function draw(width,height,p) {
      const {camera, eye, tx, exit, loadX, loadY, loadZ, surface, hover, settle, sample} = scenePose(p,width/height,data);
      gl.viewport(0,0,width,height); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.useProgram(program);
      gl.uniformMatrix4fv(uniform.Camera,false,camera); gl.uniform3fv(uniform.Eye,eye);
      gl.uniform3f(uniform.Slab,loadX,loadY,loadZ); gl.uniform3f(uniform.Truck,tx,0,0);
      solid(floor,'lane',0,0,-.015,1,1,1,0,2);
      drawSite(p);
      if (exit < .92) drawTruck(tx,p);
      drawRig(p,sample,[loadX,loadY,surface],hover,(hover-settle)/1.30);
    };
  }

  // Static-per-stage fallback. Project the same source slab/hook triangles in Canvas 2D;
  // reduce the four chains to polylines sampled from the original link transforms.
  function setup2D(ctx, data) {
    const meshes = data.meshes.map(mesh => ({v:binary(mesh.v,Int16Array), i:binary(mesh.i,Uint16Array)}));
    const parts = data.parts.map(part => ({...part,rows:binary(part.rows,Int16Array)}));
    const wheels = tireMeshes();
    const light=normal([.52,-.66,1]);
    let prevStep=-1, prevW=0, prevH=0;
    return (w,h,p,step) => {
      if (prevStep===step&&prevW===w&&prevH===h) return;
      prevStep=step; prevW=w; prevH=h;
      p=stageViews[step];
      const {camera:m,eye,tx,exit,loadX,loadY,surface,hover,settle,sample}=scenePose(p,w/h,data);
      const project=([x,y,z]) => {
        const d=m[3]*x+m[7]*y+m[11]*z+m[15];
        return [(1+(m[0]*x+m[4]*y+m[8]*z+m[12])/d)*w*.5,(1-(m[1]*x+m[5]*y+m[9]*z+m[13])/d)*h*.5,d];
      };
      const floor=ctx.createLinearGradient(0,0,0,h);
      floor.addColorStop(0,'#101a2a'); floor.addColorStop(1,'#33475d');
      ctx.fillStyle=floor; ctx.fillRect(0,0,w,h);
      function line(a,b,color,width) {
        const aa=project(a),bb=project(b);
        if (aa[2]<.1||bb[2]<.1) return;
        ctx.beginPath(); ctx.moveTo(aa[0],aa[1]);ctx.lineTo(bb[0],bb[1]);ctx.strokeStyle=color; ctx.lineWidth=width; ctx.stroke();
      }
      for (let i=-12;i<=12;i++) {
        line([i*.5,-1.92,0],[i*.5,6,0],'#607d9933',.65);
        line([-6,i*.5,0],[6,i*.5,0],'#607d9933',.65);
      }
      const haze=ctx.createLinearGradient(0,0,0,h*.77);
      haze.addColorStop(0,'#101a2a');haze.addColorStop(.46,'#152032f0');haze.addColorStop(1,'#24344800');
      ctx.fillStyle=haze;ctx.fillRect(0,0,w,h*.77);
      for (const x of [-1.12,1.38]) for (const y of [.765,1.835]) {
        const sx=x<0?1:-1, sy=y<1?1:-1, c=step===3?'#87cfff90':'#819cb980';
        line([x,y,.005],[x+sx*.20,y,.005],c,1.3);
        line([x,y,.005],[x,y+sy*.20,.005],c,1.3);
      }
      for (let i=-4;i<=5;i++) line([i*.59-.155,-.90,.005],[i*.59+.155,-.90,.005],'#9aafbc70',1.2);
      function shadow(x,y,wide,high) {
        const pt=project([x,y,0]), r=w*wide;
        ctx.save(); ctx.translate(pt[0],pt[1]); ctx.scale(1,high);
        const g=ctx.createRadialGradient(0,0,0,0,0,r);
        g.addColorStop(0,'#030c19c0');g.addColorStop(1,'#030c1900');
        ctx.fillStyle=g;ctx.fillRect(-r,-r,2*r,2*r);ctx.restore();
      }
      shadow(loadX,loadY,.33,.44);
      if (exit<.92) shadow(tx+.27,0,.46,.34);
      const shapes=[];
      let layer=0;
      function face(poly,color) {
        const a=poly.map(project), n=normal(cross(sub(poly[1],poly[0]),sub(poly[2],poly[0])));
        if (dot(n,sub(eye,poly[0]))<=0 || a.some(v=>v[2]<.1)) return;
        const shade=.58+.47*Math.max(0,dot(n,light)), c=palette[color].map(v=>Math.min(255,Math.round(v*255*shade)));
        shapes.push({a,color:`rgb(${c.join(',')})`,layer,d:a.reduce((sum,v)=>sum+v[2],0)/a.length});
      }
      function solid(faces,c,x,y,z,sx,sy,sz) {
        for (const f of faces) face(f.map(v=>[x+v[0]*sx,y+v[1]*sy,z+v[2]*sz]),c);
      }
      const box=(c,x,y,z,sx,sy,sz)=>solid(boxFaces,c,x,y,z,sx,sy,sz);
      for (const x of [-.68,.94]) {
        box('foundation',x,1.30,.12,.27,1.22,.24);
        box('bearing',x,1.30,.286,.20,1.14,.092);
        for (const y of [.96,1.64]) box('trim',x,y,.361,.213,.22,.058);
      }
      if (exit<.92) {
        layer=1;
        for (const s of [-1,1]) for (const x of [-1.015,-.55,1.64]) {
          solid(wheels,'rubber',tx+x,s*.51,.204,.4,.175,.4);
          solid(wheels,'hub',tx+x,s*.603,.204,.21,.018,.21);
        }
        layer=2;
        box('frame',tx+.31,0,.293,3.36,.78,.16);
        box('deck',tx-.06,0,.45,2.68,1.15,.11);
        layer=3;
        for (const x of [-.97,.93]) box('crib',tx+x,0,.522,.155,.99,.028);
        layer=7;
        if (p<.245) for (const x of [-.80,.81]) box('alert',tx+x,0,.611,.033,1.02,.007);
        solid(cabFaces,'blue',tx+1.62,0,.69,.78,1.03,.67);
        box('frame',tx+2.04,0,.419,.091,1.12,.10);
        layer=8;
        for (const s of [-1,1]) {
          if (s<0) solid(cabFaces,'glass',tx+1.62,s*.52,.86,.61,.02,.25);
          box('lamp',tx+2.085,s*.408,.45,.045,.17,.06);
        }
      }
      const links=[[],[],[],[]], lo=Math.floor(sample), hi=Math.min(lo+1,data.frames.length-1);
      for (const part of parts) {
        const rig=part.group==='rig'; if (rig&&p<.207) continue;
        layer=rig?9:part.material==='concrete'?5:part.material==='steel'?4:6;
        const a=part.samples===1?0:lo*12,b=part.samples===1?0:hi*12;
        const r=Array.from({length:12},(_,i)=>mix(part.rows[a+i],part.rows[b+i],sample-lo)/data.transformScale);
        r[3]+=loadX;r[7]+=loadY;r[11]+=surface+(rig?hover:0);
        if (part.name==='钢丝绳') r[10]-=(hover-settle)/1.30;
        if (part.name.startsWith('链环_')) {
          const chain=Number(part.name[4])-1, index=Number(part.name.slice(-2));
          if (index%3===1||index===30) links[chain].push([r[3],r[7],r[11]]);
          continue;
        }
        const {v,i}=meshes[part.mesh], scale=data.positionScale;
        const points=[];
        for (let j=0;j<v.length;j+=6) {
          const x=v[j]/scale,y=v[j+1]/scale,z=v[j+2]/scale;
          points.push([r[0]*x+r[1]*y+r[2]*z+r[3],r[4]*x+r[5]*y+r[6]*z+r[7],r[8]*x+r[9]*y+r[10]*z+r[11]]);
        }
        for (let j=0;j<i.length;j+=3) face([points[i[j]],points[i[j+1]],points[i[j+2]]],part.material);
      }
      // Depth-sort the reduced chain segments with opaque triangles, so they do not draw through the load.
      for (const chain of links) for (let i=1;i<chain.length;i++) {
        const a=[project(chain[i-1]),project(chain[i])];
        shapes.push({a,color:'#abbed0',layer:9,d:(a[0][2]+a[1][2])*.5});
      }
      shapes.sort((a,b)=>a.layer-b.layer||b.d-a.d);
      for (const {a,color} of shapes) {
        ctx.beginPath();ctx.moveTo(a[0][0],a[0][1]);for (let j=1;j<a.length;j++)ctx.lineTo(a[j][0],a[j][1]);
        if (a.length===2) { ctx.lineWidth=Math.max(1,w/380);ctx.strokeStyle=color;ctx.stroke(); }
        else { ctx.closePath();ctx.fillStyle=color;ctx.fill(); }
      }
    };
  }

  window.createErectionScene = (root) => {
    const data = window.ERECTION_MODEL;
    if (!root || !data) return null;
    const makeCanvas = () => {
      const c=document.createElement('canvas');
      c.className='erection-scene-canvas'; c.setAttribute('role','img'); return c;
    };
    const gpu=makeCanvas(), still=makeCanvas();
    let canvas, draw, fallback, mode='', progress=0, last=-1, stage=-1;
    function acquire() {
      try {
        const gl=gpu.getContext('webgl',{alpha:true,antialias:true,powerPreference:'low-power'});
        return gl ? setupGL(gl,data) : null;
      } catch (error) { console.warn('Unable to start erection WebGL:', error); return null; }
    }
    function activate(nextGPU) {
      if (nextGPU) { canvas=gpu; draw=nextGPU; mode='webgl'; }
      else {
        const ctx=still.getContext('2d');
        if (!ctx) {
          gpu.hidden=true; still.hidden=true; draw=null;
          delete root.dataset.erectionRenderer; root.classList.remove('erection-scene-live');
          return;
        }
        if (!fallback) fallback=setup2D(ctx,data);
        canvas=still; draw=fallback; mode='canvas2d';
      }
      if (!canvas.parentNode) root.appendChild(canvas);
      gpu.hidden=canvas!==gpu; still.hidden=canvas!==still;
      last=-1; stage=-1; root.dataset.erectionRenderer=mode;
    }
    activate(acquire());
    if (!draw) return null;
    function render(p) {
      if (Number.isFinite(p)) progress=clamp(p);
      if (!draw) return;
      const scale=Math.min(window.devicePixelRatio||1,1.75);
      const w=Math.round(root.clientWidth*scale), h=Math.round(root.clientHeight*scale);
      if (!w||!h) return;
      let changed=false;
      if (canvas.width!==w||canvas.height!==h) { canvas.width=w; canvas.height=h; changed=true; }
      if (!changed && progress===last) return;
      const step=progress>=keyframes[3]?3:progress>=keyframes[2]?2:progress>=keyframes[1]?1:0;
      draw(w,h,progress,step);
      last=progress;
      if (step!==stage) {
        canvas.setAttribute('aria-label',labels[step]); root.dataset.erectionStage=String(step); stage=step;
      }
      root.classList.add('erection-scene-live');
    }
    gpu.addEventListener('webglcontextlost', (event) => { event.preventDefault(); activate(null); render(progress); });
    gpu.addEventListener('webglcontextrestored', () => { activate(acquire()); render(progress); });
    if ('ResizeObserver' in window) new ResizeObserver(() => render(progress)).observe(root);
    else window.addEventListener('resize', () => render(progress));
    render(0);
    return Object.freeze({render, duration, keyframes, stageViews});
  };
})();
