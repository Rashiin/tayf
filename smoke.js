// Real-time 2D smoke. A normal fluid solver, plus one extra force that pulls
// the smoke into any silhouette handed to it (here: the bottle).
import * as THREE from 'three';

const VERT = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
export const NOISE = `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+17.1;a*=.5;}return s;}`;

export class Pass {
  constructor(renderer, frag, uniforms) {
    this.r = renderer;
    this.mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
    this.scene = new THREE.Scene();
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    quad.frustumCulled = false;
    this.scene.add(quad);
    this.cam = new THREE.Camera();
    this.u = uniforms;
  }
  to(target) { this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }
}

export const rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, {
  type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, ...o });
const pair = (w, h) => ({ a: rt(w, h), b: rt(w, h), swap() { [this.a, this.b] = [this.b, this.a]; }, dispose() { this.a.dispose(); this.b.dispose(); } });
const U = v => ({ value: v });

export class Smoke {
  constructor(renderer, small) {
    this.r = renderer; this.vh = small ? 128 : 176; this.dh = small ? 400 : 640;
    const px = new THREE.Vector2(), asp = U(1);
    this.asp = asp; this.px = px;
    const P = (f, u) => new Pass(renderer, f, u);

    this.advV = P(`varying vec2 vUv;uniform sampler2D v;uniform float dt,asp;
      void main(){vec2 q=vUv-dt*texture2D(v,vUv).xy*vec2(1./asp,1.);gl_FragColor=vec4(texture2D(v,q).xy*exp(-.35*dt),0,1);}`,
      { v: U(null), dt: U(0), asp });

    this.curl = P(`varying vec2 vUv;uniform sampler2D v;uniform vec2 px;
      void main(){float l=texture2D(v,vUv-vec2(px.x,0)).y,r=texture2D(v,vUv+vec2(px.x,0)).y,b=texture2D(v,vUv-vec2(0,px.y)).x,t=texture2D(v,vUv+vec2(0,px.y)).x;
      gl_FragColor=vec4(.5*(r-l-t+b),0,0,1);}`, { v: U(null), px: U(px) });

    this.force = P(`varying vec2 vUv;uniform sampler2D v,c,d,m;uniform vec2 px,src,mouse,mv;uniform float dt,asp,t,gather,emit,mAmt;${NOISE}
      void main(){
        vec2 u=texture2D(v,vUv).xy;
        float l=abs(texture2D(c,vUv-vec2(px.x,0)).x),r=abs(texture2D(c,vUv+vec2(px.x,0)).x),b=abs(texture2D(c,vUv-vec2(0,px.y)).x),tp=abs(texture2D(c,vUv+vec2(0,px.y)).x),w=texture2D(c,vUv).x;
        vec2 n=vec2(tp-b,l-r);n/=length(n)+1e-4;
        u+=n*w*dt*mix(11.,4.,gather);
        float den=texture2D(d,vUv).x;
        u.y+=den*dt*mix(.5,.05,gather);
        // slow draught, so a straight column breaks into folds
        vec2 q=vUv*vec2(asp,1.);
        float e=.02;vec2 f=q*2.6+vec2(0.,-t*.22);
        float n0=fbm(f);vec2 cu=vec2(fbm(f+vec2(0,e))-n0,-(fbm(f+vec2(e,0))-n0))/e;
        u+=cu*dt*(.06+.22*min(den,1.));
        // pull towards the silhouette
        vec2 g=vec2(texture2D(m,vUv+vec2(.012/asp,0)).y-texture2D(m,vUv-vec2(.012/asp,0)).y,texture2D(m,vUv+vec2(0,.012)).y-texture2D(m,vUv-vec2(0,.012)).y);
        u+=g*gather*dt*26.;
        u*=1.-gather*dt*1.1;
        // source
        vec2 s=(vUv-src)*vec2(asp,1.);
        float k=exp(-dot(s,s)/.0009);
        u=mix(u,vec2(.1*sin(t*2.3)+.07*sin(t*5.1),.42),k*emit*min(1.,dt*9.));
        // pointer
        s=(vUv-mouse)*vec2(asp,1.);
        u+=mv*exp(-dot(s,s)/.006)*mAmt;
        // keep edges calm
        vec2 ed=smoothstep(vec2(0.),vec2(.02),vUv)*smoothstep(vec2(0.),vec2(.02),1.-vUv);
        u.x*=mix(.8,1.,ed.x);
        gl_FragColor=vec4(clamp(u,-3.,3.),0,1);}`,
      { v: U(null), c: U(null), d: U(null), m: U(null), px: U(px), src: U(new THREE.Vector2(.5, .4)), mouse: U(new THREE.Vector2(-1, -1)), mv: U(new THREE.Vector2()), dt: U(0), asp, t: U(0), gather: U(0), emit: U(1), mAmt: U(1) });

    this.div = P(`varying vec2 vUv;uniform sampler2D v;uniform vec2 px;
      void main(){float l=texture2D(v,vUv-vec2(px.x,0)).x,r=texture2D(v,vUv+vec2(px.x,0)).x,b=texture2D(v,vUv-vec2(0,px.y)).y,t=texture2D(v,vUv+vec2(0,px.y)).y;
      gl_FragColor=vec4(.5*(r-l+t-b),0,0,1);}`, { v: U(null), px: U(px) });

    this.prs = P(`varying vec2 vUv;uniform sampler2D p,dv;uniform vec2 px;
      void main(){float s=texture2D(p,vUv-vec2(px.x,0)).x+texture2D(p,vUv+vec2(px.x,0)).x+texture2D(p,vUv-vec2(0,px.y)).x+texture2D(p,vUv+vec2(0,px.y)).x;
      gl_FragColor=vec4((s-texture2D(dv,vUv).x)*.25,0,0,1);}`, { p: U(null), dv: U(null), px: U(px) });

    this.sub = P(`varying vec2 vUv;uniform sampler2D p,v;uniform vec2 px;
      void main(){vec2 g=.5*vec2(texture2D(p,vUv+vec2(px.x,0)).x-texture2D(p,vUv-vec2(px.x,0)).x,texture2D(p,vUv+vec2(0,px.y)).x-texture2D(p,vUv-vec2(0,px.y)).x);
      gl_FragColor=vec4(texture2D(v,vUv).xy-g,0,1);}`, { p: U(null), v: U(null), px: U(px) });

    this.advD = P(`varying vec2 vUv;uniform sampler2D v,d,m;uniform vec2 src;uniform float dt,asp,t,gather,emit,fade;${NOISE}
      void main(){
        vec2 q=vUv-dt*texture2D(v,vUv).xy*vec2(1./asp,1.);
        float x=texture2D(d,q).x;
        vec4 mk=texture2D(m,vUv);
        x*=exp(-dt*(mix(.22,.22+1.5*(1.-mk.x),gather)+fade));
        vec2 s=(vUv-src)*vec2(asp,1.);
        s.x+=.012*sin(t*1.7)+.008*sin(t*4.3);
        x+=dt*emit*7.*exp(-dot(s*vec2(1.,1.6),s*vec2(1.,1.6))/.0005)*(.6+.6*vn(vec2(t*3.,1.)));
        // fill the silhouette: folds inside, brighter along the edge
        vec2 k=vUv*vec2(asp,1.)*5.;
        k=k*vec2(1.25,.8)-vec2(0.,t*.16);float n=fbm(k+vec2(fbm(k+t*.12),fbm(k+9.-t*.1))*2.4);
        float want=mk.z*(.03+2.7*pow(smoothstep(.32,.62,n),1.5)+1.1*smoothstep(1.,.45,mk.z));
        x+=(want-x)*mk.x*gather*min(1.,dt*1.3);
        gl_FragColor=vec4(clamp(x,0.,4.),0,0,1);}`,
      { v: U(null), d: U(null), m: U(null), src: this.force.u.src, dt: U(0), asp, t: this.force.u.t, gather: this.force.u.gather, emit: this.force.u.emit, fade: U(0) });

    // mask: x sharp, z small blur, y very wide blur (reaches across the screen)
    this.blur = P(`varying vec2 vUv;uniform sampler2D s;uniform vec2 dir;
      void main(){vec4 a=vec4(0);float w=0.;for(int i=-12;i<=12;i++){float f=float(i),g=exp(-f*f/60.);a+=g*texture2D(s,vUv+dir*f);w+=g;}gl_FragColor=a/w;}`,
      { s: U(null), dir: U(new THREE.Vector2()) });
    this.pack = P(`varying vec2 vUv;uniform sampler2D a,b,c;void main(){gl_FragColor=vec4(texture2D(a,vUv).x,texture2D(c,vUv).x,texture2D(b,vUv).x,1);}`,
      { a: U(null), b: U(null), c: U(null) });
  }

  resize(aspect) {
    this.asp.value = aspect;
    [this.v, this.p, this.d, this.c, this.dv, this.mask, this.m, this.b1, this.b2, this.b3].forEach(x => x && x.dispose());
    const w = Math.round(this.vh * aspect), W = Math.round(this.dh * aspect);
    this.px.set(1 / w, 1 / this.vh);
    this.v = pair(w, this.vh); this.p = pair(w, this.vh); this.d = pair(W, this.dh);
    this.c = rt(w, this.vh); this.dv = rt(w, this.vh);
    const mw = Math.round(720 * aspect);
    this.mask = rt(mw, 720); this.m = rt(mw, 720);
    this.b1 = rt(mw >> 1, 360); this.b2 = rt(mw >> 1, 360); this.b3 = rt(mw >> 1, 360);
  }

  shape() { // call after drawing the silhouette into this.mask
    const B = this.blur, a = this.asp.value;
    const go = (s, d, x, y) => { B.u.s.value = s.texture; B.u.dir.value.set(x / a, y); B.to(d); };
    go(this.mask, this.b2, .0012, 0); go(this.b2, this.b1, 0, .0012);
    go(this.b1, this.b2, .024, 0); go(this.b2, this.b3, 0, .024);
    const u = this.pack.u; u.a.value = this.mask.texture; u.b.value = this.b1.texture; u.c.value = this.b3.texture;
    this.pack.to(this.m);
  }

  step(dt) {
    const { v, p, d } = this;
    this.advV.u.v.value = v.a.texture; this.advV.u.dt.value = dt; this.advV.to(v.b); v.swap();
    this.curl.u.v.value = v.a.texture; this.curl.to(this.c);
    const f = this.force.u;
    f.t.value += dt; f.dt.value = dt; f.v.value = v.a.texture; f.c.value = this.c.texture; f.d.value = d.a.texture; f.m.value = this.m.texture;
    this.force.to(v.b); v.swap();
    this.div.u.v.value = v.a.texture; this.div.to(this.dv);
    this.prs.u.dv.value = this.dv.texture;
    for (let i = 0; i < 18; i++) { this.prs.u.p.value = p.a.texture; this.prs.to(p.b); p.swap(); }
    this.sub.u.p.value = p.a.texture; this.sub.u.v.value = v.a.texture; this.sub.to(v.b); v.swap();
    const a = this.advD.u; a.dt.value = dt; a.v.value = v.a.texture; a.d.value = d.a.texture; a.m.value = this.m.texture;
    this.advD.to(d.b); d.swap();
  }
}
