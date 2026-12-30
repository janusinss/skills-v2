# Code-Drawn Visuals

For when there is no photo library match, no image tool, or the subject is better drawn than photographed.

## Pick the medium by subject

| Subject | Medium |
|---|---|
| Diagram, mechanism, map, mark, line drawing | SVG |
| Real data, thousands of marks, fields, particles | Canvas 2D |
| Paper, light falloff, grain, simple material | CSS gradients, masks, blend modes |
| Product form, vessel, structure, anything that turns | React Three Fiber |
| Fluid, heat, glass, terrain, continuous surfaces | Fragment shader |

People, food, real places, and goods for sale need photographs. A sketched SVG of them looks like clip art, and a drawn stand-in for a real product misleads. If no photo exists, show something true instead: a material, a plan, a process, or type.

## Make it specific

1. Write one sentence on what the visual shows about *this* subject. If it would fit a competitor's page, pick another idea.
2. Work from facts: real dimensions, a real curve, a real sequence, the client's data.
3. Set one light direction and keep it across every visual on the page.
4. Use the `DESIGN.md` palette. Two or three tones with a clear value range beat a rainbow.
5. Vary line weight, density, or roughness on purpose. Perfectly even marks look generated.
6. Seed any randomness, so the approved composition is the one that ships.
7. Capture it at full size and at `375px`. Judge the still first; motion can't rescue a weak frame.

## SVG

- Build from geometry: compute points for repeated or curved forms rather than guessing path strings.
- Set `viewBox` once, use `vector-effect="non-scaling-stroke"` for hairlines, and crop with a `clipPath` for confident framing.
- Give meaningful drawings `role="img"` and a `<title>`; decorative ones get `aria-hidden="true"`. Keep long labels in HTML.

## Canvas 2D

Size the backing store for the display, draw from a seed, and redraw on resize:

```js
function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Contour lines around two peaks: swap height() for the client's own field or data.
function drawContours(canvas, { ink, ground, seed = 7, lines = 46 }) {
  const { width, height } = canvas.getBoundingClientRect();
  const dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.strokeStyle = ink;
  ctx.fillStyle = ground;
  const random = seeded(seed);
  const peaks = [0.32, 0.7].map((x) => ({ x: x + random() * 0.06, spread: 0.06 + random() * 0.05, rise: 0.2 + random() * 0.14 }));
  const lift = (u, depth) => peaks.reduce((sum, p) => sum + p.rise * depth * Math.exp(-((u - p.x) ** 2) / (2 * p.spread ** 2)), 0);
  for (let i = 0; i < lines; i++) {
    const row = i / (lines - 1);
    const depth = Math.sin(Math.PI * row);
    ctx.lineWidth = 0.5 + depth * 0.9;
    const line = new Path2D();
    for (let x = 0; x <= width; x += 3) {
      const y = height * (0.3 + row * 0.62) - lift(x / width, depth) * height;
      if (x === 0) line.moveTo(x, y); else line.lineTo(x, y);
    }
    const below = new Path2D(line);   // hide the lines behind this one
    below.lineTo(width, height);
    below.lineTo(0, height);
    ctx.fill(below);
    ctx.stroke(line);
  }
}

const canvas = document.querySelector('[data-contours]');
const draw = () => {
  const style = getComputedStyle(canvas);
  drawContours(canvas, { ink: style.color, ground: style.backgroundColor });
};
new ResizeObserver(draw).observe(canvas);
```

## React Three Fiber

A turned form, lit by soft panels, with a poster, a reduced-motion still, and no work while off screen:

```tsx
"use client";

import { ContactShadows, Environment, Lightformer } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";

// Half-profile of the vessel, bottom to top: [radius, height].
const PROFILE: [number, number][] = [[0, 0], [0.42, 0], [0.5, 0.06], [0.86, 0.62], [0.8, 1.12], [0.44, 1.52], [0.4, 1.72], [0.52, 1.86]];

function Vessel({ still }: { still: boolean }) {
  const mesh = useRef<THREE.Mesh>(null);
  const geometry = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3(PROFILE.map(([r, y]) => new THREE.Vector3(r, y, 0)));
    const outline = curve.getPoints(80).map((p) => new THREE.Vector2(Math.max(p.x, 0), p.y));
    return new THREE.LatheGeometry(outline, 128);
  }, []);
  useEffect(() => () => geometry.dispose(), [geometry]);

  useFrame(({ pointer }, delta) => {
    if (still || !mesh.current) return;
    mesh.current.rotation.z = THREE.MathUtils.damp(mesh.current.rotation.z, -pointer.x * 0.12, 4, delta);
  });

  return (
    <mesh ref={mesh} geometry={geometry} castShadow>
      <meshPhysicalMaterial color="#8a4b32" roughness={0.42} clearcoat={0.5} clearcoatRoughness={0.3} side={THREE.DoubleSide} />
    </mesh>
  );
}

function hasWebGL() {
  try {
    return Boolean(document.createElement("canvas").getContext("webgl2"));
  } catch {
    return false;
  }
}

export function VesselStage({ poster, label }: { poster: ReactNode; label: string }) {
  const stage = useRef<HTMLDivElement>(null);
  const [supported, setSupported] = useState(false);
  const [still, setStill] = useState(false);
  const [visible, setVisible] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setSupported(hasWebGL());
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setStill(query.matches);
    update();
    query.addEventListener("change", update);
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    if (stage.current) observer.observe(stage.current);
    return () => {
      query.removeEventListener("change", update);
      observer.disconnect();
    };
  }, []);

  return (
    <div ref={stage} role="img" aria-label={label} style={{ position: "relative", aspectRatio: "4 / 5" }}>
      {!ready && <div style={{ position: "absolute", inset: 0 }}>{poster}</div>}
      {supported && (
        <Canvas
          shadows="percentage"
          dpr={[1, 1.75]}
          frameloop={still ? "demand" : visible ? "always" : "never"}
          camera={{ position: [0, 1.5, 6], fov: 28 }}
          gl={{ toneMapping: THREE.NeutralToneMapping }}
          onCreated={({ camera, gl }) => {
            camera.lookAt(0, 0.9, 0);
            gl.domElement.addEventListener("webglcontextlost", () => {
              setSupported(false);
              setReady(false);
            });
            setReady(true);
          }}
        >
          <Environment resolution={256} frames={1}>
            <Lightformer form="rect" intensity={5} position={[-4, 3, 2]} scale={[2, 6, 1]} target={[0, 1, 0]} />
            <Lightformer form="rect" intensity={4} position={[4, 1, 2]} scale={[1.5, 5, 1]} target={[0, 1, 0]} color="#ffd9b8" />
            <Lightformer form="rect" intensity={0.8} position={[0, 5, -2]} scale={[6, 2, 1]} target={[0, 1, 0]} />
          </Environment>
          <directionalLight position={[-3, 5, 3]} intensity={1.4} castShadow />
          <Vessel still={still} />
          <ContactShadows position={[0, 0, 0]} opacity={0.5} blur={2.4} scale={6} far={2} frames={1} />
        </Canvas>
      )}
    </div>
  );
}
```

The poster can be a capture of this scene or an SVG of the same outline drawn from `PROFILE`.

## Before it ships

- The still frame is worth looking at with motion off.
- Someone unfamiliar with the project can say what it shows.
- Reduced motion, missing WebGL, and a `375px` screen each show a finished picture.
- Animated work stops off screen, and the worst moment holds the frame target in [MOTION](../../../rules/MOTION.md).
