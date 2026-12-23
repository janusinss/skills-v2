# Nano Banana Parallax: Planning, Identity & Copy

> Back to [SKILL.md](../SKILL.md) | Canonical router & contrast QA: [engine-router-and-qa.md](engine-router-and-qa.md)

## 1. Plan the Whole Frame Before Generating Anything

Unless specified otherwise, plan **5 to 6 full-bleed chapters**: an opening
cinema cover, at least **3 distinct middle story chapters**, and a closing
finale. Draft a **Shot, Sightline & Continuity Plan** before prompting or
coding:

1.  **Full-Bleed Opening Cover (Giant Z-Sandwiched Title + Zero Top Chrome at `p = 0`):**
    -   **Zero header chrome at `p = 0`:** Keep top controls hidden (`opacity: 0;
        visibility: hidden; pointer-events: none` + `inert`) on arrival. Once
        scroll starts (`p > 0.025`), reveal only a transparent, bar-free corner
        header with generous top padding: **wordmark top-left** and **`1-2`
        primary CTA buttons top-right** (opening native `<dialog>` modals). Skip
        chapter-jump nav links and floating pill bars unless explicitly requested.
    -   **Monumental Z-Sandwiched Cover Title:** Place a giant cover title
        (`clamp(3.5rem, min(11vw, 18dvh), 11rem)`) **inside the shared layer
        stack, sandwiched in Z-order between `z-scene` (behind) and `z-mid` /
        `z-near` (in front)**. Letting a crisp foreground silhouette (archway,
        ridge, monolith, product bottle, foliage) partially overlap the lower or
        outer letters while keeping the title readable creates instant 2.5D
        depth on frame one.

2.  **3 Real Depth Planes Per Scene (`z-scene` + `z-mid` + `z-near`), Explicit `%`-Zones & `21:9` Panorama Option:**
    Target **3 distinct visual image planes** on the cover and most chapters
    (2 planes only for tight macro beats). Choose **`16:9` vertical scroll**
    (default) or **`21:9` panoramic horizontal scroll** for wide sweeping
    narratives, and budget **explicit `%`-zone occupancy** in every foreground
    prompt (e.g. `"occupy ONLY the bottom 30% of the frame, upper 70% solid
    #FF00FF / transparent"`, `"left 25% flank only"`, `"center 32% column"`) so
    stacked planes never collide:
    -   **`z-scene` / `z-far`:** Complete photographic world encoding the open
        hero sightline, calm copy pocket, and understated foreground anchor zones.
    -   **`z-mid`:** Grounded closer subject bled off the bottom/side edge in an
        open counter-balance `%`-zone, drifting faster than `z-scene`.
    -   **`z-near`:** Near-lens framing `0.5-2m` from the camera along `1-2`
        outer borders or an aperture shell, drifting `2x-3x` faster than
        `z-scene` with opposing fine-pointer parallax and optional shallow bokeh.
    -   **Open copy pocket:** Reserve a calm, low-detail area tall enough to
        hold headline + body + **last line of text/CTA** cleanly on both
        `1440x900` (`16:10`) and `1366x768` (`16:9`), with generous margin
        rather than hugging corners by default.

3.  **Mix Within-Scene Depth Mechanisms:**
    -   *Window / aperture split:* Foreground interior, doorway, or canopy
        (`z-near` with transparent opening) over a distant `z-far` world.
    -   *Near-lens edge framing:* Close elements along `1-2` outer `%`-margins.
    -   *Midground subject separation:* Compose `z-scene` without the closest
        grounded object; isolate that subject onto `z-mid` bled off the bottom.

4.  **One-Way Physical Transitions & Optional Optical Focus:** Carry momentum in
    one physical direction between chapters and ensure every moving foreground
    layer clears `100%` of the viewport before culling:
    -   *Zoom forward* through an existing doorway/canopy until it clears.
    -   *Lateral/vertical wipe behind a solid foreground prop* (column, trunk,
        stone pier, ledge): keep both plates at `opacity: 1` and lock incoming
        `clip-path` strictly inside the opaque spine so zero double-exposure
        ghosting occurs.
    -   *Lift an overhead prop* already at the top edge, *part symmetrical
        doors/shutters*, or execute a *pure pan/tilt* across shared sky/water.
    -   *Selective optical focus (`1-3` beats, optional):* Softly rack-focus
        (`filter: blur(...)`) a close foreground or busy background behind a
        reading beat, resetting `el.style.filter = "none"` once blur nears zero.

--------------------------------------------------------------------------------

## 2. Craft Subject-Authentic Identity, Typography & Copy

Design the visual system freshly from first principles for the subject:

-   **Copyright-safe inspiration intake:** Distill user moodboards into a
    1-sentence text **Style Anchor** (medium, surface, palette, light). Pass
    `--ref` only with your own generated scene plates or user-owned assets.
-   **Subject-authentic typography:** Match the font voice to the subject
    (neo-grotesk, condensed poster, slab serif, high-contrast serif, humanist
    sans) and vary chapter alignment (left, right, centered, bottom-third)
    according to each image's calm negative space.
-   **Warm, direct human copy:** Open every beat directly with a natural `4-8`
    word headline + `1-2` concrete sentences explaining why it matters (never
    narrate what is already obvious in the photo).
-   **Natural contrast & closed-loop self-healing first:** Pair high-contrast
    ink with calm negative space (`45-55%` uncluttered frame) and default to
    `text-shadow: none`. When `check-contrast` flags a busy text pocket, first
    self-heal the plate via Path 0 `image-generator` (`send_message` +
    `ImagePaths: [failing_plate]` + Keep Clause) to calm only that region; fall
    back to a generously feathered `::before` `radial-gradient(closest-side,
    ...)` veil only if edits or repositioning are unsuitable (reserve
    `text-shadow` as a rare verified fallback).
