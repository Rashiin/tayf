// Burner (mabkhara), embers, oud chip and bottle. The bottle borrows the burner's outline.
import * as THREE from 'three';

// ---- helpers ----
const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
function noise(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = t => t * t * (3 - 2 * t), l = (a, b, t) => a + (b - a) * t;
  const u = f(x - i), v = f(y - j), w = f(z - k), h = (a, b, c) => hash(i + a, j + b, k + c);
  return l(l(l(h(0,0,0), h(1,0,0), u), l(h(0,1,0), h(1,1,0), u), v), l(l(h(0,0,1), h(1,0,1), u), l(h(0,1,1), h(1,1,1), u), v), w);
}

// Square cross-section lofted along a [halfWidth, y] profile. e = how square the corners are.
function loft(profile, e, { side = 28, peak = 0, vScale = 1 } = {}) {
  const n = side * 4, pos = [], uv = [], idx = [];
  for (const [r, y] of profile) for (let i = 0; i <= n; i++) {
    const s = Math.floor(i / side) % 4, t = (i % side) / side * 2 - 1;
    const [x, z] = [[t, 1], [1, -t], [-t, -1], [-1, t]][s];
    const k = Math.pow(Math.abs(x) ** e + Math.abs(z) ** e, 1 / e);
    const corner = Math.min(Math.abs(x), Math.abs(z));
    pos.push(x / k * r, y + peak * corner ** 3 * THREE.MathUtils.smoothstep(y, 1.35, 1.9), z / k * r);
    uv.push(i / side, y * vScale);
  }
  const w = n + 1;
  for (let j = 0; j < profile.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * w + i; idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  const N = g.attributes.normal, v = new THREE.Vector3(), q = new THREE.Vector3();
  for (let j = 0; j < profile.length; j++) { // close the seam
    v.fromBufferAttribute(N, j * w).add(q.fromBufferAttribute(N, j * w + n)).normalize();
    N.setXYZ(j * w, v.x, v.y, v.z); N.setXYZ(j * w + n, v.x, v.y, v.z);
  }
  return g;
}
const smooth = (pts, n) => new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], 0)), false, 'centripetal').getPoints(n).map(p => [p.x, p.y]);

// ---- carved side of the burner, drawn once ----
function carving() {
  const W = 512, H = 1024, mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const col = mk(), met = mk(), alp = mk();
  const c = col.getContext('2d'), m = met.getContext('2d'), a = alp.getContext('2d');
  c.fillStyle = '#24130c'; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(${Math.random() < .5 ? '90,48,24' : '8,4,2'},${Math.random() * .22})`; c.fillRect(Math.random() * W, Math.random() * H, 1 + Math.random() * 2, 40 + Math.random() * 220); }
  m.fillStyle = 'rgb(0,150,0)'; m.fillRect(0, 0, W, H); // g = roughness, b = metalness
  a.fillStyle = '#fff'; a.fillRect(0, 0, W, H);
  const both = f => { c.strokeStyle = c.fillStyle = '#eaa860'; m.strokeStyle = m.fillStyle = 'rgb(0,70,255)'; f(c); f(m); };
  const Y = y => H - y / 2 * H; // y in burner units
  const star = (g, x, y, r) => { for (let k = 0; k < 2; k++) { g.save(); g.translate(x, y); g.rotate(k * Math.PI / 4); g.strokeRect(-r, -r, 2 * r, 2 * r); g.restore(); } };
  const field = (y0, y1, n) => both(g => {
    g.save(); g.beginPath(); g.rect(30, Y(y1), W - 60, Y(y0) - Y(y1)); g.clip(); g.lineWidth = 5;
    const s = W / n;
    for (let i = 0; i <= n; i++) for (let y = Y(y1); y <= Y(y0) + s; y += s) {
      star(g, i * s, y, s * .3); star(g, (i + .5) * s, y + s / 2, s * .3);
      g.beginPath(); g.arc(i * s, y, s * .09, 0, 7); g.fill(); g.beginPath(); g.arc((i + .5) * s, y + s / 2, s * .09, 0, 7); g.fill();
    }
    g.restore(); g.lineWidth = 7; g.strokeRect(30, Y(y1), W - 60, Y(y0) - Y(y1));
  });
  field(1.14, 1.76, 4); field(.52, .76, 4);
  both(g => { g.fillRect(0, Y(1.04), W, Y(.86) - Y(1.04)); g.fillRect(0, Y(1.92), W, 26); g.fillRect(0, Y(.05), W, 26); });
  // arched feet
  const arch = g => { g.beginPath(); g.moveTo(128, Y(-.02)); g.lineTo(128, Y(.2)); g.quadraticCurveTo(140, Y(.36), 256, Y(.44)); g.quadraticCurveTo(372, Y(.36), 384, Y(.2)); g.lineTo(384, Y(-.02)); };
  both(g => { g.lineWidth = 22; arch(g); g.stroke(); });
  a.fillStyle = '#000'; arch(a); a.fill();
  return [col, met, alp].map((cv, i) => { const t = new THREE.CanvasTexture(cv); t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; if (!i) t.colorSpace = THREE.SRGBColorSpace; return t; });
}

function burner() {
  const [map, orm, alphaMap] = carving(), g = new THREE.Group();
  const outer = smooth([[.63, 0], [.62, .08], [.47, .5], [.3, .84], [.285, .95], [.32, 1.08], [.54, 1.5], [.68, 1.92]], 70);
  const mat = new THREE.MeshStandardMaterial({ map, metalnessMap: orm, roughnessMap: orm, metalness: 1, roughness: 1, alphaMap, alphaTest: .5, side: THREE.DoubleSide, bumpMap: orm, bumpScale: 1.2 });
  g.add(new THREE.Mesh(loft(outer, 14, { peak: .2, vScale: .5 }), mat));
  const brass = new THREE.MeshStandardMaterial({ color: '#d99a5a', metalness: 1, roughness: .34, side: THREE.DoubleSide });
  g.add(new THREE.Mesh(loft([[.68, 1.92], [.66, 1.945], [.62, 1.93], [.6, 1.88]], 14, { peak: .2 }), brass));
  const soot = new THREE.MeshStandardMaterial({ color: '#17100c', metalness: .4, roughness: .8, side: THREE.DoubleSide });
  g.add(new THREE.Mesh(loft([[.6, 1.88], [.5, 1.6], [.42, 1.5], [.001, 1.5]], 14, { peak: .2 }), soot));
  return g;
}

// ---- fire ----
const N3 = `
float h31(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float f3(vec3 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*n3(p);p=p*2.1+3.7;a*=.5;}return s;}`;
const V3 = `varying vec3 vP,vN,vW;void main(){vP=position;vN=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;

export const fire = { t: { value: 0 }, heat: { value: .5 }, burn: { value: 0 } };

const emberMat = () => new THREE.ShaderMaterial({ uniforms: { ...fire, seed: { value: Math.random() * 40 } }, vertexShader: V3, fragmentShader: `
  varying vec3 vP,vN,vW;uniform float t,heat,seed;${N3}
  void main(){vec3 p=vP*9.+seed;float n=f3(p),r=1.-abs(2.*f3(p*1.3+n*2.)-1.);
    float up=smoothstep(-.4,1.,vN.y);
    float crack=smoothstep(.8,.99,r);
    float br=.55+.45*sin(t*1.3+seed+n*7.);
    float g=(crack*.75+smoothstep(.5,.75,n)*(1.-.85*up))*br*(.45+heat*.75);
    vec3 ash=mix(vec3(.012),vec3(.3,.29,.28),up*smoothstep(.35,.6,f3(p*2.5)))*.55;
    vec3 hot=mix(vec3(1.1,.09,.01),vec3(3.,.85,.13),clamp(g-.4,0.,1.));
    gl_FragColor=vec4(ash+hot*g,1);}` });

const chipMat = () => new THREE.ShaderMaterial({ uniforms: fire, vertexShader: V3, fragmentShader: `
  varying vec3 vP,vN,vW;uniform float t,burn;${N3}
  void main(){vec3 p=vP*vec3(3.,16.,16.);float g=f3(p),vein=smoothstep(.45,.62,f3(p*1.7+5.));
    vec3 N=normalize(vN);float l=.25+.75*max(dot(N,normalize(vec3(-.5,.8,.4))),0.);
    vec3 wood=mix(vec3(.045,.017,.008),vec3(.27,.13,.06),g*(1.-.75*vein))*l*1.6;
    float edge=burn*1.5-.25,x=vP.x*1.5+.5+(f3(vP*8.)-.5)*.55; // fire front walks along the chip
    float done=smoothstep(edge+.06,edge-.14,x),line=exp(-pow((x-edge)/.07,2.))*step(.001,burn);
    float cr=smoothstep(.8,.98,1.-abs(2.*f3(vP*13.+2.)-1.));
    vec3 c=mix(wood,vec3(.02)+.1*f3(vP*30.),done);
    c+=(line*1.5+done*cr*1.6*(.7+.3*sin(t*2.+vP.x*9.)))*vec3(3.2,.75,.1);
    gl_FragColor=vec4(c,1);}` });

function rock(r, sx, sy, sz, amp, seed, det = 5, grain = false) {
  const g = new THREE.IcosahedronGeometry(r, det), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), f = 2.2 / r;
    // quantising the noise gives split, faceted faces instead of a potato
    const n = noise(x * f + seed, y * f, z * f), q = Math.round(n * 5) / 5, k = 1 + amp * ((q * .75 + n * .25) - .5) + amp * (grain ? .04 : .25) * noise(x * f * 5, y * f * 5 + seed, z * f * 5);
    const gr = grain ? 1 + .22 * (noise(x * 2 / r + seed, y * 7 / r, z * 7 / r) - .5) : 1;
    P.setXYZ(i, x * k * sx, y * k * gr * sy, z * k * gr * sz);
  }
  g.computeVertexNormals(); return g;
}

export function buildBurner() {
  const g = burner();
  const spots = [[-.24, 1.68, .18, .21], [.23, 1.69, .2, .2], [.0, 1.67, -.24, .23], [-.3, 1.7, -.16, .17], [.31, 1.7, -.14, .18], [0, 1.68, .29, .17], [0, 1.72, 0, .22]];
  spots.forEach(([x, y, z, r], i) => { const m = new THREE.Mesh(rock(r, 1, .85, 1, .55, i * 9.3), emberMat()); m.position.set(x, y, z); m.rotation.set(i, i * 2.1, i * .7); g.add(m); });
  const chip = new THREE.Mesh(rock(.2, 1.9, .55, .8, .62, 4.2, 18, true), chipMat());
  chip.position.set(.02, 1.97, .08); chip.rotation.set(.12, .5, .16); g.add(chip);
  const light = new THREE.PointLight('#ff6a1c', 4, 6, 1.6); light.position.set(0, 2.15, .1); g.add(light);
  g.userData.light = light;
  return g;
}

// ---- bottle ----
const ENV = `
vec3 studio(vec3 r,float light){ // two tall soft boxes and a ceiling strip
  float a=smoothstep(.3,.36,r.x)*smoothstep(.72,.62,r.x)*smoothstep(-.55,-.2,r.y)*smoothstep(.95,.7,r.y);
  float b=smoothstep(-.52,-.56,r.x)*smoothstep(-.8,-.7,r.x)*smoothstep(-.5,.2,r.y);
  float c=smoothstep(.8,.92,r.y);
  vec3 base=mix(vec3(.01,.03,.035),vec3(.5,.54,.51),light)*(0.6+.5*r.y);
  return base+a*vec3(1.25,1.2,1.1)+b*vec3(.75,.42,.24)*(1.-.5*light)+c*vec3(.8);
}`;
const outline = [[.4, 0], [.43, .012], [.435, .05], [.33, .17], [.235, .29], [.22, .36], [.25, .44], [.43, .85], [.6, 1.3], [.625, 1.41], [.61, 1.47], [.5, 1.5], [.3, 1.51], [.28, 1.53], [.28, 1.62]];

export function buildBottle(shared) { // shared: {bg, res, light, tint, show, fill}
  const g = new THREE.Group(), prof = smooth(outline, 90);
  const shell = loft([[.001, 0], ...prof, [.001, 1.62]], 9);
  const glassFrag = back => `
    varying vec3 vP,vN,vW;uniform sampler2D bg;uniform vec2 res;uniform float light,show;uniform vec3 tint;${ENV}
    void main(){vec3 V=normalize(cameraPosition-vW),N=normalize(vN);if(!gl_FrontFacing)N=-N;
      float nv=max(dot(N,V),0.),F=.04+.96*pow(1.-nv,5.);
      vec3 vn=normalize(mat3(viewMatrix)*N);
      vec3 refl=studio(reflect(-V,N),light);
      ${back ? `gl_FragColor=vec4(refl*(F*.5+.06)*(1.-.85*light),0.)*show;` : `
      vec2 uv=gl_FragCoord.xy/res;
      vec3 c=texture2D(bg,uv-vn.xy*(.018+.07*pow(1.-nv,2.))).rgb;
      c*=mix(vec3(1.),vec3(.72,.86,.84),pow(1.-nv,1.5));       // glass is greener where it is thick
      c*=1.-.7*smoothstep(.5,.97,1.-nv)*(.4+.6*light);        // dark outline
      c*=1.-.1*light;c+=refl*(F+.045)*(1.-.72*light);
      gl_FragColor=vec4(c,show);`}
    }`;
  const u = shared;
  const back = new THREE.Mesh(shell, new THREE.ShaderMaterial({ uniforms: u, vertexShader: V3, fragmentShader: glassFrag(true), side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }));
  const front = new THREE.Mesh(shell, new THREE.ShaderMaterial({ uniforms: u, vertexShader: V3, fragmentShader: glassFrag(false), transparent: true }));
  // liquid
  const inner = prof.filter(p => p[1] > .1 && p[1] < 1.24).map(([r, y]) => [r - .04, y]);
  const top = inner[inner.length - 1];
  const liq = new THREE.Mesh(loft([[.001, .1], [inner[0][0] - .03, .1], ...inner, [top[0] - .001, top[1] + .001], [.001, top[1] + .001]], 9), new THREE.ShaderMaterial({ uniforms: u, vertexShader: V3, side: THREE.FrontSide, transparent: true, fragmentShader: `
    varying vec3 vP,vN,vW;uniform sampler2D bg;uniform vec2 res;uniform float light,show,fill;uniform vec3 tint;${ENV}
    void main(){float lvl=.1+fill*1.16;if(vP.y>lvl)discard;
      vec3 V=normalize(cameraPosition-vW),N=normalize(vN);float nv=max(dot(N,V),0.);
      vec3 vn=normalize(mat3(viewMatrix)*N);vec2 uv=gl_FragCoord.xy/res;
      vec3 b=texture2D(bg,uv-vn.xy*.06).rgb;
      vec3 R=normalize(cross(vec3(0,1,0),V));float s=abs(dot(vW.xz,R.xz))/max(abs(vP.x),abs(vP.z));
      float th=.3+1.5*pow(min(s/1.15,1.),3.)+.35*(1.-vP.y/lvl)+.25*(1.-nv);
      vec3 c=b*pow(tint,vec3(th*mix(.75,.62,light)))+tint*tint*(.10+.35*pow(1.-nv,2.))*.6*(1.-.7*light);
      c+=tint*.22*exp(-pow((vP.y-.28)/.16,2.))*(1.-s*s*.6)*light;
      c+=tint*.5*smoothstep(.05,.0,abs(vP.y-lvl+.012))*(1.-step(.9,N.y)); // meniscus
      if(N.y>.9)c=mix(c,tint*1.1,.2);
      gl_FragColor=vec4(c,show);}` }));
  // stopper: the same piece of oud
  const cap = new THREE.Group();
  const collar = new THREE.Mesh(loft([[.3, 0], [.318, .012], [.318, .108], [.3, .12]], 9), new THREE.MeshStandardMaterial({ color: '#d99a5a', metalness: 1, roughness: .3, transparent: true }));
  collar.position.y = 1.525;
  const wood = chipMat(); wood.transparent = true;
  wood.uniforms = { t: fire.t, burn: { value: .0 }, show: u.show };
  wood.fragmentShader = wood.fragmentShader.replace('uniform float t,burn;', 'uniform float t,burn,show;').replace('vec4(c,1)', 'vec4(c,show)').replace('vec3(3.,16.,16.)', 'vec3(17.,2.2,17.)');
  const stop = new THREE.Mesh(loft([[.001, 0], [.3, 0], [.3, .02], [.27, .1], [.285, .16], [.375, .34], [.375, .37], [.36, .385], [.001, .385]], 9), wood);
  stop.position.y = 1.645;
  cap.add(collar, stop);
  const mask = new THREE.Mesh(shell, new THREE.MeshBasicMaterial({ color: '#fff' }));
  const maskCap = new THREE.Mesh(stop.geometry, mask.material); maskCap.position.copy(stop.position); maskCap.rotation.copy(stop.rotation);
  back.layers.set(2); liq.layers.set(2); front.layers.set(1); collar.layers.set(1); stop.layers.set(1); mask.layers.set(3); maskCap.layers.set(3);
  liq.renderOrder = 2; back.renderOrder = 1; front.renderOrder = 5;
  g.add(back, liq, front, cap, mask, maskCap);
  g.userData = { collar, burn: wood.uniforms.burn };
  return g;
}
