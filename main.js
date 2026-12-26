import * as THREE from 'three';
import { Smoke, Pass, rt, NOISE } from './smoke.js';
import { buildBurner, buildBottle, fire } from './objects.js';

const $ = s => document.querySelector(s), root = document.documentElement;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ramp = (x, a, b) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const capture = new URLSearchParams(location.search).has('capture');
const small = !capture && Math.min(innerWidth, innerHeight) < 700;

// ---------- shop ----------
const NOTES = {
  oud: { tint: '#c4742c', ink: '#7a4a2a', ar: ['طيف العود', 'دخان العود أولًا، ثم خشبٌ دافئ يبقى على الثوب.'], en: ['Tayf Oud', 'Oud smoke first, then warm wood that stays on the cloth.'] },
  saffron: { tint: '#ee5a12', ink: '#b2471a', ar: ['طيف الزعفران', 'زعفرانٌ جافّ فوق جلدٍ ناعم، وفي آخره أثر عود.'], en: ['Tayf Saffron', 'Dry saffron over soft leather, with oud at the very end.'] },
  rose: { tint: '#d8466f', ink: '#a03a5a', ar: ['طيف الورد', 'وردٌ طائفي كأنه قُطف قبل الشمس، ودخانٌ خفيف تحته.'], en: ['Tayf Rose', 'Taif rose as if picked before sunrise, a little smoke beneath.'] },
};
const PRICE = { 50: 420, 100: 690 };
let note = 'oud', size = 50, bag = 0, lang = 'ar', addedAt = 0;
const num = n => n.toLocaleString(lang === 'ar' ? 'ar-SA-u-nu-arab' : 'en');
function text() {
  root.lang = lang; root.dir = lang === 'ar' ? 'rtl' : 'ltr';
  document.querySelectorAll('[data-ar]').forEach(e => { e.textContent = e.dataset[lang]; });
  $('#lang').textContent = lang === 'ar' ? 'English' : 'العربية'; $('#lang').lang = lang === 'ar' ? 'en' : 'ar';
  [$('#pname').textContent, $('#pdesc').textContent] = NOTES[note][lang];
  $('#count').textContent = bag ? num(bag) : '';
  $('#add').textContent = addedAt ? (lang === 'ar' ? 'أُضيف إلى الحقيبة' : 'Added to bag')
    : lang === 'ar' ? `أضف إلى الحقيبة، ${num(PRICE[size])} ر.س` : `Add to bag, SAR ${PRICE[size]}`;
}
$('#lang').onclick = () => { lang = lang === 'ar' ? 'en' : 'ar'; text(); };
$('#notes').onchange = e => { note = e.target.value; addedAt = 0; text(); };
$('#sizes').onchange = e => { size = +e.target.value; addedAt = 0; text(); };
$('#add').onclick = () => { bag++; clearTimeout(addedAt); addedAt = setTimeout(() => { addedAt = 0; text(); }, 1800); text(); };
$('.skip').onclick = e => { e.preventDefault(); scrollTo(0, document.body.scrollHeight); setTimeout(() => $('#notes input').focus({ preventScroll: true }), 900); };
if (new URLSearchParams(location.search).get('lang') === 'en') lang = 'en';
text();

// ---------- scroll text ----------
const beats = [...document.querySelectorAll('.beat')].map(el => ({ el, a: +el.dataset.from, b: +el.dataset.to }));
const show = (el, o) => { el.style.opacity = o; el.style.visibility = o > .01 ? 'visible' : 'hidden'; };
function overlay(p) {
  for (const { el, a, b } of beats) show(el, ramp(p, a, a + .035) * (1 - ramp(p, b - .035, b)));
  const o = ramp(p, .88, .95), pr = $('#product');
  show(pr, o); pr.classList.toggle('on', o > .6);
  document.body.classList.toggle('light', p > .83);
}

// ---------- scene ----------
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas: $('#gl'), antialias: false, powerPreference: 'high-performance' }); }
catch { document.body.classList.add('nogl'); }
const scrollP = () => clamp(scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight));
if (!renderer) { addEventListener('scroll', () => overlay(scrollP()), { passive: true }); overlay(scrollP()); }
else start();

async function start() {
  await document.fonts.load('200px Qahiri', 'طيف').catch(() => {});
  renderer.autoClear = false;
  const canvas = $('#gl'), U = v => ({ value: v }), lin = h => new THREE.Color(h);
  const cam = new THREE.PerspectiveCamera(34, 1, .1, 40), scene = new THREE.Scene();

  // reflections for wood and brass: a dark room with a few lit cards
  const room = new THREE.Scene(); room.background = lin('#06161a');
  const card = (c, k, w, h, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: lin(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m); };
  card('#cfe6e6', 7, 2, 6, -5, 2, 2.5); card('#ffd9b0', 4, 1.2, 6, 5.5, 1, 1); card('#ff7a30', 5, 6, 1, 0, 5, -1); card('#a08a78', 1.2, 8, 4, 0, 1, 7);
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(room, .03).texture;

  const burner = buildBurner(); burner.rotation.y = Math.PI / 4 * .62; scene.add(burner);
  const key = new THREE.DirectionalLight('#ffe0bd', 2.2); key.position.set(-3, 4, 6); scene.add(key);
  const shared = { bg: U(null), res: U(new THREE.Vector2()), light: U(0), tint: U(lin(NOTES.oud.tint)), show: U(0), fill: U(0) };
  const bottle = buildBottle(shared); bottle.position.y = 3.75; scene.add(bottle);
  scene.traverse(o => { if (o.isLight) o.layers.enableAll(); });

  const smoke = new Smoke(renderer, small);
  const word = document.createElement('canvas'), wordTex = new THREE.CanvasTexture(word);

  // background: night, word, light room, floor shadow, smoke
  const bgPass = new Pass(renderer, `varying vec2 vUv;uniform sampler2D word,d,v;uniform float asp,t,light,wordA,glow,shadowA;uniform vec2 px,src,foot;uniform vec3 ink;${NOISE}
    vec3 room(vec2 uv){
      float r=length((uv-vec2(.5,.62))*vec2(asp*.62,1.));
      vec3 n=mix(vec3(.0065,.031,.037),vec3(.0012,.0055,.007),smoothstep(.0,.85,r));
      n+=vec3(.34,.075,.012)*glow*exp(-length((uv-src)*vec2(asp,1.2))*5.5);
      vec3 l=mix(vec3(.80,.85,.815),vec3(.55,.625,.60),smoothstep(.1,1.1,r));
      vec2 f=(uv-foot)*vec2(asp,1.);
      l*=1.-shadowA*(.5*exp(-dot(f*vec2(4.6,24.),f*vec2(4.6,24.)))+.22*exp(-dot(f*vec2(2.4,8.),f*vec2(2.4,8.))));
      return mix(n,l,light);}
    void main(){
      vec3 c=room(vUv);
      vec2 e=vec2(.02/asp,.02);vec2 vel=(texture2D(v,vUv).xy*2.+texture2D(v,vUv+e).xy+texture2D(v,vUv-e).xy+texture2D(v,vUv+e*vec2(1,-1)).xy+texture2D(v,vUv-e*vec2(1,-1)).xy)/6.;float x=texture2D(d,vUv).x;
      float w=texture2D(word,vUv+vel*vec2(1./asp,1.)*.016).a;                      // heat bends the word
      vec3 wc=mix(vec3(.60,.68,.64),vec3(1.,.34,.09),.75*exp(-length((vUv-src)*vec2(asp,1.))*4.));
      c=mix(c,wc,w*wordA*(1.-.35*smoothstep(0.,1.,x)));
      gl_FragColor=vec4(c,1);}`,
    { word: U(wordTex), d: U(null), v: U(null), asp: U(1), t: U(0), light: U(0), wordA: U(1), glow: U(0), shadowA: U(0), px: U(new THREE.Vector2()), src: smoke.force.u.src, foot: U(new THREE.Vector2(.5, .2)), ink: U(lin('#7a4a2a')) });

  const smokeGLSL = `
    vec4 smokeAt(vec2 uv){
      float x=texture2D(d,uv).x;
      vec2 g=vec2(texture2D(d,uv+vec2(px.x,0)).x-texture2D(d,uv-vec2(px.x,0)).x,texture2D(d,uv+vec2(0,px.y)).x-texture2D(d,uv-vec2(0,px.y)).x);
      float sh=clamp(.55+dot(g,vec2(-.75,.95)),.2,1.3);
      vec3 c=mix(vec3(.07,.125,.138),vec3(.86,.92,.88),sh*.8);
      float near=exp(-length((uv-src)*vec2(asp,.8))*4.2);
      c+=vec3(1.5,.36,.05)*near*glow;
      c=mix(c,ink*(.5+.8*sh),light);
      float a=1.-exp(-x*mix(1.15,.8,light));
      return vec4(c,a*amt);}`;
  const smokeU = { d: U(null), px: bgPass.u.px, src: bgPass.u.src, asp: bgPass.u.asp, glow: bgPass.u.glow, light: bgPass.u.light, ink: bgPass.u.ink, amt: U(1) };
  const mixPass = new Pass(renderer, `varying vec2 vUv;uniform sampler2D a,d;uniform vec2 px,src;uniform float asp,glow,light,amt;uniform vec3 ink;${smokeGLSL}
    void main(){vec4 s=smokeAt(vUv);gl_FragColor=vec4(mix(texture2D(a,vUv).rgb,s.rgb,s.a),1);}`, { a: U(null), ...smokeU });
  const copy = new Pass(renderer, `varying vec2 vUv;uniform sampler2D a;void main(){gl_FragColor=texture2D(a,vUv);}`, { a: U(null) });
  // smoke in front of the burner, inside the 3D pass
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: smokeU,
    vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0,1);}`,
    fragmentShader: `varying vec2 vUv;uniform sampler2D d;uniform vec2 px,src;uniform float asp,glow,light,amt;uniform vec3 ink;${smokeGLSL} void main(){gl_FragColor=smokeAt(vUv);}` }));
  veil.frustumCulled = false; veil.renderOrder = 3; veil.layers.set(1); scene.add(veil);

  // sparks
  const SN = small ? 40 : 80, sp = new Float32Array(SN * 4).map(() => Math.random());
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(SN * 3), 3)); sg.setAttribute('s', new THREE.BufferAttribute(sp, 4));
  const sparks = new THREE.Points(sg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: fire.t, k: U(0), dpr: U(1) },
    vertexShader: `attribute vec4 s;uniform float t,k,dpr;varying float a;void main(){float l=fract(t*(.12+.2*s.x)+s.y);
      vec3 p=vec3((s.z-.5)*.8,1.8+l*(1.+1.6*s.x),(s.w-.5)*.8);p.xz+=.16*l*vec2(sin(t*1.9+s.x*40.),cos(t*1.4+s.y*40.));
      a=k*step(s.w,k)*smoothstep(0.,.08,l)*pow(1.-l,1.5);vec4 m=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;gl_PointSize=dpr*(5.+9.*s.z)/-m.z;}`,
    fragmentShader: `varying float a;void main(){float r=length(gl_PointCoord-.5);gl_FragColor=vec4(vec3(5.,1.5,.25)*smoothstep(.5,.1,r)*a,1);}` }));
  sparks.frustumCulled = false; sparks.renderOrder = 4; scene.add(sparks);

  // bloom and finish
  const down = new Pass(renderer, `varying vec2 vUv;uniform sampler2D a;uniform vec2 px;uniform float th;
    vec3 s(vec2 o){vec3 c=min(texture2D(a,vUv+o*px).rgb,vec3(9.));float l=max(c.r,max(c.g,c.b));return c*mix(1.,smoothstep(1.,1.9,l),th);}
    void main(){gl_FragColor=vec4((s(vec2(-1))+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1))+s(vec2(0))*2.)/6.,1);}`, { a: U(null), px: U(new THREE.Vector2()), th: U(0) });
  const up = new Pass(renderer, `varying vec2 vUv;uniform sampler2D a,b;uniform vec2 px;
    void main(){vec3 c=vec3(0);for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)c+=texture2D(a,vUv+vec2(i,j)*px).rgb*(i==0?2.:1.)*(j==0?2.:1.);gl_FragColor=vec4(c/16.*.85+texture2D(b,vUv).rgb,1);}`, { a: U(null), b: U(null), px: U(new THREE.Vector2()) });
  const fin = new Pass(renderer, `varying vec2 vUv;uniform sampler2D a,b;uniform float t,asp;${NOISE}
    void main(){vec3 c=texture2D(a,vUv).rgb+texture2D(b,vUv).rgb*.3;
      vec3 k=max(c-.7,0.);c=min(c,.7)+.3*(1.-exp(-k/.3));                          // soft shoulder, colours below it stay exact
      c=mix(c*12.92,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c));
      c+=(h21(vUv*vec2(1931.,1277.)+fract(t))-.5)*.022;
      gl_FragColor=vec4(c,1);}`, { a: U(null), b: U(null), t: U(0), asp: U(1) });

  let W, H, dpr, scale = 1, simAsp = 0, bgRT, behind, main, chain;
  function resize() {
    W = canvas.clientWidth; H = canvas.clientHeight; dpr = (capture ? devicePixelRatio : Math.min(devicePixelRatio, small ? 1.75 : 1.6)) * scale;
    renderer.setPixelRatio(dpr); renderer.setSize(W, H, false);
    const w = Math.round(W * dpr), h = Math.round(H * dpr), asp = W / H;
    [bgRT, behind, main, ...(chain || [])].forEach(x => x && x.dispose());
    bgRT = rt(w, h); behind = rt(w, h, { depthBuffer: true }); main = rt(w, h, { depthBuffer: true, samples: 4 });
    chain = [1, 2, 3, 4, 5, 6].map(i => rt(Math.max(2, w >> i), Math.max(2, h >> i)));
    chain.push(...chain.slice(0, 5).map(c => rt(c.width, c.height)));
    shared.res.value.set(w, h); sparks.material.uniforms.dpr.value = dpr * H / 480;
    cam.aspect = asp;
    if (Math.abs(asp - simAsp) > .001) { smoke.resize(asp); simAsp = asp; } bgPass.u.asp.value = asp;
    bgPass.u.px.value.set(1.5 / (smoke.dh * asp), 1.5 / smoke.dh);
    word.width = Math.min(2048, w); word.height = Math.round(word.width / asp);
    const x = word.getContext('2d'); let fs = 1000;
    x.font = `${fs}px Qahiri`; x.direction = 'rtl';
    let m = x.measureText('طيف'); const bw = m.actualBoundingBoxLeft + m.actualBoundingBoxRight, bh = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
    fs *= Math.min(word.width * (asp < 1 ? .86 : .66) / bw, word.height * .47 / bh);
    x.font = `${fs}px Qahiri`; x.textAlign = 'left'; x.fillStyle = '#fff'; m = x.measureText('طيف');
    const cy = word.height * (asp < 1 ? .3 : .285);
    x.fillText('طيف', word.width / 2 - (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2, cy + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
    wordTex.dispose(); wordTex.needsUpdate = true;
    fit();
  }
  // on upright screens the bottle takes whatever is left between the header and the panel
  let far = 7.3, lift = 0;
  function fit() {
    const top = $('header').getBoundingClientRect().bottom + 10, free = Math.max(120, $('#product').getBoundingClientRect().top - top - 22);
    far = Math.max(2.32 * H / (.611 * free), 1.6 * H / (.611 * W)); lift = H / 2 - (top + free / 2);
  }
  $('#lang').addEventListener('click', fit); document.fonts.ready.then(fit);
  let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (canvas.clientWidth !== W || canvas.clientHeight !== H) resize(); }, 120); });
  resize();

  // camera path: [p, eye, look]
  const K = [[0, [0, 2.95, 7], [0, 2.12, 0]], [.1, [0, 2.95, 6.7], [0, 2.08, 0]], [.24, [.5, 3.35, 2.75], [0, 1.88, 0]], [.32, [.25, 3.3, 2.7], [0, 1.95, 0]], [.46, [0, 4.9, 6.6], [0, 4.72, 0]], [1, [0, 4.95, 6.6], [0, 4.72, 0]]]
    .map(([p, a, b]) => [p, new THREE.Vector3(...a), new THREE.Vector3(...b)]);
  const eye = new THREE.Vector3(), look = new THREE.Vector3(), q = new THREE.Vector3();

  // pointer
  const mouse = new THREE.Vector2(-1, -1), mv = new THREE.Vector2(); let turn = 0, spin = 0, drag = null, par = 0;
  addEventListener('pointermove', e => {
    const x = e.clientX / W, y = 1 - e.clientY / H;
    if (mouse.x >= 0) mv.add(new THREE.Vector2((x - mouse.x) * W / H, y - mouse.y).multiplyScalar(5));
    mv.clampLength(0, .9); mouse.set(x, y); par = x - .5;
    if (drag !== null) { spin = (e.clientX - drag) * .009; turn += spin; drag = e.clientX; }
  }, { passive: true });
  addEventListener('pointerdown', e => { if (p > .8 && !e.target.closest('.product,header')) drag = e.clientX; mouse.set(-1, -1); });
  addEventListener('pointerup', () => { drag = null; }); addEventListener('pointercancel', () => { drag = null; });

  let p = scrollP(), last = 0, T = 0, slow = 0, frames = 0;
  const tint = shared.tint.value.clone(), ink = bgPass.u.ink.value;

  function frame(now) {
    requestAnimationFrame(frame);
    const raw = (now - last) / 1000; last = now;
    if (raw > 1) return;
    const dt = Math.min(raw, 1 / 30);
    // drop resolution once or twice if the machine cannot keep up
    if (raw < .1 && ++frames > 40 && scale > .55) { slow = slow * .95 + raw * .05; if (slow > 1 / 38) { scale *= .8; slow = 0; frames = 0; resize(); } }
    T += dt; p += (scrollP() - p) * (calm ? 1 : 1 - Math.exp(-dt * 5.5));
    draw(dt);
  }

  function draw(dt) {
    overlay(p);
    const tall = W / H < 1, product = ramp(p, .8, .93);
    let i = 0; while (i < K.length - 2 && p > K[i + 1][0]) i++;
    const k = ramp(p, K[i][0], K[i + 1][0]);
    eye.lerpVectors(K[i][1], K[i + 1][1], k); look.lerpVectors(K[i][2], K[i + 1][2], k);
    if (tall) { const v = eye.sub(look), l = v.length(); v.multiplyScalar(1.1 + (far / l - 1.1) * product).add(look); }
    eye.x += par * .25 * (1 - product);
    cam.position.copy(eye); cam.lookAt(look);
    const dir = root.dir === 'rtl' ? 1 : -1;
    cam.setViewOffset(W, H, tall ? 0 : dir * product * Math.min(W * .2, 400), tall ? product * lift : 0, W, H);
    cam.updateProjectionMatrix(); cam.updateMatrixWorld();

    const heat = ramp(p, .06, .24);
    fire.t.value = T; fire.heat.value = .4 + heat * .75; fire.burn.value = ramp(p, .13, .36);
    const flick = .85 + .1 * Math.sin(T * 7.1) + .08 * Math.sin(T * 12.7);
    burner.userData.light.intensity = (3.2 + heat * 5) * flick;
    burner.visible = p < .47;
    sparks.material.uniforms.k.value = calm ? 0 : (.25 + .75 * heat) * (1 - ramp(p, .36, .46));

    if (drag === null) { spin *= Math.exp(-dt * 2.5); turn += spin + dt * .12 * (calm ? 0 : 1) * ramp(p, .6, .8); }
    bottle.rotation.y = .5 + turn;

    const bs = size === 100 ? 1.1 : 1; bottle.scale.setScalar(bottle.scale.x + (bs - bottle.scale.x) * (1 - Math.exp(-dt * 6)));
    const gather = ramp(p, .4, .52) * (1 - ramp(p, .7, .84));
    const solid = ramp(p, .62, .74), light = ramp(p, .76, .88);
    shared.show.value = solid; shared.fill.value = ramp(p, .66, .84); shared.light.value = light;
    bottle.userData.collar.material.opacity = solid; bottle.userData.burn.value = .55 * (1 - ramp(p, .7, .86));
    bottle.visible = p > .36;
    const ez = 1 - Math.exp(-dt * 3.5);
    shared.tint.value.lerp(tint.set(NOTES[note].tint), ez); ink.lerp(tint.set(NOTES[note].ink), ez);

    // smoke source follows the ember on screen
    q.set(.02, 2.02, .08).project(cam);
    const f = smoke.force.u; f.src.value.set(q.x * .5 + .5, Math.max(q.y * .5 + .5, -.015));
    if (p > .44) f.src.value.x = .5;
    f.emit.value = (.55 + .9 * heat) * (1 - ramp(p, .56, .7));
    f.gather.value = gather; f.mouse.value.copy(mouse); f.mv.value.copy(mv).multiplyScalar(.35); mv.multiplyScalar(.6);
    smoke.advD.u.fade.value = ramp(p, .68, .8) * 1.6;
    const b = bgPass.u;
    b.glow.value = (.35 + .75 * heat) * flick * (1 - ramp(p, .4, .56)); b.wordA.value = 1 - ramp(p, .1, .2); b.light.value = light; b.t.value = T;
    q.set(0, 3.76, 0).project(cam); b.foot.value.set(q.x * .5 + .5, q.y * .5 + .5); b.shadowA.value = solid;

    // silhouette → smoke
    renderer.setClearColor(0, 1);
    renderer.setRenderTarget(smoke.mask); renderer.clear();
    if (bottle.visible) { cam.layers.set(3); renderer.render(scene, cam); }
    smoke.shape(); smoke.step(dt);

    b.d.value = smokeU.d.value = smoke.d.a.texture; b.v.value = smoke.v.a.texture;
    bgPass.to(bgRT);
    if (solid > 0) {
      mixPass.u.a.value = bgRT.texture; mixPass.to(behind);
      const tmp = main; // liquid and back wall go behind the front glass
      mixPass.to(tmp); shared.bg.value = behind.texture;
      renderer.setRenderTarget(tmp); renderer.clearDepth(); cam.layers.set(2); renderer.render(scene, cam);
      copy.u.a.value = tmp.texture; copy.to(behind);
    }
    copy.u.a.value = bgRT.texture; copy.to(main);
    renderer.setRenderTarget(main); renderer.clearDepth();
    cam.layers.set(0); cam.layers.enable(1); front(solid > 0); renderer.render(scene, cam);

    // bloom
    let src = main;
    for (let n = 0; n < 6; n++) { down.u.a.value = src.texture; down.u.th.value = n ? 0 : 1; down.u.px.value.set(1 / src.width, 1 / src.height); down.to(chain[n]); src = chain[n]; }
    for (let n = 4; n >= 0; n--) { up.u.a.value = src.texture; up.u.b.value = chain[n].texture; up.u.px.value.set(1 / src.width, 1 / src.height); up.to(chain[6 + n]); src = chain[6 + n]; }
    fin.u.a.value = main.texture; fin.u.b.value = src.texture; fin.u.t.value = calm ? 0 : T; fin.to(null);
  }
  const front = v => bottle.traverse(o => { if (o.isMesh && o.layers.isEnabled(1)) o.visible = v; });

  // ?capture: no clock of its own; tools step it frame by frame
  if (capture) {
    window.__step = (to, dt = 1 / 60) => { p = to; T += dt; draw(dt); };
    window.__at = (to, secs = 4) => { p = Math.max(0, to - .12); for (let i = 0; i < secs * 60; i++) window.__step(p + (to - p) * .03); window.__step(to); };
    window.__turn = a => { turn = a; };
    window.__box = () => { const v = new THREE.Vector3(), b = [1e9, 1e9, -1e9, -1e9]; for (const [r, y] of [[.44, 0], [.62, 1.41], [.375, 2.03]]) for (const sx of [-1, 1]) for (const sz of [-1, 1]) { v.set(sx * r, y, sz * r); bottle.localToWorld(v).project(cam); const X = (v.x + 1) / 2 * W, Y = (1 - v.y) / 2 * H; b[0] = Math.min(b[0], X); b[1] = Math.min(b[1], Y); b[2] = Math.max(b[2], X); b[3] = Math.max(b[3], Y); } return b.map(Math.round); };
    draw(1 / 60); window.__ready = true; return;
  }
  requestAnimationFrame(t => { last = t; frame(t); });
}
