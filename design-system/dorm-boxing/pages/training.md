# DORM / BOX · Light training studio

Updated 2026-10-04 in response to the user's request for a brighter, simple interface with portfolio-quality motion graphics. This page specification supersedes the original dark fitness palette in MASTER.md. The light palette also applies to records, reports, and data pages.

## Direction

- Warm off-white background `#f7f7f2`, paper surfaces `#fffefa`, dark olive ink `#242720`.
- Burnt orange `#c64d2c` for primary actions; sage and lavender reserved for illustrations.
- Korean system sans-serif for clear local rendering; no network font dependency.
- Spacious header, three compact illustrated mode cards, dominant training area, lightweight setup column.
- Stance, camera selection, overlays, sound and guard coach remain available under one native details disclosure.
- Selected modes have a border, visible selection marker, and aria-pressed state.

## Original artwork and motion

- `src/art.ts`: original SVG gloves, shoes, headgear and orbital corner mark.
- `src/arena.ts`: original Canvas mitts with leather shading and stitching, footwork shoes, sparring robot.
- 440ms mode arrival, subtle idle motion, actual scored-hit recoil, transient outcome label, state-driven guard/punch/evade animation.
- UI reveals use 240–500ms opacity/transform transitions; cue transitions only run when the instruction changes.
- CSS and Canvas respect prefers-reduced-motion. Gameplay timing and collision rules are unchanged.

## References

- [FightCamp at home](https://joinfightcamp.com/at-home): inspected live page and screenshot for strong type hierarchy and training emphasis.
- [FightCamp training paths](https://blog.joinfightcamp.com/for-members/learn-the-basics-of-boxing-kickboxing/): reviewed mode and skill-level organization.
- [Freeletics Training Journeys](https://www.freeletics.com/en/blog/posts/update-freeletics-training-journeys/): reviewed guided setup and session progression.

Reference imagery, logos and UI assets were not copied. All in-app artwork is original code-native SVG/Canvas.
