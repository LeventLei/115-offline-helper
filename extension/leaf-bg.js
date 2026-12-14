(() => {
  'use strict'

  const PALETTES = {
    light: {
      d: [0.52, 0.68, 0.5],
      m: [0.76, 0.87, 0.66],
      l: [1.0, 0.97, 0.84],
      ground: [0.68, 0.8, 0.6],
    },
    dark: {
      d: [0.05, 0.08, 0.06],
      m: [0.11, 0.18, 0.12],
      l: [0.3, 0.37, 0.22],
      ground: [0.07, 0.11, 0.08],
    },
  }

  const SEGS = 4
  const DENSITY = 20000
  const FRAME_MS = 33

  const COMMON = `
uniform float t, aspect;
float hash(vec2 p){ p = fract(p*vec2(127.13, 311.71)); p += dot(p, p+37.19); return fract(p.x*p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);
}
vec2 noise2(vec2 p){ return vec2(noise(p), noise(p+vec2(19.3, 7.7))) - 0.5; }
float fbm(vec2 p){
  float s = 0., a = 0.5;
  mat2 r = mat2(0.8, -0.6, 0.6, 0.8);
  for (int i = 0; i < 4; i++) { s += a*noise(p); p = r*p*2.03 + 11.7; a *= 0.5; }
  return s/0.9375;
}
const vec2 WDIR = vec2(0.94, 0.34);
float gust(vec2 p){
  float al = dot(p, WDIR), ac = dot(p, vec2(-WDIR.y, WDIR.x));
  float g = noise(vec2(al*1.7 - t*0.36, ac*0.8 + t*0.03))*0.7 + noise(vec2(al*4.1 - t*0.9, ac*2.2) + 23.0)*0.3;
  float calm = 0.82 + 0.18*sin(t*0.17 + 1.1*sin(t*0.06));
  return smoothstep(0.22, 0.86, g)*calm;
}
vec2 drift(vec2 p, float seed){
  float ph = noise(p*0.8 + seed*5.0)*4.0;
  float sw = sin(t*0.7 + ph) + 0.5*sin(t*1.5 + ph*1.6 + seed) + 0.25*sin(t*2.4 + ph*2.2);
  vec2 fl = noise2(p*3.6 + vec2(t*0.4, -t*0.3) + seed*9.0) + 0.5*noise2(p*8.5 - vec2(t*0.65, t*0.5) + seed*15.0);
  return (vec2(1.0, 0.4)*sw*0.014 + fl*0.022)*(0.55 + 0.45*gust(p + seed));
}
float lightAt(vec2 p){
  vec2 q1 = p + drift(p, 0.0);
  vec2 q2 = p + drift(p, 1.0);
  float a = smoothstep(0.45, 0.55, fbm(q1*vec2(2.6, 3.1) + 3.0));
  float b = smoothstep(0.4, 0.52, fbm(q2*vec2(5.2, 4.4) - 7.0));
  float c = smoothstep(0.35, 0.7, fbm(p*0.9 + vec2(t*0.01, 0.0)));
  return clamp(a*(0.35 + 0.65*b) + 0.18*c*b, 0.0, 1.0);
}
vec3 shade(float L, vec3 d, vec3 m, vec3 l){
  return L < 0.5 ? mix(d, m, L*2.0) : mix(m, l, L*2.0 - 1.0);
}`

  const GROUND_VERT = `#version 300 es
in vec2 a_pos; out vec2 v_uv;
void main(){ v_uv = vec2(a_pos.x*0.5 + 0.5, 0.5 - a_pos.y*0.5); gl_Position = vec4(a_pos, 0.0, 1.0); }`

  const GROUND_FRAG = `#version 300 es
precision highp float;
in vec2 v_uv; out vec4 o;
uniform vec3 u_d, u_m, u_l, u_g;
${COMMON}
void main(){
  vec2 p = vec2(v_uv.x*aspect, v_uv.y);
  float L = lightAt(p);
  vec3 c = mix(u_g*0.92, shade(L, u_d, u_m, u_l), 0.55);
  o = vec4(c, 1.0);
}`

  const BLADE_VERT = `#version 300 es
precision highp float;
in vec2 a_sv; in vec2 a_root; in vec4 a_r;
uniform vec3 u_d, u_m, u_l;
out vec3 v_col; out float v_side;
${COMMON}
void main(){
  float s = a_sv.x;
  float len = mix(0.02, 0.04, a_r.x);
  float wid = mix(0.0026, 0.0048, a_r.y);
  float ang = (a_r.z - 0.5)*1.0;
  vec2 dir = vec2(sin(ang), -cos(ang));
  vec2 nrm = vec2(-dir.y, dir.x);
  float g = gust(a_root);
  float flick = sin(t*(2.0 + a_r.w*1.8) + a_r.w*6.2832 + a_root.x*9.0);
  vec2 eddy = noise2(a_root*14.0 - WDIR*t*2.2);
  vec2 bend = (WDIR*(0.25 + 1.1*g) + eddy*0.4)*(0.75 + 0.25*flick);
  vec2 pos = a_root + dir*len*s + bend*len*s*s + nrm*wid*(1.0 - s*0.92)*a_sv.y;
  float L = lightAt(a_root + bend*len*0.5);
  vec3 c = shade(L, u_d, u_m, u_l);
  c *= (0.88 + 0.24*a_r.y)*mix(0.82, 1.04, s);
  v_col = c;
  v_side = a_sv.y;
  gl_Position = vec4(pos.x/aspect*2.0 - 1.0, 1.0 - pos.y*2.0, 0.0, 1.0);
}`

  const BLADE_FRAG = `#version 300 es
precision highp float;
in vec3 v_col; in float v_side; out vec4 o;
void main(){
  float a = 1.0 - smoothstep(0.55, 1.0, abs(v_side));
  o = vec4(v_col*a*0.9, a*0.9);
}`

  function compile(gl, type, src) {
    const sh = gl.createShader(type)
    gl.shaderSource(sh, src)
    gl.compileShader(sh)
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) || 'shader')
    return sh
  }

  function program(gl, vs, fs) {
    const p = gl.createProgram()
    gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs))
    gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs))
    gl.linkProgram(p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'link')
    return p
  }

  function rng(seed) {
    return () => {
      seed = (seed + 0x6d2b79f5) | 0
      let x = Math.imul(seed ^ (seed >>> 15), 1 | seed)
      x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296
    }
  }

  function makeBlades(aspect) {
    const rand = rng(115)
    const count = Math.round(DENSITY * aspect)
    const list = []
    for (let i = 0; i < count; i++) {
      list.push([
        -0.03 + rand() * (aspect + 0.06),
        -0.01 + rand() * 1.06,
        rand(), rand(), rand(), rand(),
      ])
    }
    list.sort((a, b) => a[1] - b[1])
    const roots = new Float32Array(count * 2)
    const rnd = new Float32Array(count * 4)
    list.forEach((b, i) => {
      roots.set(b.slice(0, 2), i * 2)
      rnd.set(b.slice(2), i * 4)
    })
    return { roots, rnd, count }
  }

  function start() {
    const body = document.body
    if (!body || document.getElementById('leaf-bg')) return
    const canvas = document.createElement('canvas')
    canvas.id = 'leaf-bg'
    canvas.setAttribute('aria-hidden', 'true')
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: true, preserveDrawingBuffer: false, powerPreference: 'low-power' })
    if (!gl) return

    let ground, blades
    try {
      ground = program(gl, GROUND_VERT, GROUND_FRAG)
      blades = program(gl, BLADE_VERT, BLADE_FRAG)
    } catch {
      return
    }

    body.prepend(canvas)
    body.classList.add('leaf-bg')

    const quadVao = gl.createVertexArray()
    gl.bindVertexArray(quadVao)
    const quadBuf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    const posLoc = gl.getAttribLocation(ground, 'a_pos')
    gl.enableVertexAttribArray(posLoc)
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0)

    const strip = []
    for (let i = 0; i <= SEGS; i++) {
      const s = i / SEGS
      strip.push(s, -1, s, 1)
    }
    const bladeVao = gl.createVertexArray()
    let bladeCount = 0
    let builtAspect = 0

    function buildBlades(aspect) {
      const data = makeBlades(aspect)
      bladeCount = data.count
      builtAspect = aspect
      gl.bindVertexArray(bladeVao)
      const bind = (name, arr, size, divisor) => {
        const loc = gl.getAttribLocation(blades, name)
        const buf = gl.createBuffer()
        gl.bindBuffer(gl.ARRAY_BUFFER, buf)
        gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW)
        gl.enableVertexAttribArray(loc)
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0)
        gl.vertexAttribDivisor(loc, divisor)
      }
      bind('a_sv', new Float32Array(strip), 2, 0)
      bind('a_root', data.roots, 2, 1)
      bind('a_r', data.rnd, 4, 1)
    }

    const uni = (p, names) => Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(p, n)]))
    const gU = uni(ground, ['t', 'aspect', 'u_d', 'u_m', 'u_l', 'u_g'])
    const bU = uni(blades, ['t', 'aspect', 'u_d', 'u_m', 'u_l'])

    const reduced = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null
    let palette = PALETTES.light
    let raf = 0
    let last = 0
    let lost = false
    const t0 = performance.now()

    function syncTheme() {
      palette = body.classList.contains('dark-theme') ? PALETTES.dark : PALETTES.light
    }

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const w = Math.max(1, Math.round(canvas.clientWidth * dpr))
      const h = Math.max(1, Math.round(canvas.clientHeight * dpr))
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
      }
      const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight)
      if (Math.abs(aspect - builtAspect) > 0.01) buildBlades(aspect)
      return aspect
    }

    function draw(t) {
      if (lost) return
      const aspect = resize()
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.disable(gl.BLEND)
      gl.useProgram(ground)
      gl.uniform1f(gU.t, t)
      gl.uniform1f(gU.aspect, aspect)
      gl.uniform3fv(gU.u_d, palette.d)
      gl.uniform3fv(gU.u_m, palette.m)
      gl.uniform3fv(gU.u_l, palette.l)
      gl.uniform3fv(gU.u_g, palette.ground)
      gl.bindVertexArray(quadVao)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)

      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      gl.useProgram(blades)
      gl.uniform1f(bU.t, t)
      gl.uniform1f(bU.aspect, aspect)
      gl.uniform3fv(bU.u_d, palette.d)
      gl.uniform3fv(bU.u_m, palette.m)
      gl.uniform3fv(bU.u_l, palette.l)
      gl.bindVertexArray(bladeVao)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (SEGS + 1) * 2, bladeCount)
    }

    const isStill = () => Boolean(reduced && reduced.matches)
    const now = () => (isStill() ? 12 : (performance.now() - t0) / 1000 + 8)

    function loop(ts) {
      raf = 0
      if (document.hidden || lost) return
      if (ts - last >= FRAME_MS) {
        last = ts
        draw(now())
      }
      raf = requestAnimationFrame(loop)
    }

    function run() {
      if (raf || lost) return
      if (isStill()) {
        draw(12)
        return
      }
      raf = requestAnimationFrame(loop)
    }

    function stop() {
      if (raf) cancelAnimationFrame(raf)
      raf = 0
    }

    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault()
      lost = true
      stop()
      body.classList.remove('leaf-bg')
    })

    new MutationObserver(() => {
      syncTheme()
      if (!raf) draw(now())
    }).observe(body, { attributes: true, attributeFilter: ['class'] })

    document.addEventListener('visibilitychange', () => (document.hidden ? stop() : run()))
    window.addEventListener('resize', () => {
      if (!raf) draw(now())
    })
    if (reduced && reduced.addEventListener) reduced.addEventListener('change', () => { stop(); run() })

    syncTheme()
    run()
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true })
  else start()
})()
