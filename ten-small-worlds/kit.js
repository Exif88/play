/* kit.js: everything the ten demos share. Plain script, no build step, works from file://.
   A demo calls K.start({...}) with init / update / render and gets loop, input, sound, light and the frame around it. */
(function () {
  'use strict'
  const K = (window.K = {})
  const Q = new URLSearchParams(location.search)
  K.auto = Q.has('auto')            // the demo plays itself: previews on the start page
  K.quiet = K.auto || Q.has('quiet')

  // ── maths ────────────────────────────────────────────────────────────────
  const TAU = (K.TAU = Math.PI * 2)
  const clamp = (K.clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v))
  const lerp = (K.lerp = (a, b, t) => a + (b - a) * t)
  K.damp = (a, b, rate, dt) => b + (a - b) * Math.exp(-rate * dt)          // smooth follow, same on every frame rate
  K.smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
  K.rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a))
  K.randi = (a, b) => Math.floor(K.rand(a, b + 1))
  K.pick = (a) => a[(Math.random() * a.length) | 0]
  K.dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by)
  K.angle = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d }
  K.easeOutBack = (t, s = 1.7) => 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2)
  K.easeOut = (t) => 1 - Math.pow(1 - t, 3)
  K.seeded = (s) => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }

  // a spring you can push: the reason things feel alive instead of animated
  K.Spring = class {
    constructor(x = 0, k = 220, c = 16) { this.x = x; this.v = 0; this.to = x; this.k = k; this.c = c }
    step(dt) { this.v += ((this.to - this.x) * this.k - this.v * this.c) * dt; this.x += this.v * dt; return this.x }
    kick(v) { this.v += v }
  }

  // ── noise ────────────────────────────────────────────────────────────────
  const P = new Uint8Array(512)
  K.seedNoise = (seed) => { const r = K.seeded(seed), p = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0;[p[i], p[j]] = [p[j], p[i]] } for (let i = 0; i < 512; i++) P[i] = p[i & 255] }
  K.seedNoise(7)
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10)
  const g2 = (h, x, y) => { switch (h & 7) { case 0: return x + y; case 1: return x - y; case 2: return -x + y; case 3: return -x - y; case 4: return x * 1.41; case 5: return -x * 1.41; case 6: return y * 1.41; default: return -y * 1.41 } }
  K.noise = (x, y) => {
    const X = Math.floor(x), Y = Math.floor(y), a = X & 255, b = Y & 255; x -= X; y -= Y
    const u = fade(x), v = fade(y), A = P[a] + b, B = P[a + 1] + b
    return lerp(lerp(g2(P[A], x, y), g2(P[B], x - 1, y), u), lerp(g2(P[A + 1], x, y - 1), g2(P[B + 1], x - 1, y - 1), u), v)
  }
  const g3 = (h, x, y, z) => { h &= 15; const u = h < 8 ? x : y, v = h < 4 ? y : h === 12 || h === 14 ? x : z; return ((h & 1) ? -u : u) + ((h & 2) ? -v : v) }
  K.noise3 = (x, y, z) => {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); x -= X; y -= Y; z -= Z
    const u = fade(x), v = fade(y), w = fade(z), xi = X & 255, yi = Y & 255, zi = Z & 255
    const A = P[xi] + yi, AA = P[A] + zi, AB = P[A + 1] + zi, B = P[xi + 1] + yi, BA = P[B] + zi, BB = P[B + 1] + zi
    return lerp(lerp(lerp(g3(P[AA], x, y, z), g3(P[BA], x - 1, y, z), u), lerp(g3(P[AB], x, y - 1, z), g3(P[BB], x - 1, y - 1, z), u), v),
      lerp(lerp(g3(P[AA + 1], x, y, z - 1), g3(P[BA + 1], x - 1, y, z - 1), u), lerp(g3(P[AB + 1], x, y - 1, z - 1), g3(P[BB + 1], x - 1, y - 1, z - 1), u), v), w)
  }
  K.fbm = (x, y, o = 4) => { let s = 0, a = 0.5; for (let i = 0; i < o; i++) { s += K.noise(x, y) * a; x = x * 2.03 + 17.1; y = y * 2.03 + 5.7; a *= 0.5 } return s }

  // ── colour ───────────────────────────────────────────────────────────────
  K.rgb = (h) => { h = h.replace('#', ''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)] }
  K.css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`
  K.mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
  K.shade = (hex, f) => { const c = K.rgb(hex); return K.css(f < 0 ? K.mixc(c, [0, 0, 0], -f) : K.mixc(c, [255, 255, 255], f)) }

  // glow sprites are painted once and stamped: live canvas blur is what makes a game hitch
  const glows = new Map()
  K.glow = (hex, size = 64) => {
    const key = hex + size
    if (glows.has(key)) return glows.get(key)
    const c = document.createElement('canvas'); c.width = c.height = size
    const x = c.getContext('2d'), r = size / 2, g = x.createRadialGradient(r, r, 0, r, r, r), [R, G, B] = K.rgb(hex)
    g.addColorStop(0, `rgba(${R},${G},${B},1)`); g.addColorStop(0.35, `rgba(${R},${G},${B},.42)`); g.addColorStop(1, `rgba(${R},${G},${B},0)`)
    x.fillStyle = g; x.fillRect(0, 0, size, size); glows.set(key, c); return c
  }
  K.stamp = (ctx, hex, x, y, r, a = 1, add = true) => {
    const ga = ctx.globalAlpha, op = ctx.globalCompositeOperation
    ctx.globalAlpha = ga * clamp(a); if (add) ctx.globalCompositeOperation = 'lighter'
    ctx.drawImage(K.glow(hex, 128), x - r, y - r, r * 2, r * 2)
    ctx.globalAlpha = ga; ctx.globalCompositeOperation = op
  }
  K.canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0); if (draw) draw(c.getContext('2d'), c); return c }
  K.FONT = 'ui-rounded, "SF Pro Rounded", Nunito, "Segoe UI Variable Text", system-ui, sans-serif'      // words on a canvas; the same list is in the CSS
  // browsers from before 2023 (Safari 15, Firefox 111) cannot draw rounded boxes yet
  CanvasRenderingContext2D.prototype.roundRect ||= function (x, y, w, h, r) {
    const [a, b, c, d] = r.length ? r : [r, r, r, r], k = Math.min(1, w / (a + b || 1), h / (b + c || 1), w / (c + d || 1), h / (d + a || 1)), X = x + w, Y = y + h
    this.moveTo(x + a * k, y); this.arcTo(X, y, X, Y, b * k); this.arcTo(X, Y, x, Y, c * k); this.arcTo(x, Y, x, y, d * k); this.arcTo(x, y, X, y, a * k); this.closePath(); this.moveTo(x, y)
  }

  // ── sound: filtered noise for soil and stone, soft plucks for rewards ─────
  const A = (K.audio = { ctx: null, on: true, last: {} })
  let master, wet, noiseBuf
  A.unlock = () => { A.build(); if (A.ctx && A.ctx.state !== 'running') A.ctx.resume().catch(() => {}) }      // Safari also knows "interrupted"
  const awake = () => A.ctx && A.ctx.state === 'running'     // before the first press nothing is queued up
  // setting up sound takes about 80 ms, so it happens while the page loads and the first press only wakes it
  A.build = () => {
    if (A.ctx || K.quiet) return
    try { A.ctx = new AudioContext() } catch (_) { return }              // no sound on this computer: play on without it
    const ac = A.ctx
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; comp.connect(ac.destination)
    master = ac.createGain(); master.gain.value = A.on ? 0.8 : 0; master.connect(comp)
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate)
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    const len = ac.sampleRate * 1.5, ir = ac.createBuffer(2, len, ac.sampleRate)
    for (let c = 0; c < 2; c++) { const b = ir.getChannelData(c); let lp = 0; for (let i = 0; i < len; i++) { const e = Math.pow(1 - i / len, 3.2); lp += (Math.random() * 2 - 1 - lp) * lerp(0.6, 0.08, i / len); b[i] = lp * e } }
    const conv = ac.createConvolver(); conv.buffer = ir; wet = ac.createGain(); wet.gain.value = 0.55; wet.connect(conv); conv.connect(master)
    for (const l of A.loops) l.build()
  }
  A.setOn = (v) => { A.on = v; if (master) master.gain.setTargetAtTime(v ? 0.8 : 0, A.ctx.currentTime, 0.03) }
  A.limit = (name, ms) => { const n = performance.now(); if (n - (A.last[name] || -1e9) < ms) return false; A.last[name] = n; return true }
  const out = (g, pan, send) => {
    const ac = A.ctx, p = ac.createStereoPanner(); p.pan.value = clamp(pan || 0, -1, 1); g.connect(p); p.connect(master)
    if (send) { const s = ac.createGain(); s.gain.value = send; p.connect(s); s.connect(wet) }
  }
  // one hit of soil, sand, stone: a short burst of noise through a filter that slides down
  A.hit = ({ f = 900, f2, q = 1, g = 0.3, d = 0.08, a = 0.002, type = 'bandpass', pan = 0, send = 0, when = 0 } = {}) => {
    if (!awake()) return
    const ac = A.ctx, t = ac.currentTime + when, s = ac.createBufferSource(), fl = ac.createBiquadFilter(), v = ac.createGain()
    s.buffer = noiseBuf; s.playbackRate.value = K.rand(0.85, 1.15)
    fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f, t); if (f2) fl.frequency.exponentialRampToValueAtTime(Math.max(30, f2), t + d)
    v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(g, t + a); v.gain.exponentialRampToValueAtTime(0.0001, t + d)
    s.connect(fl); fl.connect(v); out(v, pan, send); s.start(t, Math.random() * 1.5, d + 0.05)
  }
  A.tone = ({ f = 440, f2, g = 0.2, d = 0.3, a = 0.004, type = 'sine', pan = 0, send = 0.25, when = 0 } = {}) => {
    if (!awake()) return
    const ac = A.ctx, t = ac.currentTime + when, o = ac.createOscillator(), v = ac.createGain()
    o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + d)
    v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(g, t + a); v.gain.exponentialRampToValueAtTime(0.0001, t + d)
    o.connect(v); out(v, pan, send); o.start(t); o.stop(t + d + 0.03)
  }
  const PENTA = [0, 2, 4, 7, 9]
  A.note = (n, base = 392) => base * Math.pow(2, (PENTA[((n % 5) + 5) % 5] + 12 * Math.floor(n / 5)) / 12)
  // a kalimba-like pluck; n walks up a scale that cannot sound wrong
  A.pluck = (n, o = {}) => { const f = A.note(n, o.base); A.tone({ f, g: 0.16, d: 0.5, ...o }); A.tone({ f: f * 3.01, g: 0.035, d: 0.12, ...o, g2: 0 }); A.hit({ f: 2600, q: 2, g: 0.05, d: 0.02, pan: o.pan, when: o.when }) }
  A.thud = (g = 0.5, f = 110, o = {}) => { A.tone({ f, f2: f * 0.42, g, d: 0.2, send: 0.1, ...o }); A.hit({ f: 420, f2: 120, q: 0.7, g: g * 0.7, d: 0.12, type: 'lowpass', ...o }) }
  A.loops = []
  // a sound that keeps running and follows what the hand does: set(volume, pitch)
  A.loop = ({ type = 'bandpass', q = 1, f = 600, tone = 0, wave = 'triangle' } = {}) => {
    const l = {
      build() {
        const ac = A.ctx; l.v = ac.createGain(); l.v.gain.value = 0; l.v.connect(master)
        if (tone) { l.o = ac.createOscillator(); l.o.type = wave; l.o.frequency.value = f; const tg = ac.createGain(); tg.gain.value = tone; l.o.connect(tg); tg.connect(l.v); l.o.start() }
        l.s = ac.createBufferSource(); l.s.buffer = noiseBuf; l.s.loop = true
        l.fl = ac.createBiquadFilter(); l.fl.type = type; l.fl.Q.value = q; l.fl.frequency.value = f
        l.s.connect(l.fl); l.fl.connect(l.v); l.s.start()
      },
      g: 0, f,
      set(g, fr) {
        if (!l.v) return
        const t = A.ctx.currentTime
        if (Math.abs(g - l.g) > 0.004 || (g === 0 && l.g !== 0)) { l.g = g; l.v.gain.setTargetAtTime(g, t, 0.05) }
        if (fr && Math.abs(fr - l.f) > l.f * 0.02) { l.f = fr; l.fl.frequency.setTargetAtTime(fr, t, 0.05); if (l.o) l.o.frequency.setTargetAtTime(fr * 0.25, t, 0.05) }
      },
    }
    A.loops.push(l); if (A.ctx) l.build(); return l
  }

  // ── light that spreads through open space and dies in solid ground ───────
  K.Light = class {
    constructor(w, h) { this.w = w; this.h = h; this.n = w * h; this.t = new Float32Array(this.n).fill(0.9); this.e = new Float32Array(this.n * 3); this.l = new Float32Array(this.n * 3); this.px = new Uint8Array(this.n * 4).fill(255) }
    clear() { this.e.fill(0) }
    add(x, y, r, g, b) { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= this.w || y >= this.h) return; const i = (y * this.w + x) * 3, e = this.e; if (r > e[i]) e[i] = r; if (g > e[i + 1]) e[i + 1] = g; if (b > e[i + 2]) e[i + 2] = b }
    run(passes = 2) {
      const { w, h, t, l } = this; l.set(this.e)
      const D = 1.36
      for (let p = 0; p < passes; p++) {
        for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
          const i = y * w + x, a = t[i], d = Math.pow(a, D), i3 = i * 3, L = i3 - 3, U = i3 - w * 3, UL = U - 3, UR = U + 3
          for (let c = 0; c < 3; c++) { let v = l[i3 + c], n = l[L + c] * a; if (n > v) v = n; n = l[U + c] * a; if (n > v) v = n; n = l[UL + c] * d; if (n > v) v = n; n = l[UR + c] * d; if (n > v) v = n; l[i3 + c] = v }
        }
        for (let y = h - 2; y > 0; y--) for (let x = w - 2; x > 0; x--) {
          const i = y * w + x, a = t[i], d = Math.pow(a, D), i3 = i * 3, R = i3 + 3, B = i3 + w * 3, BL = B - 3, BR = B + 3
          for (let c = 0; c < 3; c++) { let v = l[i3 + c], n = l[R + c] * a; if (n > v) v = n; n = l[B + c] * a; if (n > v) v = n; n = l[BL + c] * d; if (n > v) v = n; n = l[BR + c] * d; if (n > v) v = n; l[i3 + c] = v }
        }
      }
      // the outermost ring copies its neighbour, so no dark frame shows
      for (let c = 0; c < 3; c++) { for (let x = 0; x < w; x++) { l[x * 3 + c] = l[(w + x) * 3 + c]; l[((h - 1) * w + x) * 3 + c] = l[((h - 2) * w + x) * 3 + c] } for (let y = 0; y < h; y++) { l[y * w * 3 + c] = l[(y * w + 1) * 3 + c]; l[(y * w + w - 1) * 3 + c] = l[(y * w + w - 2) * 3 + c] } }
    }
    bytes(s = 255) { const { n, l, px } = this; for (let i = 0, j = 0, k = 0; i < n; i++, j += 3, k += 4) { px[k] = Math.min(255, l[j] * s); px[k + 1] = Math.min(255, l[j + 1] * s); px[k + 2] = Math.min(255, l[j + 2] * s) } return px }
  }

  // ── a full-screen shader fed by plain arrays ─────────────────────────────
  const FMT = { r8: ['R8', 'RED', 'UNSIGNED_BYTE'], rg8: ['RG8', 'RG', 'UNSIGNED_BYTE'], rgba8: ['RGBA8', 'RGBA', 'UNSIGNED_BYTE'], rgba16f: ['RGBA16F', 'RGBA', 'FLOAT'] }
  K.shader = (canvas, frag) => {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' })
    if (!gl) { const e = new Error('This demo needs WebGL 2, which this browser does not offer.'); K.fail(e.message); throw e }
    const mk = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.error(gl.getShaderInfoLog(s)); throw new Error('shader: ' + gl.getShaderInfoLog(s)) } return s }
    const p = gl.createProgram()
    gl.attachShader(p, mk(gl.VERTEX_SHADER, '#version 300 es\nin vec2 a;out vec2 v;void main(){v=vec2(a.x*.5+.5,.5-a.y*.5);gl_Position=vec4(a,0,1);}'))
    gl.attachShader(p, mk(gl.FRAGMENT_SHADER, '#version 300 es\nprecision highp float;precision highp sampler2D;in vec2 v;out vec4 O;\n' + K.LOD0 + K.GLSL + frag)); gl.linkProgram(p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p))
    gl.useProgram(p); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const a = gl.getAttribLocation(p, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0)
    const loc = {}, tex = {}; let units = 0
    const U = (n) => (n in loc ? loc[n] : (loc[n] = gl.getUniformLocation(p, n)))
    return {
      gl,
      texture(name, w, h, fmt, data, smooth = true) {
        const [i, f, ty] = FMT[fmt], unit = units++, t = gl.createTexture(), F = smooth ? gl.LINEAR : gl.NEAREST
        gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl[i], w, h, 0, gl[f], gl[ty], data)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, F); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, F)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
        gl.uniform1i(U(name), unit)
        tex[name] = (y0 = 0, y1 = h, d = data) => {       // upload only the rows that changed
          y0 = Math.max(0, y0 | 0); y1 = Math.min(h, Math.ceil(y1)); if (y1 <= y0) return
          gl.activeTexture(gl.TEXTURE0 + unit); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y0)
          gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y0, w, y1 - y0, gl[f], gl[ty], d); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0)
        }
        return tex[name]
      },
      draw(u) {
        for (const k in u) { const val = u[k], l = U(k); if (typeof val === 'number') gl.uniform1f(l, val); else if (val.length === 2) gl.uniform2fv(l, val); else if (val.length === 3) gl.uniform3fv(l, val); else if (val.length === 4) gl.uniform4fv(l, val); else gl.uniform4fv(l, val) }
        gl.viewport(0, 0, canvas.width, canvas.height); gl.drawArrays(gl.TRIANGLES, 0, 3)
      },
    }
  }
  // these pictures have no smaller copies, so ask for the full one by name: the same colours, and Windows (Direct3D) may then keep
  // loops and branches as they are instead of working out both sides everywhere
  K.LOD0 = '#define texture(s,p) textureLod(s,p,0.)\n'
  K.GLSL = `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+17.1;a*=.5;}return s;}
float cell(vec2 p){vec2 i=floor(p),f=fract(p);float d=1.;for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 g=vec2(x,y);vec2 o=vec2(h21(i+g),h21(i+g+7.7));d=min(d,length(g+o-f));}return d;}
`

  // ── the frame: loop, input, buttons, feel sliders ────────────────────────
  K.fail = (msg) => { const d = document.createElement('div'); d.className = 'k-fail'; d.textContent = msg; document.body.append(d) }
  K.LIST = [
    ['01-scoop', 'Scoop'], ['02-trickle', 'Trickle'], ['03-crackle', 'Crackle'], ['04-burrow', 'Burrow'], ['05-silt', 'Silt'],
    ['06-mole-train', 'Mole Train'], ['07-delta', 'Delta'], ['08-unearth', 'Unearth'], ['09-tiny-isle', 'Tiny Isle'], ['10-pocket-planet', 'Pocket Planet'],
  ]

  // ── trackpads and fingers ────────────────────────────────────────────────
  const root = document.documentElement
  // read, write or (with null) forget; a browser that keeps nothing throws, and the demo plays on
  const note = (k, v) => { try { return v ? localStorage.setItem(k, v) : v === null ? localStorage.removeItem(k) : localStorage.getItem(k) } catch (_) { return null } }
  // no browser says whether there is a trackpad, but a wheel turns in notches of 120 and fingers do not
  let fine = 0; const knowsPad = () => { note('pad', '1'); root.classList.add('k-pad') }
  K.feelPad = (e) => { if (e.wheelDeltaY % 120 && ++fine === 3) knowsPad() }
  // what a key hint turns into when there is no keyboard; the demos only list their keys
  const btn = (kind, v, text, say = text) => `<button class="k-b" data-${kind}="${v}" aria-label="${say}">${text.split(',')[0]}</button>`
  const steer = (codes, d) => `<div class="k-go" data-go role="group" aria-label="${d}">${codes.map((c) => `<b data-c="Key${c}">‹</b>`).join('')}</div>`
  const FINGER = {
    'A D': (d) => steer(['A', 'D'], d), 'W A S D': (d) => (d.startsWith('or ') ? '' : steer(['W', 'A', 'S', 'D'], d)), '1 to 6': () => '',
    Space: (d) => btn('key', 'Space', d), N: (d) => btn('key', 'KeyN', d), 'Hold T': (d) => btn('key', 'KeyT', d), 'F + mouse': (d) => btn('stay', 'KeyF', d),
    'Q E': (d) => btn('key', 'KeyQ', '↺', d + ' left') + btn('key', 'KeyE', '↻', d + ' right'), Scroll: () => btn('roll', -1, '+', 'closer') + btn('roll', 1, '−', 'further away'),
  }

  K.start = (demo) => {
    const g = (K.g = { w: innerWidth, h: innerHeight, foot: 0, dpr: 1, t: 0, frame: 0, demo, feel: {}, trauma: 0, sx: 0, sy: 0, stop: 0 })
    const STEP = demo.step || 1 / 120
    // canvases
    const under = demo.gl ? document.createElement('canvas') : null
    if (under) { under.className = 'k-gl'; document.body.append(under); g.glc = under }
    const cv = document.createElement('canvas'); cv.className = 'k-2d'; document.body.append(cv)
    const ctx = (g.ctx = cv.getContext('2d')); g.cv = cv
    const MAX = demo.maxDpr || 2, FINE = [1, 0.85, 0.7, 0.6, 0.5], keep = 'fine:' + demo.id      // how finely the picture is drawn, see watch()
    let level = 0; if (!K.auto) try { level = clamp(sessionStorage.getItem(keep) | 0, 0, FINE.length - 1) } catch (_) {}
    const size = () => {
      g.w = innerWidth; g.h = innerHeight; g.fine = FINE[level]; g.dpr = Math.min(devicePixelRatio || 1, MAX) * g.fine
      cv.width = Math.round(g.w * g.dpr); cv.height = Math.round(g.h * g.dpr)
      if (under) { const s = demo.glScale || 1; under.width = Math.round(g.w * g.dpr * s); under.height = Math.round(g.h * g.dpr * s) }
      if (demo.resize && g.ready) demo.resize(g)
    }
    addEventListener('resize', size); size()

    // input
    const p = (g.p = { x: g.w / 2, y: g.h / 2, l: false, r: false, lp: false, rp: false, lr: false, rr: false, vx: 0, vy: 0, wheel: 0, dx: 0, dy: 0 })
    const keys = (g.keys = new Set()); g.pressed = new Set()
    let alt = false, held = false, usedRight = () => {}, useTouch = () => {}
    g.right = () => 'the right mouse button'                     // how to say it to this visitor
    const touch = { on: false, id: null, soon: null, right: false, roll: 0 }, late = { l: false, r: false }
    g.key = (...c) => c.some((k) => keys.has(k)); g.hit = (...c) => c.some((k) => g.pressed.has(k))
    const press = (b) => { late[b] = false; if (b === 'l') { if (!p.l) p.lp = true; p.l = true } else { if (!p.r) p.rp = true; p.r = true } }
    const release = (b) => {
      if (p[b + 'p']) { late[b] = true; return }                 // a tap can be over before the demo has seen it: let go one step later
      if (b === 'l') { if (p.l) p.lr = true; p.l = false } else { if (p.r) p.rr = true; p.r = false }
    }
    // comes once the last button or the finger is up
    const letGo = () => { if (touch.soon) { touch.soon.up = true; return } release('l'); release('r'); held = alt = false }
    if (!K.auto) {
      const at = (e) => { p.dx += e.clientX - p.x; p.dy += e.clientY - p.y; p.x = e.clientX; p.y = e.clientY }
      cv.addEventListener('pointerdown', (e) => {
        A.unlock(); e.preventDefault()
        if (e.pointerType === 'touch') {                         // one finger is the left button, or the right one after the switch
          useTouch(); root.classList.add('k-in'); if (touch.id !== null) return
          // a finger lands anywhere without travelling there, so the demo sees it arrive first and press a moment later
          touch.id = e.pointerId; at(e); p.dx = p.dy = 0; touch.soon = { b: touch.right ? 'r' : 'l', t: g.t + 0.04, up: false }; return
        }
        document.activeElement?.blur()                           // Firefox leaves the focus on a slider, and the keys with it
        useTouch(false); at(e); try { cv.setPointerCapture(e.pointerId) } catch (_) {}
        alt = e.button === 0 && (e.shiftKey || e.ctrlKey)        // Shift + left = right button, for trackpads
        press(e.button === 2 || alt ? 'r' : 'l'); held = true; usedRight(e.button === 2 || alt)
      })
      // while one button is down the browser reports the other one only as a move, so read which are down
      addEventListener('pointermove', (e) => {
        if (e.pointerType === 'touch') { if (e.pointerId === touch.id) at(e); return }
        at(e); if (!held || alt || e.pointerType !== 'mouse') return
        e.buttons & 1 ? press('l') : release('l'); e.buttons & 2 ? press('r') : release('r')
      })
      const up = (e) => {
        if (e.pointerType !== 'touch') { if (e.type === 'pointerup') at(e); letGo(); return }
        A.unlock(); if (e.pointerId === touch.id) { touch.id = null; letGo() }        // with a finger, browsers allow sound only from here on
      }
      addEventListener('pointerup', up); addEventListener('pointercancel', up)
      addEventListener('contextmenu', (e) => e.preventDefault())
      cv.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false })        // no magnifier, no double-tap zoom
      addEventListener('gesturestart', (e) => e.preventDefault())
      cv.addEventListener('wheel', (e) => { const unit = e.deltaMode === 1 ? 33 : 1; p.wheel += e.deltaY * unit; e.preventDefault() }, { passive: false })      // Firefox counts lines, 3 a notch
      addEventListener('wheel', K.feelPad, { passive: true })
      addEventListener('keydown', (e) => {
        if (e.key === 'Shift' && held && p.l && !p.r) { alt = true; release('l'); press('r'); usedRight(true) }      // Shift a moment after the press still counts
        if (e.metaKey || e.ctrlKey || e.target.tagName === 'INPUT') return
        A.unlock(); if (!e.repeat) { keys.add(e.code); g.pressed.add(e.code) }
        if (e.code === 'KeyM') toggleSound(); if (e.code === 'Tab') { panel.toggleAttribute('hidden'); e.preventDefault() }
        if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault()
      })
      addEventListener('keyup', (e) => keys.delete(e.code))
      addEventListener('blur', () => { keys.clear(); touch.id = null; touch.roll = 0; document.querySelectorAll('.k-hand .on:not([data-hand])').forEach((b) => b.classList.remove('on')); letGo() })
    }

    // game feel helpers
    g.shake = (v) => { g.trauma = Math.min(1, g.trauma + v * (g.feel.shake ?? 1)) }
    g.freeze = (ms) => { g.stop = Math.max(g.stop, ms / 1000) }     // hit-stop: the world holds its breath

    // feel sliders
    const defs = demo.feel || []
    const store = 'feel:' + demo.id
    let saved = {}; try { saved = JSON.parse(localStorage.getItem(store) || '{}') } catch (_) {}
    for (const f of defs) g.feel[f.key] = K.auto ? f.value : saved[f.key] ?? f.value

    // the frame around the demo
    let panel = document.createElement('div'), toggleSound = () => {}, reset = () => {}
    if (!K.auto) {
      const i = K.LIST.findIndex((d) => d[0] === demo.id), prev = K.LIST[(i + 9) % 10], next = K.LIST[(i + 1) % 10]
      const top = document.createElement('header'); top.className = 'k-top'
      top.innerHTML = `<a class="k-b" href="index.html" aria-label="All ten demos">All demos</a>
        <div class="k-title"><b>${demo.title}</b><span>${demo.line}</span></div>
        <nav><button class="k-b" data-a="sound" aria-label="Sound on or off"></button><button class="k-b" data-a="feel">Feel</button><button class="k-b" data-a="reset">Start over</button>
        <a class="k-b k-ar" href="${prev[0]}.html" title="${prev[1]}" aria-label="Previous demo: ${prev[1]}">‹</a><a class="k-b k-ar" href="${next[0]}.html" title="${next[1]}" aria-label="Next demo: ${next[1]}">›</a></nav>`
      document.body.append(top)
      const vote = document.createElement('script'); vote.src = 'vote.js'; document.head.append(vote)      // the stars in this bar
      // key hints; the ones with a right button also carry the way without one, shown to whoever needs it
      const bar = document.createElement('footer'), RIGHT = /right/i, rh = demo.keys.find(([k]) => RIGHT.test(k)), lh = rh && demo.keys.find(([k]) => /left|click|drag/i.test(k) && !RIGHT.test(k)); bar.className = 'k-keys'
      bar.innerHTML = '<div class="k-hints">' + demo.keys.map((h) => { const [k, d] = h; return `<span${h === rh || h === lh || FINGER[k] ? ' class="k-had"' : ''}><kbd>${k}</kbd>${h === rh ? `<i>or <kbd>Shift + ${/hold|click/i.exec(k)?.[0].toLowerCase() || 'mouse'}</kbd></i>` : ''}${d}</span>` }).join('') + '</div>'
      document.body.append(bar); if (note('pad')) knowsPad()
      if (rh) g.right = () => (touch.on ? `the “${rh[1]}” button` : root.classList.contains('k-pad') ? 'the right mouse button or Shift + mouse' : 'the right mouse button')
      let first = note('right') ? Infinity : 0                     // a while of play without the right button: maybe there is none
      usedRight = (yes) => { if (yes) { first = Infinity; note('right', '1') } else if (!first) first = g.t || 0.01; else if (rh && g.t - first > 20) { first = Infinity; root.classList.add('k-pad') } }
      // the same hints as buttons under two thumbs
      let hand = null; const room = () => (g.foot = touch.on ? hand.offsetHeight + 8 : 0)      // demos keep what they draw at the bottom above it
      useTouch = (on = true) => {                                    // a laptop can have both: the hand used last counts
        if (touch.on === on) return
        touch.on = on; if (!hand) buildHand(); root.classList.toggle('k-touch', on)
        bar.querySelectorAll('.k-hints > span > kbd').forEach((k, i) => { const t = demo.keys[i][0]; k.textContent = on ? t.replace('Click', 'Tap').replace('the mouse', 'a finger down') : t })
        room(); size()
      }
      const buildHand = () => {
        hand = document.createElement('div'); const keysHTML = demo.keys.map(([k, d]) => (FINGER[k] && !/^[AW] /.test(k) ? FINGER[k](d) : '')).join(''), go = demo.keys.map(([k, d]) => (/^[AW] /.test(k) ? FINGER[k](d) : '')).join('')
        hand.className = 'k-hand'; hand.innerHTML = go + (keysHTML && `<div class="k-more">${keysHTML}</div>`) + (rh ? `<div class="k-tool${go || keysHTML ? ' k-tall' : ''}">${btn('hand', 'l', lh[1])}${btn('hand', 'r', rh[1])}</div>` : '')
        bar.append(hand); hand.querySelector('[data-hand]')?.classList.add('on')
        const lean = (el, e) => { const r = el.getBoundingClientRect(), x = e ? (e.clientX - r.x) / r.width * 2 - 1 : 0, y = e ? (e.clientY - r.y) / r.height * 2 - 1 : 0, to = { KeyA: -x, KeyD: x, KeyW: -y, KeyS: y }; for (const b of el.children) { const c = b.dataset.c, yes = to[c] > (el.children.length > 2 ? 0.26 : 0.05); if (yes) keys.add(c); else keys.delete(c); b.classList.toggle('on', yes) } }
        hand.addEventListener('pointerdown', (e) => {
          const el = e.target.closest('[data-go],button'); if (!el) return
          e.preventDefault(); try { el.setPointerCapture(e.pointerId) } catch (_) {}
          const { key, stay, roll, hand: h } = el.dataset
          if ('go' in el.dataset) lean(el, e)
          else if (key) { keys.add(key); g.pressed.add(key); el.classList.add('on') }
          else if (stay) { if (el.classList.toggle('on')) keys.add(stay); else keys.delete(stay) }
          else if (roll) { touch.roll = +roll; el.classList.add('on') }
          else if (h) { touch.right = h === 'r'; for (const b of el.parentNode.children) b.classList.toggle('on', b === el) }
        })
        hand.addEventListener('pointermove', (e) => { const el = e.target.closest('[data-go]'); if (el && el.hasPointerCapture(e.pointerId)) lean(el, e) })
        const off = (e) => { const el = e.target.closest('[data-go],button'); if (!el) return; if ('go' in el.dataset) lean(el); else if (el.dataset.key || el.dataset.roll) { keys.delete(el.dataset.key); touch.roll = 0; el.classList.remove('on') } }
        hand.addEventListener('pointerup', off); hand.addEventListener('pointercancel', off); addEventListener('resize', room)
      }
      if (matchMedia('(hover: none) and (pointer: coarse)').matches) useTouch()
      panel.className = 'k-feel'; panel.hidden = true
      panel.innerHTML = defs.map((f) => `<label><span>${f.label}</span><output></output><input type="range" min="${f.min}" max="${f.max}" step="${f.step || 0.01}" data-k="${f.key}"></label>`).join('') + '<button class="k-b" data-a="defaults">Back to normal</button>'
      document.body.append(panel)
      const paint = () => panel.querySelectorAll('input').forEach((el) => { const f = defs.find((d) => d.key === el.dataset.k); el.value = g.feel[f.key]; el.previousElementSibling.textContent = Math.round((g.feel[f.key] / f.value) * 100) + '%' })
      panel.addEventListener('input', (e) => { g.feel[e.target.dataset.k] = +e.target.value; paint(); note(store, JSON.stringify(g.feel)); demo.onFeel && demo.onFeel(g) })
      const snd = top.querySelector('[data-a=sound]')
      A.on = note('sound') !== 'off'; const label = () => (snd.textContent = A.on ? 'Sound on' : 'Sound off'); label()
      toggleSound = () => { A.setOn(!A.on); note('sound', A.on ? 'on' : 'off'); label(); A.unlock() }
      reset = () => location.reload()
      document.addEventListener('click', (e) => {
        const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return
        if (a === 'sound') toggleSound(); if (a === 'feel') panel.hidden = !panel.hidden; if (a === 'reset') reset()
        if (a === 'defaults') { for (const f of defs) g.feel[f.key] = f.value; note(store, null); paint(); demo.onFeel && demo.onFeel(g) }
        e.target.blur()
      })
      paint()
    } else document.documentElement.classList.add('k-auto')
    g.say = (html) => {                                             // one calm line when something worth noticing happens
      if (K.auto) return
      let n = document.querySelector('.k-say'); if (!n) { n = document.createElement('div'); n.className = 'k-say'; n.setAttribute('role', 'status'); document.body.append(n) }
      n.textContent = html; n.classList.remove('on'); void n.offsetWidth; n.classList.add('on')
    }

    // the bot: plays the demo for previews and tests, through the same inputs a hand uses
    const wait = (ms) => new Promise((r) => { const end = g.t + ms / 1000; waits.push({ end, r }) }), waits = []
    const bot = {
      wait, g,
      async to(x, y, ms = 400) { const sx = p.x, sy = p.y, tx = x * g.w, ty = y * g.h, n = Math.max(1, Math.round(ms / 16)); for (let i = 1; i <= n; i++) { const e = K.smooth(0, 1, i / n), nx = lerp(sx, tx, e), ny = lerp(sy, ty, e); p.dx += nx - p.x; p.dy += ny - p.y; p.x = nx; p.y = ny; await wait(16) } },
      down: (b = 'l') => press(b), up: (b = 'l') => release(b),
      async click(x, y, b = 'l', hold = 60) { await bot.to(x, y, 220); press(b); await wait(hold); release(b); await wait(60) },
      key: (c) => { keys.add(c); g.pressed.add(c) }, unkey: (c) => keys.delete(c),
    }
    g.bot = bot
    g.play = async (loop) => { do { await demo.bot(bot, g) } while (loop) }

    try { demo.init(g) } catch (e) { if (!document.querySelector('.k-fail')) K.fail('This demo could not start here. It needs WebGL 2, the 3D graphics of the browser. Another browser may have it.'); throw e }
    A.build(); g.ready = true; if (demo.resize) demo.resize(g)
    if (K.auto && demo.bot) g.play(true)
    document.documentElement.classList.add('k-on')

    // Slow computers: when frames stay slow for seconds, the picture is drawn a little coarser. In steps, never back up, and
    // no further once a step brought nothing. Before the first step the picture rests for nine frames: if frames come
    // no quicker then, the screen itself is that slow (30 a second on some cables and battery savers) or the sums of the game
    // are, and a coarser picture would help nobody. A computer that keeps 45 frames a second never gets as far as that.
    const slow = { from: performance.now() + 5000, sum: 0, n: 0, js: 0, bad: 0, rest: 0, tries: 0, pace: 0, was: 0, far: false, fresh: false, vain: 0, done: false }
    const coarser = (now) => {
      const s = slow, tall = g.h * g.dpr / g.fine, to = level
      while (level < to + (s.far ? 2 : 1) && level + 1 < FINE.length && tall * FINE[level + 1] >= 480) level++
      if (level === to) { s.done = true; return }
      s.fresh = true; s.from = now + 1000; size(); if (!K.auto) try { sessionStorage.setItem(keep, level) } catch (_) {}
    }
    const watch = (ms, now) => {                      // true: do not draw this frame
      const s = slow; if (s.done) return false
      if (s.rest) { if (--s.rest < 4) s.pace = Math.min(s.pace, ms); if (!s.rest) { if (s.pace < s.was * 0.7) coarser(now); else s.from = now + 20000 } return s.rest > 0 }
      if (ms > 250) s.from = Math.max(s.from, now + 1000)                  // a hiccup, or back from another tab: start counting afresh
      if (now < s.from) { s.sum = s.n = s.js = s.bad = 0; return false }
      s.sum += Math.min(ms, 60); s.n++; if (s.sum < 1500) return false
      const avg = s.sum / s.n, own = s.js / s.n / avg; s.sum = s.n = s.js = 0         // own: how much of a frame is this page's own work
      if (avg < Math.max(level && s.pace ? 19 : 22, s.pace * 1.15)) { s.bad = s.vain = 0; s.fresh = false; return false }
      if (++s.bad < 2) return false
      s.bad = 0; s.vain = s.fresh && avg > s.was * 0.94 ? s.vain + 1 : 0
      if (s.vain > 1 || (s.vain && own > 0.6)) { s.done = true; return false }        // that brought nothing: leave it there
      s.was = avg; s.far = avg > (own < 0.5 ? 30 : 40); if (level) { coarser(now); return false }
      if (++s.tries > 3) { s.done = true; return false }
      s.pace = 1e9; s.rest = 9; return true
    }
    addEventListener('resize', () => { if (slow.rest) slow.rest = slow.pace = 0 })          // a new window size needs a new picture at once

    let last = performance.now(), acc = 0, beat = 2, carry = 0
    const tick = (now) => {
      requestAnimationFrame(tick)
      const rest = watch(now - last, now), began = performance.now()
      let dt = Math.min((now - last) / 1000, 0.1); last = now
      g.rdt = dt; g.frame++
      // The screen beats evenly, its time stamps do not: they are off by up to 2 ms, and 60 Hz is really 59.94. Taken as they are,
      // a picture gets no step and the next one two. So every picture gets the usual share, and the rest is carried over.
      const raw = dt / STEP * 2, usual = Math.round(beat += clamp(raw - beat, -2, 2) * 0.1), share = Math.abs((carry += raw) - usual) < 1.4 ? usual : Math.round(carry)
      carry -= share; dt = share * STEP / 2
      if (g.stop > 0) { const s = Math.min(g.stop, dt); g.stop -= s; dt -= s }
      acc += dt
      const inv = 1 / Math.max(g.rdt, 0.001), k = 1 - Math.pow(0.65, g.rdt * 120)      // how fast the hand moves, the same on every screen
      p.vx = lerp(p.vx, p.dx * inv, k); p.vy = lerp(p.vy, p.dy * inv, k); p.dx = p.dy = 0
      let n = 0
      while (acc >= STEP - 1e-9 && n++ < 14) {
        acc -= STEP; g.t += STEP
        for (let i = waits.length - 1; i >= 0; i--) if (g.t >= waits[i].end) waits.splice(i, 1)[0].r()
        if (touch.soon && g.t >= touch.soon.t) { const s = touch.soon; touch.soon = null; press(s.b); if (s.up) letGo() } p.wheel += touch.roll * STEP * 700
        demo.update(STEP, g)
        p.lp = p.rp = p.lr = p.rr = false; p.wheel = 0; g.pressed.clear(); if (late.l) { late.l = false; release('l') } if (late.r) { late.r = false; release('r') }
        // too slow to keep up: the world runs slower for a while, instead of every picture coming later than the last
        if (performance.now() - began > 24) { acc %= STEP; break }
      }
      if (n >= 14) acc = 0
      g.trauma = Math.max(0, g.trauma - g.rdt * 1.7)
      const s = g.trauma * g.trauma, T = now / 1000 * 26
      g.sx = K.noise(T, 1.3) * 26 * s; g.sy = K.noise(9.7, T) * 26 * s
      if (rest) return
      ctx.setTransform(g.dpr, 0, 0, g.dpr, 0, 0)
      demo.render(ctx, g); slow.js += performance.now() - began
    }
    requestAnimationFrame(tick)
    return g
  }
})()
