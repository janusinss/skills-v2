---
name: "3d-web-experience"
description: "Build interactive 3D scenes with Three.js, R3F, Spline, and WebGL. Use for 3D configurators or heroes."
metadata:
  upstream-risk: "unknown"
  upstream-source: "vibeship-spawner-skills (Apache 2.0)"
  upstream-date_added: "2026-02-27"
---

# 3D Web Experience

Use 3D when depth, material, or a changing viewpoint explains the subject: a product someone turns, a space someone moves through, a process with parts. If a still picture says it as well, use the still.

## 1. Choose the approach

| Situation | Use |
|---|---|
| React or Next.js project | React Three Fiber + drei |
| Existing non-React site, or one self-contained effect | Three.js directly |
| Scroll-scrubbed camera or timeline | R3F + [scrollytelling](../scrollytelling/SKILL.md) |
| A scene a designer already made in Spline | `@splinetool/react-spline` |
| A flat full-screen shader | One fullscreen triangle; no scene graph needed |

With no supplied model, build the subject from code: lathe, extrude, tube, and instanced geometry go a long way. See [code-drawn-visuals.md](references/code-drawn-visuals.md), which also covers SVG and Canvas.

## 2. Direct the scene before adding effects

- **Subject:** one form that reads as a silhouette. Check it in flat black first; if the outline is dull, detail won't save it.
- **Camera:** a longer lens (`fov` 25–35) makes products look built; a wide one makes spaces feel large. Frame on purpose and leave room for the copy.
- **Light:** decide where the key comes from, then shape it with an environment of large soft panels plus one shadow-casting light. Add a rim or fill when the form needs separating. Metal and glass show only what they reflect, so give them something to reflect.
- **Material:** set roughness and metalness from the real material, and vary roughness across a surface. Clearcoat, sheen, and transmission each cost a little; use the one the material has.
- **Ground:** a contact shadow or a surface. Floating objects look pasted on.
- **Color:** tone-map (`AgX` or `Neutral` for products), and match the canvas background to the page token.
- **Motion:** tie it to the visitor's action or to an explanation. Endless auto-rotation is the default to avoid.

Capture the scene at rest and look at it at full size before adding motion or post-processing.

## 3. Scroll-driven camera

```tsx
"use client";

import * as Scrollytelling from "@bsmnt/scrollytelling";
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import * as THREE from "three";

export function ScrubbedSubject() {
  const { timeline } = Scrollytelling.useScrollytelling();
  const mesh = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    const progress = timeline?.scrollTrigger?.progress ?? 0;
    if (mesh.current) mesh.current.rotation.y = progress * Math.PI * 0.6;
    state.camera.position.z = THREE.MathUtils.lerp(7, 3.2, progress);
    state.camera.lookAt(0, 0, 0);
  });

  return (
    <mesh ref={mesh} castShadow>
      <torusKnotGeometry args={[1, 0.3, 128, 32]} />
      <meshStandardMaterial color="#b8a48c" metalness={0.8} roughness={0.25} />
    </mesh>
  );
}
```

Place it in a `<Canvas>` inside `<Scrollytelling.Pin>`. Keep the page scrollable: turn off zoom on `OrbitControls`, and don't take over wheel or touch input.

## 4. Ship it

- **Fallback:** show a poster until the scene is ready, and keep it when WebGL is missing or the context is lost. Reduced motion gets a still frame of the same scene. The pattern is in [code-drawn-visuals.md](references/code-drawn-visuals.md).
- **Cost:** cap DPR (`dpr={[1, 1.75]}`), stop rendering off screen, instance repeated objects, and load the scene after first paint. Decide quality from measured frame time, not from the user agent.
- **Budget:** hold `60fps` on a mid-range laptop at the worst moment, and check a real phone. Triangle count matters less than draw calls, overdraw, and texture memory.
- **Access:** give the canvas a text alternative, offer buttons for anything reached by dragging, and keep essential text in HTML.

## References

- [code-drawn-visuals.md](references/code-drawn-visuals.md): SVG, Canvas, and R3F visuals with no supplied assets.
- [model-pipeline.md](references/model-pipeline.md): preparing, compressing, and loading GLB files.
- [realtime-graphics-vocabulary.md](references/realtime-graphics-vocabulary.md): exact lighting, material, and performance controls.
- [3d-and-webgl.md](../motionsites-web-builder/references/techniques/3d-and-webgl.md): complete recipes for heroes and shader backdrops.
