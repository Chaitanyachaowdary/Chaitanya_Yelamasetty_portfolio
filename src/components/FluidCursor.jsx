// src/components/FluidCursor.jsx
// Liquid ink that follows the mouse in the background (idea from aaabadcode.com):
// a small WebGL fluid simulation. Moving the cursor pushes coloured ink that
// swirls and then fades away.
//
// The solver follows the well-known approach of Pavel Dobryakov's
// WebGL-Fluid-Simulation (MIT licence): advection, curl and vorticity,
// divergence, pressure (Jacobi) and gradient subtraction. Written here from
// scratch in WebGL2, with no package.
//
// - Decoration only: aria-hidden, pointer-events none, behind all content.
// - Off on touch screens (no hover pointer), under reduced motion, and when
//   the browser has no WebGL2 or float render targets (nothing is drawn).
// - The loop sleeps once the ink has faded, and while the tab is hidden.
import React, { useEffect, useRef } from 'react';
import { useReducedMotion } from 'framer-motion';

const SIM_RES = 128;
const DYE_RES = 1024;
const PRESSURE_ITERATIONS = 20;
const PRESSURE = 0.8;
const CURL = 28;
const VELOCITY_DISSIPATION = 0.25;
const DENSITY_DISSIPATION = 2.4;
const SPLAT_RADIUS = 0.16; // percent of the screen
const SPLAT_FORCE = 6000;
const IDLE_MS = 7000; // ink is gone by then, so the loop stops

const VERT = `#version 300 es
precision highp float;
in vec2 aPosition;
out vec2 vUv, vL, vR, vT, vB;
uniform vec2 texelSize;
void main () {
  vUv = aPosition * 0.5 + 0.5;
  vL = vUv - vec2(texelSize.x, 0.0);
  vR = vUv + vec2(texelSize.x, 0.0);
  vT = vUv + vec2(0.0, texelSize.y);
  vB = vUv - vec2(0.0, texelSize.y);
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`;

const HEAD = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 vUv, vL, vR, vT, vB;
out vec4 fragColor;
`;

const FRAG = {
  clear: `${HEAD}
uniform sampler2D uTexture; uniform float value;
void main () { fragColor = value * texture(uTexture, vUv); }`,

  splat: `${HEAD}
uniform sampler2D uTarget; uniform float aspectRatio; uniform vec3 color; uniform vec2 point; uniform float radius;
void main () {
  vec2 p = vUv - point; p.x *= aspectRatio;
  vec3 s = exp(-dot(p, p) / radius) * color;
  fragColor = vec4(texture(uTarget, vUv).xyz + s, 1.0);
}`,

  advection: `${HEAD}
uniform sampler2D uVelocity, uSource; uniform vec2 simTexel; uniform float dt, dissipation;
void main () {
  vec2 coord = vUv - dt * texture(uVelocity, vUv).xy * simTexel;
  fragColor = texture(uSource, coord) / (1.0 + dissipation * dt);
}`,

  divergence: `${HEAD}
uniform sampler2D uVelocity;
void main () {
  float L = texture(uVelocity, vL).x, R = texture(uVelocity, vR).x;
  float T = texture(uVelocity, vT).y, B = texture(uVelocity, vB).y;
  vec2 C = texture(uVelocity, vUv).xy;
  if (vL.x < 0.0) L = -C.x;
  if (vR.x > 1.0) R = -C.x;
  if (vT.y > 1.0) T = -C.y;
  if (vB.y < 0.0) B = -C.y;
  fragColor = vec4(0.5 * (R - L + T - B), 0.0, 0.0, 1.0);
}`,

  curl: `${HEAD}
uniform sampler2D uVelocity;
void main () {
  float L = texture(uVelocity, vL).y, R = texture(uVelocity, vR).y;
  float T = texture(uVelocity, vT).x, B = texture(uVelocity, vB).x;
  fragColor = vec4(0.5 * (R - L - T + B), 0.0, 0.0, 1.0);
}`,

  vorticity: `${HEAD}
uniform sampler2D uVelocity, uCurl; uniform float curl, dt;
void main () {
  float L = texture(uCurl, vL).x, R = texture(uCurl, vR).x;
  float T = texture(uCurl, vT).x, B = texture(uCurl, vB).x;
  float C = texture(uCurl, vUv).x;
  vec2 force = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
  force /= length(force) + 0.0001;
  force *= curl * C; force.y *= -1.0;
  vec2 v = texture(uVelocity, vUv).xy + force * dt;
  fragColor = vec4(clamp(v, -1000.0, 1000.0), 0.0, 1.0);
}`,

  pressure: `${HEAD}
uniform sampler2D uPressure, uDivergence;
void main () {
  float L = texture(uPressure, vL).x, R = texture(uPressure, vR).x;
  float T = texture(uPressure, vT).x, B = texture(uPressure, vB).x;
  float d = texture(uDivergence, vUv).x;
  fragColor = vec4((L + R + B + T - d) * 0.25, 0.0, 0.0, 1.0);
}`,

  gradient: `${HEAD}
uniform sampler2D uPressure, uVelocity;
void main () {
  float L = texture(uPressure, vL).x, R = texture(uPressure, vR).x;
  float T = texture(uPressure, vT).x, B = texture(uPressure, vB).x;
  vec2 v = texture(uVelocity, vUv).xy - vec2(R - L, T - B);
  fragColor = vec4(v, 0.0, 1.0);
}`,

  // Premultiplied output: transparent where there is no ink, so the page
  // background shows through.
  display: `${HEAD}
uniform sampler2D uTexture;
uniform float uMaxAlpha;
void main () {
  vec3 c = texture(uTexture, vUv).rgb * 1.8; // gain: vivid ink like the reference
  // Alpha capped (0.3 dark, 0.22 light) so text over the ink stays readable.
  float a = clamp(max(c.r, max(c.g, c.b)), 0.0, uMaxAlpha);
  fragColor = vec4(min(c, vec3(a)), a);
}`,
};

function hsv(h, s, v) {
  const i = Math.floor(h * 6);
  const f = h * 6 - i;
  const p = v * (1 - s);
  const q = v * (1 - f * s);
  const t = v * (1 - (1 - f) * s);
  return [[v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q]][i % 6];
}

function startFluid(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false });
  if (!gl) return null;
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return null;

  const compile = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const vs = compile(gl.VERTEX_SHADER, VERT);
  const programs = {};
  for (const [name, src] of Object.entries(FRAG)) {
    const p = gl.createProgram();
    gl.attachShader(p, vs);
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, src));
    gl.bindAttribLocation(p, 0, 'aPosition');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const info = gl.getActiveUniform(p, i);
      u[info.name] = gl.getUniformLocation(p, info.name);
    }
    programs[name] = { p, u };
  }

  // One full-screen quad.
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, -1, 1, 1, 1, 1, -1]), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 1, 2, 0, 2, 3]), gl.STATIC_DRAW);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.enableVertexAttribArray(0);

  const fbo = (w, h) => {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    return { tex, fb, w, h, tx: 1 / w, ty: 1 / h };
  };
  const doubleFbo = (w, h) => {
    let a = fbo(w, h);
    let b = fbo(w, h);
    return {
      get read() { return a; },
      get write() { return b; },
      swap() { [a, b] = [b, a]; },
    };
  };
  const res = (base) => {
    const aspect = gl.drawingBufferWidth / gl.drawingBufferHeight || 1;
    const big = Math.round(base * Math.max(aspect, 1 / aspect));
    return aspect > 1 ? [big, base] : [base, big];
  };

  let velocity; let dye; let divergence; let curl; let pressure;
  const initBuffers = () => {
    const [sw, sh] = res(SIM_RES);
    const [dw, dh] = res(DYE_RES);
    velocity = doubleFbo(sw, sh);
    dye = doubleFbo(dw, dh);
    divergence = fbo(sw, sh);
    curl = fbo(sw, sh);
    pressure = doubleFbo(sw, sh);
  };

  const program = (name) => {
    const prog = programs[name];
    gl.useProgram(prog.p);
    return prog.u;
  };
  const bindTex = (unit, target) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, target.tex);
    return unit;
  };
  const blit = (target) => {
    if (target) {
      gl.viewport(0, 0, target.w, target.h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.fb);
    } else {
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
  };

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(canvas.clientWidth * dpr);
    const h = Math.round(canvas.clientHeight * dpr);
    if (canvas.width === w && canvas.height === h && velocity) return;
    canvas.width = w;
    canvas.height = h;
    initBuffers();
  };
  resize();

  const splat = (x, y, dx, dy, color) => {
    const aspect = canvas.width / canvas.height;
    let u = program('splat');
    gl.uniform1i(u.uTarget, bindTex(0, velocity.read));
    gl.uniform1f(u.aspectRatio, aspect);
    gl.uniform2f(u.point, x, y);
    gl.uniform3f(u.color, dx, dy, 0);
    gl.uniform1f(u.radius, (SPLAT_RADIUS / 100) * (aspect > 1 ? aspect : 1));
    blit(velocity.write);
    velocity.swap();
    u = program('splat');
    gl.uniform1i(u.uTarget, bindTex(0, dye.read));
    gl.uniform3f(u.color, color[0], color[1], color[2]);
    blit(dye.write);
    dye.swap();
  };

  const step = (dt) => {
    gl.disable(gl.BLEND);
    const t = velocity.read;
    let u = program('curl');
    gl.uniform2f(u.texelSize, t.tx, t.ty);
    gl.uniform1i(u.uVelocity, bindTex(0, velocity.read));
    blit(curl);

    u = program('vorticity');
    gl.uniform2f(u.texelSize, t.tx, t.ty);
    gl.uniform1i(u.uVelocity, bindTex(0, velocity.read));
    gl.uniform1i(u.uCurl, bindTex(1, curl));
    gl.uniform1f(u.curl, CURL);
    gl.uniform1f(u.dt, dt);
    blit(velocity.write);
    velocity.swap();

    u = program('divergence');
    gl.uniform2f(u.texelSize, t.tx, t.ty);
    gl.uniform1i(u.uVelocity, bindTex(0, velocity.read));
    blit(divergence);

    u = program('clear');
    gl.uniform1i(u.uTexture, bindTex(0, pressure.read));
    gl.uniform1f(u.value, PRESSURE);
    blit(pressure.write);
    pressure.swap();

    u = program('pressure');
    gl.uniform2f(u.texelSize, t.tx, t.ty);
    gl.uniform1i(u.uDivergence, bindTex(0, divergence));
    for (let i = 0; i < PRESSURE_ITERATIONS; i++) {
      gl.uniform1i(u.uPressure, bindTex(1, pressure.read));
      blit(pressure.write);
      pressure.swap();
    }

    u = program('gradient');
    gl.uniform2f(u.texelSize, t.tx, t.ty);
    gl.uniform1i(u.uPressure, bindTex(0, pressure.read));
    gl.uniform1i(u.uVelocity, bindTex(1, velocity.read));
    blit(velocity.write);
    velocity.swap();

    u = program('advection');
    gl.uniform2f(u.simTexel, t.tx, t.ty);
    gl.uniform1i(u.uVelocity, bindTex(0, velocity.read));
    gl.uniform1i(u.uSource, bindTex(0, velocity.read));
    gl.uniform1f(u.dt, dt);
    gl.uniform1f(u.dissipation, VELOCITY_DISSIPATION);
    blit(velocity.write);
    velocity.swap();

    gl.uniform1i(u.uVelocity, bindTex(0, velocity.read));
    gl.uniform1i(u.uSource, bindTex(1, dye.read));
    gl.uniform1f(u.dissipation, DENSITY_DISSIPATION);
    blit(dye.write);
    dye.swap();

    u = program('display');
    gl.uniform1i(u.uTexture, bindTex(0, dye.read));
    gl.uniform1f(u.uMaxAlpha, isLight() ? 0.22 : 0.3); // 0.6 dropped dark-theme text under 4.5:1
    blit(null);
  };

  // Input and loop.
  let raf = 0;
  let last = 0;
  let lastInput = 0;
  let prev = null;
  let hue = Math.random();
  // Light theme: rainbow ink on a pale page covered the text, so there the ink
  // is the accent colour only, and much fainter. Dark theme keeps the rainbow.
  const isLight = () => document.documentElement.dataset.theme === 'light';
  const accentInk = () => {
    const v = getComputedStyle(document.documentElement).getPropertyValue('--c-accent').trim().split(/\s+/).map(Number);
    return v.length === 3 && v.every((n) => Number.isFinite(n)) ? v.map((n) => (n / 255) * 0.08) : [0, 0.03, 0.04];
  };

  const frame = (now) => {
    const dt = Math.min((now - last) / 1000, 1 / 60);
    last = now;
    resize();
    step(dt);
    if (now - lastInput > IDLE_MS || document.hidden) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      raf = 0;
      return;
    }
    raf = requestAnimationFrame(frame);
  };

  const onMove = (e) => {
    const x = e.clientX / canvas.clientWidth;
    const y = 1 - e.clientY / canvas.clientHeight;
    if (prev) {
      const dx = (x - prev.x) * (canvas.width / canvas.height > 1 ? canvas.width / canvas.height : 1);
      const dy = y - prev.y;
      if (Math.abs(dx) + Math.abs(dy) > 0) {
        hue = (hue + 0.015) % 1; // walk the rainbow as the cursor moves
        const c = isLight() ? accentInk() : hsv(hue, 1, 1).map((v) => v * 0.15);
        splat(x, y, dx * SPLAT_FORCE, dy * SPLAT_FORCE, c);
      }
    }
    prev = { x, y };
    lastInput = performance.now();
    if (!raf) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  };
  const onLeave = () => { prev = null; };

  window.addEventListener('pointermove', onMove, { passive: true });
  document.documentElement.addEventListener('mouseleave', onLeave);

  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener('pointermove', onMove);
    document.documentElement.removeEventListener('mouseleave', onLeave);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  };
}

export default function FluidCursor() {
  const reduce = useReducedMotion();
  const ref = useRef(null);

  useEffect(() => {
    if (reduce || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return undefined;
    try {
      return startFluid(ref.current) ?? undefined;
    } catch {
      return undefined; // no WebGL support: the page simply has no ink
    }
  }, [reduce]);

  if (reduce) return null;
  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none fixed inset-0 z-[-1] h-full w-full" />;
}
