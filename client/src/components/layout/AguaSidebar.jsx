import { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import { useTema } from '../../context/TemaContext';
import { Portal } from '../ui/Capas';

/*
 * Sidebar "Waterline": adaptación vertical del Liquid Navbar de Nimbus UI
 * (referencia en .referencias/liquid-glass-navbar.tsx, por guglielmogiannattasio.it).
 *
 * Un solo canvas WebGL cubre la sidebar y dibuja el agua: la gota del ítem activo
 * (cápsula horizontal del ancho del ítem) viaja en VERTICAL con física de resorte
 * de cabeza y cola, se estira con un puente líquido, en saltos largos se parte en
 * gotitas que vuelven a unirse con una onda; menisco bajo el cursor, onda al hacer
 * clic y agua ambiental suave. Sin WebGL (o si se pierde el contexto) queda una gota
 * CSS. El ítem activo sale de la ruta (aria-current de NavLink), no de estado propio.
 *
 * Diferencias con el original, a propósito:
 * - Contenedor = rectángulo redondeado con radio propio (uniform uRadio), no píldora.
 * - Tintes de marca en vez de azul: crema / blanco cálido con sombra vino en claro,
 *   agua vino translúcida con brillos crema en oscuro; iridiscencia muy tenue.
 * - El tema viene de TemaContext (uDark).
 * - La gota se recorta a la zona con scroll de la lista y se oculta si el ítem
 *   activo queda fuera de vista.
 * - El loop se detiene en reposo: el agua ambiental se apaga sola a los pocos
 *   segundos sin interacción; también se pausa con la pestaña oculta o la sidebar
 *   fuera de vista. prefers-reduced-motion: la gota salta sin física ni ondas.
 * - Íconos: solo un "pop" sutil al hacer clic. Sin sonido.
 */

const AMBIENTE_MS = 3500; // sin interacción por este tiempo, el agua ambiental se calma
const SALTO_LARGO = 130;  // px: desde aquí la gota se parte en gotitas

const VERT = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
// uBlob[i] = (x, y, medio largo horizontal, radio) · uForma[i] = (medio alto del tramo recto, escala x)
const FRAG = `precision highp float;
uniform vec2 uRes;uniform float uDpr;uniform float uTime;uniform vec4 uCaja;uniform float uRadio;uniform vec4 uClip;
uniform vec4 uBlob[8];uniform vec2 uForma[8];uniform vec4 uRip[6];uniform vec3 uMouse;uniform float uDark;uniform float uAmb;
float sdRB(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
float sdGota(vec2 p,vec4 B,vec2 F){p-=B.xy;p.x/=F.y;p.x=max(abs(p.x)-B.z,0.);p.y=max(abs(p.y)-F.x,0.);return(length(p)-B.w)*min(1.,F.y);}
float smin(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}
float dropD(vec2 p){float d=1e4;for(int i=0;i<8;i++){if(uBlob[i].w>.5){d=smin(d,sdGota(p,uBlob[i],uForma[i]),13.);}}
 return max(d,max(uClip.y-p.y,p.y-uClip.y-uClip.w));}
float cajaD(vec2 p){vec2 h=uCaja.zw*.5;return sdRB(p-uCaja.xy-h,h,uRadio);}
float lens(float d,float w){float t=clamp(-d/w,0.,1.);return sqrt(1.-(1.-t)*(1.-t));}
float waves(vec2 p){float w=0.;
 for(int i=0;i<6;i++){vec4 R=uRip[i];if(R.w>0.){float x=length(p-R.xy)-R.z*240.;w+=R.w*exp(-R.z*1.7)*sin(x*.3)*exp(-x*x/700.);}}
 vec2 m=p-uMouse.xy;w+=uMouse.z*3.6*exp(-dot(m,m)/1000.);
 w+=uAmb*(sin(p.y*.05+uTime*1.2)*.45+sin(p.y*.13-uTime*.85+p.x*.2)*.25);return w;}
float H(vec2 p){float dp=cajaD(p);return lens(dp,16.)*2.4+lens(dropD(p),11.)*7.5+waves(p)*smoothstep(0.,7.,-dp);}
float caus(vec2 p,float t){vec2 q=p;float c=0.;for(int i=0;i<3;i++){q+=vec2(sin(q.y*1.1+t),cos(q.x*1.3-t*.7))*.6;c+=1./(1.+16.*abs(sin(q.x)*sin(q.y)));}return c/3.;}
void main(){
 vec2 p=vec2(gl_FragCoord.x,uRes.y*uDpr-gl_FragCoord.y)/uDpr;
 float dp=cajaD(p);float dd=dropD(p);
 float h0=H(p);vec3 n=normalize(vec3(h0-H(p+vec2(1.,0.)),h0-H(p+vec2(0.,1.)),1.));
 vec3 V=vec3(0.,0.,1.);
 float spec=pow(max(dot(reflect(-normalize(vec3(-.45,-.8,.85)),n),V),0.),70.);
 float spec2=pow(max(dot(reflect(-normalize(vec3(.6,.75,.7)),n),V),0.),22.)*.3;
 float fres=clamp((1.-n.z)*4.,0.,1.);
 vec3 irid=.5+.5*cos(6.2831*(vec3(0.,.33,.67)+fres*.85+p.y*.0028+uTime*.035));
 vec3 brillo=mix(vec3(1.,.98,.94),vec3(.98,.89,.72),uDark);
 vec3 sombra=mix(vec3(.31,.03,.07),vec3(.08,.0,.02),uDark);
 float pm=smoothstep(1.,-1.,dp);float dm=smoothstep(1.,-1.,dd)*smoothstep(1.,-2.,dp);
 float sh=smoothstep(9.,-9.,dropD(p-vec2(0.,5.)))*(1.-dm)*pm*(.10+.08*uDark);
 vec3 c=sombra*sh;float a=sh;
 float pa=clamp(pm*(fres*.5+spec*.9+spec2),0.,1.)*(1.-.35*uDark);
 c=mix(brillo,irid,.12*fres)*pa+c*(1.-pa);a=pa+a*(1.-pa);
 float th=lens(dd,11.);
 float cs=caus((p+n.xy*th*18.)*.085,uTime*.9);
 vec3 tint=mix(vec3(1.,.95,.86),vec3(.44,.06,.12),uDark);
 float rim=dm*(1.-smoothstep(0.,8.,-dd));
 float cres=dm*smoothstep(.12,.55,dot(n.xy,normalize(vec2(.55,.85))))*smoothstep(0.,3.,-dd);
 float body=.5+.5*clamp(-n.y*3.,-1.,1.);
 float da=dm*(.34+.16*body)*(1.+.3*uDark);vec3 dc=mix(tint,brillo,body*mix(.6,.18,uDark));
 float la=rim*.24;vec3 lc=mix(vec3(.50,.10,.14),vec3(.95,.80,.58),uDark);dc=lc*la+dc*da*(1.-la);da=la+da*(1.-la);
 la=clamp(cres*.7+smoothstep(.6,1.,cs)*.28*th*dm,0.,1.)*(1.-.3*uDark);dc=brillo*la+dc*(1.-la);da=la+da*(1.-la);
 la=clamp(dm*(spec*1.2+spec2*.5),0.,1.);dc=brillo*la+dc*(1.-la);da=la+da*(1.-la);
 la=dm*smoothstep(-2.,0.,dd)*.4;dc=mix(brillo,irid,.12)*la+dc*(1.-la);da=la+da*(1.-la);
 c=dc+c*(1.-da);a=da+a*(1.-da);
 gl_FragColor=vec4(c,a);
}`;

function crearEstado() {
  return {
    a: { y: 0, v: 0 }, b: { y: 0, v: 0 },   // cabeza y cola (una de las dos lidera)
    sx: { s: 1, v: 0 },                      // escala horizontal (se angosta al correr)
    lead: 0, lagFrom: 0, puente: 1,
    sats: [], rips: [],
    t: { cx: 0, y: 0, q: 0, r: 22 },          // destino: centro y forma del ítem activo
    q: 0,
    mouse: { x: 0, y: 0, s: 0, on: false },
    clip: { y: 0, h: 0 }, radio: 28,
    moving: false, split: false, largo: false, ready: false, hay: false,
    w: 0, h: 0, visible: true, reduce: false, dark: 0,
    amb: 0, ultimo: 0, raf: 0, last: 0, time: 0,
    glc: null,
  };
}

function iniciarGL(canvas) {
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false });
  if (!gl) return null;
  const sh = (tipo, src) => {
    const s = gl.createShader(tipo);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
  };
  const vs = sh(gl.VERTEX_SHADER, VERT);
  const fs = sh(gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) return null;
  const p = gl.createProgram();
  gl.attachShader(p, vs);
  gl.attachShader(p, fs);
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
  gl.useProgram(p);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(p, 'a');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const u = {};
  for (const n of ['uRes', 'uDpr', 'uTime', 'uCaja', 'uRadio', 'uClip', 'uBlob', 'uForma', 'uRip', 'uMouse', 'uDark', 'uAmb']) {
    u[n] = gl.getUniformLocation(p, n);
  }
  return { gl, u };
}

// El backdrop-filter con url(#filtro) solo funciona bien en Chromium
function soportaRefraccion() {
  if (typeof CSS === 'undefined') return false;
  const ua = navigator.userAgent;
  return /Chrome\/|Chromium\/|Edg\//.test(ua) && !/Firefox\//.test(ua) && !!CSS.supports?.('backdrop-filter', 'url(#a)');
}

const consulta = (q) => !!window.matchMedia?.(q).matches;
// Transparencia reducida / más contraste / colores forzados: fondo sólido, sin agua
const prefiereSolido = () => consulta('(prefers-reduced-transparency: reduce), (prefers-contrast: more), (forced-colors: active)');

export default function AguaSidebar({ secciones, colapsada, abierta, onCerrar, onAlternar, children }) {
  const { pathname } = useLocation();
  const { oscuro } = useTema();
  const asideRef = useRef(null);
  const navRef = useRef(null);
  const canvasRef = useRef(null);
  const gotaRef = useRef(null);
  const st = useRef(crearEstado());
  const [gl, setGl] = useState('on');
  const [refract, setRefract] = useState(false);
  const [tip, setTip] = useState(null);
  const [pop, setPop] = useState({ a: null, n: 0 });

  /* ---- dibujo ---- */
  const dibujar = useCallback(() => {
    const s = st.current;
    const T = s.t;
    const sep = Math.abs(s.a.y - s.b.y);
    const thin = Math.min(sep / (4 * T.r || 1), 1);
    const cabeza = s.lead === 0 ? s.a : s.b;
    const cola = s.lead === 0 ? s.b : s.a;
    if (s.glc) {
      const { gl: g, u } = s.glc;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      g.viewport(0, 0, g.drawingBufferWidth, g.drawingBufferHeight);
      g.uniform2f(u.uRes, s.w, s.h);
      g.uniform1f(u.uDpr, dpr);
      g.uniform1f(u.uTime, s.time);
      g.uniform4f(u.uCaja, 0, 0, s.w, s.h);
      g.uniform1f(u.uRadio, s.radio);
      g.uniform4f(u.uClip, 0, s.clip.y, s.w, s.clip.h);
      const blobs = new Float32Array(32);
      const forma = new Float32Array(16).fill(1);
      if (s.hay) {
        blobs.set([T.cx, cabeza.y, s.q * (1 - 0.25 * thin), T.r * (1 - 0.12 * thin)], 0);
        blobs.set([T.cx, cola.y, s.q * (1 - 0.8 * thin), T.r * (1 - 0.5 * thin)], 4);
        forma.set([0, s.sx.s, 0, s.sx.s], 0);
        // Puente líquido entre cabeza y cola: se adelgaza al estirarse y se
        // disuelve cuando la gota se parte en gotitas
        const rb = T.r * Math.max(0, 0.5 - 0.35 * thin) * s.puente;
        if (sep > 1 && rb > 0.6) {
          blobs.set([T.cx, (s.a.y + s.b.y) / 2, s.q * (1 - thin) * 0.6, rb], 8);
          forma.set([sep / 2, 1], 4);
        }
        s.sats.slice(0, 5).forEach((d, i) => {
          blobs.set([d.x, d.y, 0, d.r], 12 + i * 4);
          forma.set([0, 1], 6 + i * 2);
        });
      }
      g.uniform4fv(u.uBlob, blobs);
      g.uniform2fv(u.uForma, forma);
      const rips = new Float32Array(24);
      s.rips.slice(-6).forEach((p, i) => rips.set([p.x, p.y, p.age, p.amp], i * 4));
      g.uniform4fv(u.uRip, rips);
      g.uniform3f(u.uMouse, s.mouse.x, s.mouse.y, s.mouse.s);
      g.uniform1f(u.uDark, s.dark);
      g.uniform1f(u.uAmb, s.amb);
      g.clearColor(0, 0, 0, 0);
      g.clear(g.COLOR_BUFFER_BIT);
      g.drawArrays(g.TRIANGLES, 0, 3);
    } else if (gotaRef.current) {
      // Respaldo CSS: sigue a la cabeza y se estira como mucho un alto de ítem
      const el = gotaRef.current;
      const estira = Math.min(sep, 2 * T.r);
      const top = (cabeza.y < cola.y ? cabeza.y : cabeza.y - estira) - T.r;
      const alto = estira + 2 * T.r;
      const fueraArriba = Math.max(0, s.clip.y - top);
      const fueraAbajo = Math.max(0, top + alto - (s.clip.y + s.clip.h));
      el.style.opacity = s.hay && fueraArriba + fueraAbajo < alto ? '1' : '0';
      el.style.width = `${2 * (s.q + T.r)}px`;
      el.style.height = `${alto}px`;
      el.style.transform = `translate(${T.cx - s.q - T.r}px, ${top}px) scaleX(${s.sx.s})`;
      el.style.clipPath = `inset(${fueraArriba}px 0 ${fueraAbajo}px 0 round ${T.r}px)`;
    }
  }, []);

  /* ---- física (eje vertical) ---- */
  const paso = useCallback((dt, ahora) => {
    const s = st.current;
    const T = s.t;
    s.time += dt;
    s.q += (T.q - s.q) * Math.min(1, dt * 12);
    const ambObj = !s.reduce && ahora - s.ultimo < AMBIENTE_MS ? 1 : 0;
    s.amb += (ambObj - s.amb) * Math.min(1, dt * (ambObj ? 3 : 2.5));
    if (s.amb < 0.004) s.amb = 0;
    const cuerpos = [s.a, s.b];
    let quieto = true;
    if (s.reduce) {
      s.a.y = s.b.y = T.y; s.a.v = s.b.v = 0; s.sx.s = 1; s.sx.v = 0; s.sats = []; s.puente = 1;
    } else {
      cuerpos.forEach((B, i) => {
        const lidera = i === s.lead;
        const k = lidera ? 210 : 72;
        const c = lidera ? 25 : 13;
        const f = !lidera && ahora < s.lagFrom ? 0.08 : 1;
        B.v += (k * (T.y - B.y) - c * B.v) * dt * f;
        B.y += B.v * dt;
        if (Math.abs(T.y - B.y) > 0.3 || Math.abs(B.v) > 3) quieto = false;
      });
      const L = cuerpos[s.lead];
      const sxT = 1 - 0.16 * Math.min(Math.abs(L.v) / 1500, 1);
      s.sx.v += (280 * (sxT - s.sx.s) - 9 * s.sx.v) * dt;
      s.sx.s += s.sx.v * dt;
      if (Math.abs(s.sx.s - 1) > 0.002 || Math.abs(s.sx.v) > 0.02) quieto = false;
      // Se rompe el cuello: en saltos largos nacen gotitas entre cabeza y cola
      const sep = Math.abs(s.a.y - s.b.y);
      if (!s.split && s.moving && s.largo && sep - 2 * T.r > -6) {
        s.split = true;
        const lo = cuerpos[1 - s.lead];
        const hi = cuerpos[s.lead];
        [0.3, 0.5, 0.72].forEach((t, j) => {
          s.sats.push({
            x: T.cx + (Math.random() - 0.5) * Math.max(8, s.q),
            y: lo.y + (hi.y - lo.y) * t + (Math.random() - 0.5) * 6,
            vx: (Math.random() - 0.5) * 60,
            vy: (lo.v + hi.v) * 0.45,
            r: 5 + Math.random() * 3 - j * 0.5,
            k: 70 + Math.random() * 90,
          });
        });
      }
      s.puente += ((s.split && s.moving ? 0 : 1) - s.puente) * Math.min(1, dt * (s.split && s.moving ? 18 : 5));
      const ancho = s.q + T.r;
      s.sats = s.sats.filter((d) => {
        d.vy += (d.k * (T.y - d.y) - 9 * d.vy) * dt;
        d.vx += (90 * (T.cx - d.x) - 7 * d.vx) * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.x = Math.max(T.cx - ancho + d.r, Math.min(T.cx + ancho - d.r, d.x));
        if (Math.abs(T.y - d.y) < T.r * 0.5) d.r -= dt * 26;
        return d.r > 0.6;
      });
      if (s.sats.length || Math.abs(s.puente - 1) > 0.01) quieto = false;
    }
    if (s.moving && quieto) {
      s.moving = false;
      if (!s.reduce) s.rips.push({ x: T.cx, y: T.y, age: 0, amp: s.split ? 1.2 : 0.7 });
      s.split = false;
    }
    s.rips.forEach((p) => { p.age += dt; });
    s.rips = s.rips.filter((p) => p.age < 2.4);
    const objetivo = s.mouse.on ? 1 : 0;
    s.mouse.s += (objetivo - s.mouse.s) * Math.min(1, dt * 7);
    if (Math.abs(objetivo - s.mouse.s) < 0.004) s.mouse.s = objetivo;
  }, []);

  // El loop solo corre mientras haya algo que mover; en reposo no pide más cuadros
  const arrancar = useCallback(() => {
    const s = st.current;
    if (s.raf || !s.visible) return;
    s.last = performance.now();
    const tick = (ahora) => {
      s.raf = 0;
      // dt acotado a [0, 1/30]: un reloj que retrocede no debe invertir la física
      const dt = Math.max(0, Math.min((ahora - s.last) / 1000, 1 / 30));
      s.last = ahora;
      paso(dt, ahora);
      dibujar();
      // El menisco quieto (cursor detenido) es estático: no pide cuadros
      const ocupado = s.moving || s.rips.length || s.sats.length || s.amb > 0
        || s.mouse.s !== (s.mouse.on ? 1 : 0) || Math.abs(s.q - s.t.q) > 0.05;
      if (s.visible && ocupado) s.raf = requestAnimationFrame(tick);
    };
    s.raf = requestAnimationFrame(tick);
  }, [paso, dibujar]);

  /* ---- medidas: todo en px relativos al interior del aside ---- */
  const medir = useCallback((modo) => {
    const aside = asideRef.current;
    const nav = navRef.current;
    if (!aside || !nav) return;
    const s = st.current;
    const T = s.t;
    const ra = aside.getBoundingClientRect();
    const ox = ra.left + aside.clientLeft;
    const oy = ra.top + aside.clientTop;
    s.w = aside.clientWidth;
    s.h = aside.clientHeight;
    s.radio = Math.max(0, (parseFloat(getComputedStyle(aside).borderTopLeftRadius) || 28) - aside.clientLeft);
    const rn = nav.getBoundingClientRect();
    s.clip = { y: rn.top - oy, h: rn.height };

    const cv = canvasRef.current;
    if (cv) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const W = Math.max(1, Math.round(s.w * dpr));
      const Hh = Math.max(1, Math.round(s.h * dpr));
      if (cv.width !== W || cv.height !== Hh) { cv.width = W; cv.height = Hh; }
    }

    const el = nav.querySelector('a[aria-current="page"]');
    if (!el) {
      // Ruta sin ítem en la sidebar (Configuración, Papelera): sin gota
      s.hay = false; s.ready = false; s.moving = false; s.sats = [];
      dibujar();
      return;
    }
    const r = el.getBoundingClientRect();
    const ny = r.top - oy + r.height / 2;
    T.cx = r.left - ox + r.width / 2;
    T.r = r.height / 2;
    T.q = Math.max(0, r.width / 2 - T.r);
    s.hay = true;
    if (!s.ready || modo === 'saltar' || (modo === 'ruta' && !s.visible)) {
      s.a.y = s.b.y = ny; s.a.v = s.b.v = 0;
      s.q = T.q; s.sats = []; s.moving = false; s.split = false; s.puente = 1;
      s.ready = true;
    } else if (modo === 'scroll') {
      // Con scroll la gota acompaña al ítem rígidamente (sin física)
      const d = ny - T.y;
      s.a.y += d; s.b.y += d;
      s.sats.forEach((g) => { g.y += d; });
      s.rips.forEach((g) => { g.y += d; });
    } else if (Math.abs(ny - T.y) > 0.5) {
      s.lead = Math.abs(ny - s.a.y) <= Math.abs(ny - s.b.y) ? 0 : 1;
      s.largo = Math.abs(ny - (s.lead === 0 ? s.a.y : s.b.y)) > SALTO_LARGO;
      s.lagFrom = performance.now() + 70;
      s.moving = true;
      s.split = false;
      s.ultimo = performance.now();
    }
    T.y = ny;
    dibujar();
    arrancar();
  }, [arrancar, dibujar]);

  /* ---- montaje: WebGL, visibilidad, contexto perdido ---- */
  useEffect(() => {
    const s = st.current;
    setRefract(soportaRefraccion());
    s.reduce = consulta('(prefers-reduced-motion: reduce)');
    s.ultimo = performance.now();
    const cv = canvasRef.current;
    // Se reutiliza el contexto si ya existe: en desarrollo StrictMode monta el efecto
    // dos veces sobre el mismo canvas, y un contexto perdido no se puede recuperar.
    if (!s.glc && cv && !prefiereSolido()) s.glc = iniciarGL(cv);
    if (!s.glc) setGl('off');
    const perdido = (e) => { e.preventDefault(); s.glc = null; setGl('off'); dibujar(); };
    cv?.addEventListener('webglcontextlost', perdido);
    // Fuera de vista (p. ej. el panel móvil cerrado) o pestaña oculta: sin cuadros
    const io = new IntersectionObserver(([e]) => {
      s.visible = e.isIntersecting && document.visibilityState === 'visible';
      if (s.visible) arrancar();
    });
    if (asideRef.current) io.observe(asideRef.current);
    const vis = () => {
      s.visible = document.visibilityState === 'visible';
      if (s.visible) { medir('saltar'); arrancar(); }
    };
    document.addEventListener('visibilitychange', vis);
    let ultimoTam = '';
    const ro = new ResizeObserver(() => {
      const a = asideRef.current;
      const tam = a ? `${a.clientWidth}x${a.clientHeight}` : '';
      if (tam !== ultimoTam) { ultimoTam = tam; medir('saltar'); }
    });
    if (asideRef.current) ro.observe(asideRef.current);
    return () => {
      cv?.removeEventListener('webglcontextlost', perdido);
      io.disconnect();
      ro.disconnect();
      document.removeEventListener('visibilitychange', vis);
      cancelAnimationFrame(s.raf);
      s.raf = 0;
    };
  }, [arrancar, dibujar, medir]);

  // La ruta decide el ítem activo; colapsar cambia la forma (salta sin física)
  useLayoutEffect(() => { medir('ruta'); }, [pathname, medir]);
  useLayoutEffect(() => { medir('saltar'); }, [colapsada, medir]);
  useEffect(() => {
    const s = st.current;
    s.dark = oscuro ? 1 : 0;
    s.ultimo = performance.now();
    dibujar();
    arrancar();
  }, [oscuro, arrancar, dibujar]);

  /* ---- interacción ---- */
  const local = (x, y) => {
    const a = asideRef.current;
    const r = a.getBoundingClientRect();
    return { x: x - r.left - a.clientLeft, y: y - r.top - a.clientTop };
  };
  const onPointerMove = (e) => {
    if (e.pointerType !== 'mouse') return;
    const s = st.current;
    const p = local(e.clientX, e.clientY);
    s.mouse.x = p.x; s.mouse.y = p.y; s.mouse.on = true;
    s.ultimo = performance.now();
    arrancar();
  };
  const onPointerLeave = () => { st.current.mouse.on = false; arrancar(); };
  const onPointerDown = (e) => {
    const s = st.current;
    s.ultimo = performance.now();
    if (s.reduce) return;
    const p = local(e.clientX, e.clientY);
    s.rips.push({ x: p.x, y: p.y, age: 0, amp: 0.8 });
    arrancar();
  };

  // Flechas arriba/abajo (e Inicio/Fin) mueven el foco entre ítems; Enter navega (nativo)
  const onKeyDown = (e) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
    const enlaces = [...navRef.current.querySelectorAll('a')];
    if (!enlaces.length) return;
    e.preventDefault();
    const i = enlaces.indexOf(document.activeElement);
    let n;
    if (e.key === 'Home') n = 0;
    else if (e.key === 'End') n = enlaces.length - 1;
    else n = (i + (e.key === 'ArrowDown' ? 1 : -1) + enlaces.length) % enlaces.length;
    if (i === -1 && e.key === 'ArrowUp') n = enlaces.length - 1;
    enlaces[n].focus();
  };

  const mostrarTip = (e, texto) => {
    if (!colapsada || !consulta('(min-width: 1024px)')) return;
    const r = e.currentTarget.getBoundingClientRect();
    setTip({ texto, top: r.top + r.height / 2, left: r.right + 12 });
  };

  return (
    <aside
      ref={asideRef}
      className="tg-sidebar tg-agua"
      data-colapsada={colapsada ? '' : undefined}
      data-abierta={abierta ? '' : undefined}
      data-gl={gl}
      data-refract={refract ? 'on' : 'off'}
      aria-label="Navegación principal"
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      onPointerDown={onPointerDown}
    >
      <svg width="0" height="0" className="absolute" aria-hidden="true" focusable="false">
        <filter id="tg-agua-refract" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency="0.02 0.006" numOctaves="2" seed="7" result="ruido" />
          <feGaussianBlur in="ruido" stdDeviation="2" result="suave" />
          <feDisplacementMap in="SourceGraphic" in2="suave" scale="40" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </svg>
      <canvas className="tg-agua-canvas" ref={canvasRef} aria-hidden="true" />
      <span className="tg-agua-gota" ref={gotaRef} aria-hidden="true" />

      <div className="tg-solo-movil items-center justify-between px-4 pt-4 pb-1">
        <span className="text-sm font-semibold">Menú</span>
        <button type="button" className="tg-icono-boton chico" onClick={onCerrar} aria-label="Cerrar menú"><X /></button>
      </div>
      <nav
        ref={navRef}
        className="tg-nav"
        onScroll={() => { setTip(null); medir('scroll'); }}
        onKeyDown={onKeyDown}
      >
        {secciones.map((sec) => (
          <div key={sec.titulo} className="tg-nav-grupo">
            <div className="tg-nav-titulo">{sec.titulo}</div>
            {sec.enlaces.map((e) => (
              <NavLink
                key={e.a}
                to={e.a}
                end={e.a === '/'}
                onClick={() => { setPop((p) => ({ a: e.a, n: p.n + 1 })); onCerrar(); }}
                aria-label={colapsada ? e.nombre : undefined}
                onMouseEnter={(ev) => mostrarTip(ev, e.nombre)}
                onFocus={(ev) => mostrarTip(ev, e.nombre)}
                onMouseLeave={() => setTip(null)}
                onBlur={() => setTip(null)}
              >
                {({ isActive }) => (
                  <>
                    <span
                      key={pop.a === e.a ? pop.n : 0}
                      className="tg-chip-icono chico"
                      data-vivo={isActive ? '' : undefined}
                      data-pop={pop.a === e.a && pop.n ? '' : undefined}
                      aria-hidden="true"
                    >
                      <e.Icono />
                    </span>
                    <span className="tg-nav-texto">{e.nombre}</span>
                  </>
                )}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>
      <div className="tg-sidebar-pie">
        {children}
        <button
          type="button"
          onClick={onAlternar}
          className="tg-icono-boton chico tg-boton-colapsar"
          title={colapsada ? 'Expandir menú' : 'Colapsar menú'}
          aria-label={colapsada ? 'Expandir menú' : 'Colapsar menú'}
          aria-expanded={!colapsada}
        >
          {colapsada ? <PanelLeftOpen /> : <PanelLeftClose />}
        </button>
      </div>
      {/* En portal: el aside recorta (overflow + backdrop-filter) */}
      {tip && <Portal><span className="tg-tip" style={{ top: tip.top, left: tip.left }} aria-hidden="true">{tip.texto}</span></Portal>}
    </aside>
  );
}
