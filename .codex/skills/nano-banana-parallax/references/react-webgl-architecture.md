# Modern React 19 + Tailwind v4 + WebGL2 Architecture Blueprint

Copy-ready blueprint for **Vite + React 19 + TypeScript + Tailwind CSS v4** (or a **Next.js App Router `'use client'` stage island**) powering 100% full-bleed Nano Banana 3 multi-plane `2.5D/3D` parallax experiences with zero 60fps React re-render thrashing.

--------------------------------------------------------------------------------

## 1. Project Scaffold (Vite + React 19 + TS + Tailwind CSS v4)

```bash
npm create vite@latest my-story -- --template react-ts
cd my-story
npm install tailwindcss @tailwindcss/vite
```

**`vite.config.ts`**

```ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: { target: 'es2022', assetsInlineLimit: 0 },
});
```

**`src/index.css` (Tailwind CSS v4 CSS-first `@theme` + surgical reduced-motion)**

```css
@import "tailwindcss";

@theme {
  --font-display: "Instrument Serif", Georgia, serif;
  --font-body: "Plus Jakarta Sans", system-ui, sans-serif;
  --color-ink: #171614;
  --color-paper: #f6f3ee;
  --color-accent: #a64b2a;
}

html, body {
  margin: 0;
  background: var(--color-ink);
  color: var(--color-paper);
  font-family: var(--font-body);
}

/* Shared cover-sized stage preserving exact 16:9 or 21:9 layer registration */
.nb3-frame {
  position: absolute;
  top: 50%;
  left: 50%;
  width: max(100vw, calc(100dvh * var(--stage-ratio, 1.7778)));
  height: max(100dvh, calc(100vw / var(--stage-ratio, 1.7778)));
  transform: translate3d(-50%, -50%, 0) scale(1.08); /* 8% overscan */
  overflow: hidden;
}

@media (prefers-reduced-motion: reduce) {
  html { scroll-behavior: auto; }
  .nb3-layer, .nb3-wipe, .nb3-chrome {
    transition: opacity 120ms linear !important;
  }
}
```

> **Next.js App Router Island:** Place `<ParallaxStage />`, `<RelightCanvas />`, and modal controls inside a leaf `'use client'` component imported by a Server Component `page.tsx`; never mark the root layout `'use client'`.

--------------------------------------------------------------------------------

## 2. Typed `SceneConfig` & Spatial Layer Model

```ts
// src/stage/types.ts
export type AspectMode = '16:9' | '21:9';
export type AnchorEdge = 'top' | 'bottom' | 'left' | 'right';
export type LayerRole = 'scene' | 'mid' | 'near';

export interface RelightMaps {
  depth: string;   // 8-bit greyscale: near=#FFFFFF, far=#000000
  normal: string;  // OpenGL tangent-space RGB: +X red, +Y green, +Z blue (#8080FF flat)
  lightColor?: [number, number, number];
  parallaxStrength?: number; // 0.006 - 0.018 UV displacement
}

export interface LayerSpec {
  id: string;
  role: LayerRole;
  src: string;
  zIndex: number;
  scrollX?: number;       // % travel across scene span (21:9 horizontal or lateral drift)
  scrollY?: number;       // % travel across scene span (16:9 vertical drift)
  scaleFrom?: number;
  scaleTo?: number;
  pointerPx?: number;     // opposing fine-pointer drift (+near / -far)
  anchors?: AnchorEdge[]; // clamps inward travel; allows unrestricted outward tuck
  rackBlurPx?: number;    // optional optical focus peak; resets to "none" near 0
  relight?: RelightMaps;  // optional WebGL2 relighting on z-scene
}

export interface WipeSpec {
  src: string;            // solid opaque spine/band RGBA WebP (inspect-alpha verified)
  axis: 'x' | 'y';        // 'x' = right->left column, 'y' = bottom->top ledge
  start: number;          // scroll p where incoming activates strictly (zero pre-flash)
  end: number;            // scroll p where wipe clears 100% of viewport
  spinePct: number;       // opaque spine center offset (0-100)
}

export interface SceneConfig {
  id: string;
  start: number;          // normalized scroll p [0..1]
  end: number;
  layers: LayerSpec[];
  wipeOut?: WipeSpec;
  title?: string;
  body?: string;
  isCover?: boolean;
}
```

--------------------------------------------------------------------------------

## 3. Zero-Re-Render Scroll Driver, Wipe Sync & QA Hooks

Never store scroll `p` in `useState`. Mutate DOM element refs directly inside `requestAnimationFrame` so 60fps scroll ticks trigger **0 React re-renders**; call `setState` only when discrete chrome visibility or modal state changes.

```tsx
// src/stage/ParallaxStage.tsx
import { useEffect, useRef, useState } from 'react';
import type { AspectMode, SceneConfig } from './types';
import { RelightCanvas } from './RelightCanvas';

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

function clampAnchor(val: number, edgePos: boolean, edgeNeg: boolean): number {
  // Clamp inward travel so cut borders never enter viewport; allow free outward tuck.
  if (edgePos && val < 0) return 0;
  if (edgeNeg && val > 0) return 0;
  return val;
}

export function ParallaxStage({
  scenes,
  aspect = '16:9',
  trackHeightDvh = 560,
  onOpenModal,
}: {
  scenes: SceneConfig[];
  aspect?: AspectMode;
  trackHeightDvh?: number;
  onOpenModal: (kind: string) => void;
}) {
  const layerRefs = useRef(new Map<string, HTMLElement>());
  const sceneRefs = useRef(new Map<string, HTMLElement>());
  const wipeRefs = useRef(new Map<string, HTMLElement>());
  const pointerRef = useRef({ tx: 0, ty: 0, cx: 0, cy: 0 });
  const chromeVisibleRef = useRef(false);

  const [chromeVisible, setChromeVisible] = useState(false);
  const [bootReady, setBootReady] = useState(false);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const isShot = params.get('screenshot') === '1';
    const forcedP = params.has('p') ? clamp01(Number(params.get('p'))) : null;
    const mqReduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const mqFine = window.matchMedia('(pointer: fine)');
    const reduceMotion = mqReduce.matches || params.get('reducedMotion') === '1';
    setReduced(reduceMotion);

    // Boot strictly on Beat-0 visible <img> complete + naturalWidth > 0 + fonts
    const beat0Imgs = Array.from(
      document.querySelectorAll<HTMLImageElement>('img[data-beat="0"]')
    );
    const waitBeat0 = Promise.all(
      beat0Imgs.map(
        (img) =>
          img.complete && img.naturalWidth > 0
            ? Promise.resolve()
            : new Promise<void>((res) => {
                const done = () => res();
                img.addEventListener('load', done, { once: true });
                img.addEventListener('error', done, { once: true });
                window.setTimeout(done, 4000);
              })
      )
    );

    Promise.all([waitBeat0, document.fonts?.ready ?? Promise.resolve()]).then(() => {
      setBootReady(true);
      // Warm-decode offscreen 4K layers asynchronously after Beat 0 is live
      document.querySelectorAll<HTMLImageElement>('img[data-beat]:not([data-beat="0"])')
        .forEach((img) => { img.decode?.().catch(() => {}); });

      if (isShot) {
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            // Expose visible text bounding boxes for qa_capture.mjs / check-contrast
            (window as unknown as Record<string, unknown>).__QA_TEXT_BOXES__ =
              Array.from(document.querySelectorAll<HTMLElement>('[data-qa-text]'))
                .filter((el) => el.offsetParent !== null && getComputedStyle(el).opacity !== '0')
                .map((el) => {
                  const r = el.getBoundingClientRect();
                  const cs = getComputedStyle(el);
                  return {
                    label: el.dataset.qaText || el.tagName,
                    color: cs.color,
                    fontSize: parseFloat(cs.fontSize),
                    fontWeight: Number(cs.fontWeight) || 400,
                    x0: Math.round(r.left), y0: Math.round(r.top),
                    x1: Math.round(r.right), y1: Math.round(r.bottom),
                  };
                });
            document.body.id = 'screenshot-ready';
          })
        );
      }
    });

    const onPointer = (e: PointerEvent) => {
      if (reduceMotion || !mqFine.matches) return;
      pointerRef.current.tx = (e.clientX / window.innerWidth - 0.5) * 2;
      pointerRef.current.ty = (e.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener('pointermove', onPointer, { passive: true });

    let rafId = 0;
    let currentP = forcedP ?? 0;

    const renderFrame = (p: number) => {
      // Reveal bar-free corner chrome only after p > 0.025 (keep p=0 pure cinema cover)
      const showChrome = p > 0.025;
      if (showChrome !== chromeVisibleRef.current) {
        chromeVisibleRef.current = showChrome;
        setChromeVisible(showChrome);
      }

      const ptr = pointerRef.current;
      ptr.cx += (ptr.tx - ptr.cx) * (reduceMotion || isShot ? 1 : 0.12);
      ptr.cy += (ptr.ty - ptr.cy) * (reduceMotion || isShot ? 1 : 0.12);

      for (let i = 0; i < scenes.length; i++) {
        const sc = scenes[i];
        const prevWipe = i > 0 ? scenes[i - 1].wipeOut : undefined;
        const nextWipe = sc.wipeOut;

        // Strict activation: incoming activates ONLY when p >= prevWipe.start (zero pre-flash)
        const activeStart = prevWipe ? prevWipe.start : sc.start;
        const activeEnd = nextWipe ? nextWipe.end : sc.end;
        const isActive = p >= activeStart && p <= activeEnd;

        const scEl = sceneRefs.current.get(sc.id);
        if (scEl) {
          scEl.style.visibility = isActive ? 'visible' : 'hidden';
          scEl.style.pointerEvents = isActive ? 'auto' : 'none';

          // One-way clip-path wipe locked inside opaque foreground pillar/ledge spine
          if (prevWipe && p >= prevWipe.start && p <= prevWipe.end) {
            const wt = clamp01((p - prevWipe.start) / (prevWipe.end - prevWipe.start));
            const seam = (1 - wt) * 100;
            scEl.style.clipPath =
              prevWipe.axis === 'x'
                ? `inset(0 0 0 ${seam.toFixed(3)}%)`
                : `inset(${seam.toFixed(3)}% 0 0 0)`;
          } else {
            scEl.style.clipPath = 'none';
          }
        }

        // Drive foreground wipe prop strictly across [start..end]
        if (nextWipe) {
          const wEl = wipeRefs.current.get(sc.id);
          if (wEl) {
            const wiping = p >= nextWipe.start && p <= nextWipe.end;
            wEl.style.visibility = wiping ? 'visible' : 'hidden';
            if (wiping) {
              const wt = clamp01((p - nextWipe.start) / (nextWipe.end - nextWipe.start));
              const travel = (1 - wt * 2) * 115; // enters +115%, exits -115% (100% cleared)
              wEl.style.transform =
                nextWipe.axis === 'x'
                  ? `translate3d(${travel.toFixed(2)}%, 0, 0)`
                  : `translate3d(0, ${travel.toFixed(2)}%, 0)`;
            } else {
              wEl.style.willChange = 'auto';
            }
          }
        }

        const localT = clamp01((p - sc.start) / Math.max(0.0001, sc.end - sc.start));
        for (const layer of sc.layers) {
          const el = layerRefs.current.get(layer.id);
          if (!el) continue;
          if (!isActive) {
            el.style.willChange = 'auto';
            el.style.filter = 'none';
            continue;
          }
          const anchors = layer.anchors ?? [];
          const dxRaw = reduceMotion ? 0 : (layer.scrollX ?? 0) * (localT - 0.5);
          const dyRaw = reduceMotion ? 0 : (layer.scrollY ?? 0) * (localT - 0.5);
          const dx = clampAnchor(dxRaw, anchors.includes('right'), anchors.includes('left'));
          const dy = clampAnchor(dyRaw, anchors.includes('bottom'), anchors.includes('top'));
          const px = reduceMotion ? 0 : ptr.cx * (layer.pointerPx ?? 0);
          const py = reduceMotion ? 0 : ptr.cy * (layer.pointerPx ?? 0);
          const scVal = reduceMotion
            ? 1
            : (layer.scaleFrom ?? 1) + ((layer.scaleTo ?? 1) - (layer.scaleFrom ?? 1)) * localT;

          el.style.willChange = 'transform';
          el.style.transform = `translate3d(calc(${dx.toFixed(2)}% + ${px.toFixed(1)}px), calc(${dy.toFixed(2)}% + ${py.toFixed(1)}px), 0) scale(${scVal.toFixed(4)})`;

          if (layer.rackBlurPx) {
            const blur = reduceMotion ? 0 : layer.rackBlurPx * Math.sin(localT * Math.PI);
            el.style.filter = blur < 0.15 ? 'none' : `blur(${blur.toFixed(2)}px)`;
          }
        }
      }
    };

    const tick = () => {
      if (forcedP !== null) {
        renderFrame(forcedP);
        return; // deterministic static frame for QA screenshots
      }
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const targetP = clamp01(window.scrollY / maxScroll);
      currentP += (targetP - currentP) * (reduceMotion ? 1 : 0.16);
      renderFrame(currentP);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointer);
    };
  }, [scenes]);

  const ratio = aspect === '21:9' ? 21 / 9 : 16 / 9;

  return (
    <>
      <div style={{ height: `${trackHeightDvh}dvh` }} aria-hidden="true" />
      <main className="fixed inset-0 overflow-hidden bg-[var(--color-ink)]">
        {/* Bar-free corner chrome: hidden + inert at p=0 */}
        <header
          className="nb3-chrome fixed inset-x-0 top-0 z-50 flex items-center justify-between px-8 pt-7 transition-opacity duration-300"
          style={{
            opacity: chromeVisible ? 1 : 0,
            visibility: chromeVisible ? 'visible' : 'hidden',
            pointerEvents: chromeVisible ? 'auto' : 'none',
          }}
          aria-hidden={!chromeVisible}
          {...(!chromeVisible ? { inert: '' as unknown as boolean } : {})}
        >
          <a href="#top" className="font-display text-xl tracking-tight text-[var(--color-paper)]">
            Brand
          </a>
          <button
            type="button"
            onClick={() => onOpenModal('inquiry')}
            className="rounded-full border border-white/40 px-5 py-2 text-sm text-[var(--color-paper)]"
          >
            Reserve
          </button>
        </header>

        <div className="nb3-frame" style={{ ['--stage-ratio' as string]: ratio }}>
          {scenes.map((scene, idx) => (
            <section
              key={scene.id}
              ref={(el) => { if (el) sceneRefs.current.set(scene.id, el); }}
              className="absolute inset-0"
              style={{ zIndex: idx * 10 + 1 }}
            >
              {scene.layers.map((layer) => (
                <div
                  key={layer.id}
                  ref={(el) => { if (el) layerRefs.current.set(layer.id, el); }}
                  className="nb3-layer absolute inset-0"
                  style={{ zIndex: layer.zIndex }}
                >
                  {layer.role === 'scene' && layer.relight && !reduced ? (
                    <RelightCanvas
                      albedoSrc={layer.src}
                      depthSrc={layer.relight.depth}
                      normalSrc={layer.relight.normal}
                      lightColor={layer.relight.lightColor}
                      parallaxStrength={layer.relight.parallaxStrength}
                    />
                  ) : (
                    /* Omit decoding="async" so newly revealed 4K WebPs never flash blank */
                    <img
                      src={layer.src}
                      alt=""
                      data-beat={idx}
                      className="h-full w-full object-cover select-none"
                      draggable={false}
                    />
                  )}
                </div>
              ))}

              {/* Z-sandwiched cover title (sits between z-scene=1 and z-near=3) */}
              {scene.isCover && scene.title && (
                <h1
                  data-qa-text="cover-title"
                  className="pointer-events-none absolute inset-x-0 bottom-[22%] z-[2] text-center font-display leading-none tracking-tight text-[var(--color-paper)]"
                  style={{ fontSize: 'clamp(3.5rem, min(11vw, 18dvh), 11rem)' }}
                >
                  {scene.title}
                </h1>
              )}
            </section>
          ))}

          {/* One-way opaque foreground wipe spines */}
          {scenes.map((scene, idx) =>
            scene.wipeOut ? (
              <div
                key={`${scene.id}-wipe`}
                ref={(el) => { if (el) wipeRefs.current.set(scene.id, el); }}
                className="nb3-wipe pointer-events-none absolute inset-0"
                style={{ zIndex: idx * 10 + 9, visibility: 'hidden' }}
              >
                <img src={scene.wipeOut.src} alt="" className="h-full w-full object-cover" />
              </div>
            ) : null
          )}
        </div>

        {/* Boot loader: immediately hidden under ?screenshot=1 */}
        {!bootReady && (
          <div
            id="stage-loader"
            className="fixed inset-0 z-[100] bg-[var(--color-ink)]"
            style={{
              display:
                typeof window !== 'undefined' &&
                new URLSearchParams(window.location.search).get('screenshot') === '1'
                  ? 'none'
                  : 'block',
            }}
          />
        )}
      </main>
    </>
  );
}
```

--------------------------------------------------------------------------------

## 4. `<RelightCanvas>`: 60fps WebGL2 Depth + Normal Relighting (Zero `.glb`)

Drives live directional lighting, specular grazing, and subtle depth-guided 3D micro-parallax directly from a pixel-aligned NB3 `z-scene` albedo plate + 8-bit greyscale depth map + OpenGL tangent-space RGB normal map. Automatically falls back to the static `<img>` plate when `prefers-reduced-motion: reduce`, missing WebGL2, or `webglcontextlost` occurs.

```tsx
// src/stage/RelightCanvas.tsx
import { useEffect, useRef, useState } from 'react';

const VERT = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAG = `#version 300 es
precision highp float;
uniform sampler2D uAlbedo;
uniform sampler2D uDepth;
uniform sampler2D uNormal;
uniform vec2 uPointer;          // [-1..1] normalized cursor/scroll offset
uniform vec3 uLightColor;
uniform float uParallax;
in vec2 vUv;
out vec4 fragColor;

void main() {
  // Depth-guided subtle 3D parallax displacement (near=1.0 moves more than far=0.0)
  float d0 = texture(uDepth, vUv).r;
  vec2 uv = clamp(vUv + uPointer * (d0 - 0.5) * uParallax, 0.002, 0.998);

  vec3 albedo = texture(uAlbedo, uv).rgb;
  float depth = texture(uDepth, uv).r;
  // Unpack OpenGL tangent-space normal (#8080FF -> vec3(0,0,1))
  vec3 N = normalize(texture(uNormal, uv).rgb * 2.0 - 1.0);

  // Live directional light steered by pointer/scroll
  vec3 L = normalize(vec3(uPointer.x * 1.15, -uPointer.y * 0.85 + 0.35, 0.72));
  vec3 V = vec3(0.0, 0.0, 1.0);
  vec3 H = normalize(L + V);

  float diff = max(dot(N, L), 0.0);
  float spec = pow(max(dot(N, H), 0.0), 36.0) * 0.22 * smoothstep(0.15, 0.9, depth);
  // Preserve photographic fidelity: blend ambient 0.78 + directional relight 0.34
  vec3 lit = albedo * (0.78 + uLightColor * diff * 0.34) + uLightColor * spec;
  fragColor = vec4(lit, 1.0);
}`;

function loadTex(gl: WebGL2RenderingContext, unit: number, src: string): Promise<WebGLTexture> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const tex = gl.createTexture()!;
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      resolve(tex);
    };
    img.onerror = reject;
    img.src = src;
  });
}

export function RelightCanvas({
  albedoSrc,
  depthSrc,
  normalSrc,
  lightColor = [1.0, 0.94, 0.86],
  parallaxStrength = 0.012,
}: {
  albedoSrc: string;
  depthSrc: string;
  normalSrc: string;
  lightColor?: [number, number, number];
  parallaxStrength?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setFallback(true);
      return;
    }
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
    if (!gl) {
      setFallback(true);
      return;
    }

    const onContextLost = (e: Event) => { e.preventDefault(); setFallback(true); };
    canvas.addEventListener('webglcontextlost', onContextLost, false);

    const compile = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader');
      return s;
    };

    let rafId = 0;
    let disposed = false;
    const ptr = { tx: 0, ty: 0, cx: 0, cy: 0 };
    const onMove = (e: PointerEvent) => {
      ptr.tx = (e.clientX / window.innerWidth - 0.5) * 2;
      ptr.ty = (e.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener('pointermove', onMove, { passive: true });

    let prog: WebGLProgram | null = null;
    try {
      prog = gl.createProgram()!;
      gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
      gl.useProgram(prog);

      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, 'aPos');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    } catch {
      setFallback(true);
      return;
    }

    const uPtr = gl.getUniformLocation(prog, 'uPointer');
    const uLight = gl.getUniformLocation(prog, 'uLightColor');
    const uPar = gl.getUniformLocation(prog, 'uParallax');
    gl.uniform1i(gl.getUniformLocation(prog, 'uAlbedo'), 0);
    gl.uniform1i(gl.getUniformLocation(prog, 'uDepth'), 1);
    gl.uniform1i(gl.getUniformLocation(prog, 'uNormal'), 2);
    gl.uniform3fv(uLight, lightColor);
    gl.uniform1f(uPar, parallaxStrength);

    Promise.all([
      loadTex(gl, 0, albedoSrc),
      loadTex(gl, 1, depthSrc),
      loadTex(gl, 2, normalSrc),
    ])
      .then(() => {
        const draw = () => {
          if (disposed) return;
          if (document.visibilityState === 'visible') {
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            const w = Math.round(canvas.clientWidth * dpr);
            const h = Math.round(canvas.clientHeight * dpr);
            if (canvas.width !== w || canvas.height !== h) {
              canvas.width = w;
              canvas.height = h;
              gl.viewport(0, 0, w, h);
            }
            ptr.cx += (ptr.tx - ptr.cx) * 0.1;
            ptr.cy += (ptr.ty - ptr.cy) * 0.1;
            gl.uniform2f(uPtr, ptr.cx, ptr.cy);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
          }
          rafId = requestAnimationFrame(draw);
        };
        rafId = requestAnimationFrame(draw);
      })
      .catch(() => setFallback(true));

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('webglcontextlost', onContextLost);
    };
  }, [albedoSrc, depthSrc, normalSrc, lightColor, parallaxStrength]);

  if (fallback) {
    return <img src={albedoSrc} alt="" className="h-full w-full object-cover select-none" draggable={false} />;
  }
  return <canvas ref={canvasRef} className="h-full w-full block" aria-hidden="true" />;
}
```

--------------------------------------------------------------------------------

## 5. Desktop Magnetic CTA Hook (`pointer: fine` Only) & Native `<dialog>`

```ts
// src/stage/useMagneticCta.ts
import { useEffect, useRef } from 'react';

export function useMagneticCta<T extends HTMLElement>(maxPx = 7) {
  const ref = useRef<T>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!window.matchMedia('(pointer: fine) and (prefers-reduced-motion: no-preference)').matches) return;

    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const dx = Math.max(-maxPx, Math.min(maxPx, ((e.clientX - r.left) / r.width - 0.5) * maxPx * 2));
      const dy = Math.max(-maxPx, Math.min(maxPx, ((e.clientY - r.top) / r.height - 0.5) * maxPx * 2));
      el.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
    };
    const onLeave = () => { el.style.transform = 'translate3d(0, 0, 0)'; };

    el.addEventListener('pointermove', onMove, { passive: true });
    el.addEventListener('pointerleave', onLeave);
    return () => {
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
    };
  }, [maxPx]);

  return ref;
}
```

Wire secondary flows (menu, RSVP, inquiry, specs) to a native React `<dialog ref={dialogRef}>` opened via `dialogRef.current?.showModal()` with `backdrop:bg-black/60` and `Escape` / backdrop-click dismissal — zero custom focus-trap libraries required.

--------------------------------------------------------------------------------

## 6. Production Build & Playwright QA Verification

```bash
npm run build
npx vite preview --port 8124 --strictPort
```

Run `qa_capture.mjs` against `http://localhost:8124` (same flags as `SKILL.md` §5) before shipping `dist/`.
