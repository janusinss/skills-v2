# Real-Time 3D Web Graphics Vocabulary

Use these exact Three.js / R3F / WebGL-WebGPU controls instead of generic phrasing ("realistic lighting", "fast 3D").

## 1. Lighting & Color

| Term | Concrete Three.js / R3F / WebGL-WebGPU Control |
| --- | --- |
| `PBR` | Use energy-conserving `MeshStandardMaterial` or `MeshPhysicalMaterial`. |
| `linear color space` | Decode color maps as `SRGBColorSpace`; light in linear; output sRGB. |
| `HDR` | Use `.hdr`/`.exr` env maps and float targets before tone mapping. |
| `global illumination (GI)` | Approximate bounce on web via baked lightmaps or probes, not path tracing. |
| `image-based lighting (IBL)` | Pre-filter HDR envs with `PMREMGenerator` or Drei `<Environment>`. |
| `shadow maps` | Tighten shadow frustums, tune bias, and use `PCF` or contact shadows (`<ContactShadows>`). |
| `SSAO` / `GTAO` | Run screen-space AO (`SSAO`/`GTAO`) on desktop only; bake AO on mobile. |

## 2. Materials

| Term | Concrete Three.js / R3F / WebGL-WebGPU Control |
| --- | --- |
| `GGX` / `BRDF` | Use built-in microfacet `GGX` `BRDF` for physical specular rolloff. |
| `roughness` / `metalness` | Load metallic-roughness maps in `NoColorSpace`; dielectrics `0`, metals `1`. |
| `clearcoat` | Set `clearcoat` + `clearcoatRoughness` on `MeshPhysicalMaterial` for lacquer. |
| `subsurface scattering (SSS)` | Approximate thin translucency via `transmission`, `thickness`, and `attenuationColor`. |
| `Fresnel` | Drive grazing sheen via PBR `ior` or `pow(1.0 - dot(N, V), p)` in shaders. |
| `normal mapping` | Store fine detail in tangent-space normal maps (`NoColorSpace`), not geometry. |

## 3. Camera & Post-Processing

| Term | Concrete Three.js / R3F / WebGL-WebGPU Control |
| --- | --- |
| `ACES` / `AgX` tone mapping | Set `THREE.AgXToneMapping` (preferred) or `THREE.ACESFilmicToneMapping`. |
| `bloom` | Use selective mipmap bloom (`luminanceThreshold > 1.0`, `toneMapped={false}`). |
| `TAA` / `MSAA` | Use `MSAA` (`multisampling={4}`) or `TAA` with post FX; trim on high-DPR mobile. |
| `mip mapping` | Enable mipmaps (`LinearMipmapLinearFilter`) on POT textures to stop shimmer. |
| `anisotropic filtering` | Raise `texture.anisotropy` (`4-8`, clamped to max) on grazing floors. |
| `blue noise` / `dithering` | Enable material `dithering` or blue noise in shaders to remove 8-bit banding. |

## 4. Real-Time Performance

| Term | Concrete Three.js / R3F / WebGL-WebGPU Control |
| --- | --- |
| `frame budget` | Stay within `16.6ms` (`60fps`) or `8.3ms` (`120fps`) total CPU+GPU per frame. |
| `p99` / `1% lows` | Profile worst `p99` frames and `1% lows` during sweeps, not mean FPS. |
| `draw calls` | Track `renderer.info.render.calls`; cap `<100` mobile, `<200` desktop. |
| `instancing` / `batching` | Collapse repeats into `InstancedMesh`/`<Instances>` or `BatchedMesh`. |
| `LOD` | Swap distant hero meshes to simplified `THREE.LOD` tiers. |
| `frustum culling` | Keep `frustumCulled = true` with tight bounds; avoid giant merged meshes. |
| `overdraw` | Cut stacked transparent quads, full-screen blurs, and oversized sprites. |
| `shader precompilation` | Call `renderer.compileAsync(scene, camera)` on load to stop first-frame hitches. |
| `allocation-free frames` | Reuse scratch `Vector3`/`Matrix4`/`Quaternion` outside `useFrame` to avoid GC spikes. |
