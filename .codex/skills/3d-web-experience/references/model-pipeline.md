# Model Pipeline

Ship GLB. Convert FBX, OBJ, or CAD exports in Blender first; add USDZ only for Apple AR.

1. Remove hidden geometry, apply transforms, and set the origin where the object turns.
2. Bake detail into normal and occlusion maps instead of keeping dense meshes.
3. Merge meshes that share a material and never move separately.
4. Compress:

   ```bash
   npx @gltf-transform/cli optimize input.glb output.glb --compress meshopt --texture-compress webp
   ```

5. Compare the result with the original at the closest camera position. Compression damage shows on smooth reflective surfaces first.

Aim for a hero model under about 2 MB on the wire. Use KTX2 textures when GPU memory is the limit rather than download size.

## Loading

```tsx
import { useGLTF } from "@react-three/drei";
import { Suspense } from "react";

function Model({ url }: { url: string }) {
  const { scene } = useGLTF(url);
  return <primitive object={scene} />;
}

export function ProductModel({ url }: { url: string }) {
  return (
    <Suspense fallback={null}>
      <Model url={url} />
    </Suspense>
  );
}
```

Keep the poster image visible behind the canvas until the model resolves, so an empty fallback never shows a blank stage. Preload with `useGLTF.preload(url)` only when the scene is near the first viewport.
