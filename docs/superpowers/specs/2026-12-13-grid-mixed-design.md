# Grid "Mixed" arrangement — design (M13)

## Intent

Grid mode only offers equal-size cells (with Horizontal / Vertical for 2–3
images). The owner wants layouts where some photos take two grid spots — e.g.
3 images as one tall photo beside two stacked ones — and, more generally, to
choose *how many* photos are doubles. Goal: try it on a feature branch and
feel it before deciding what ships.

## Goals / non-goals

- Goal: a **Mixed** arrangement where the user picks the number of big
  (double) images, their shape (tall or wide) and which side they sit on.
- Goal: every offered setting produces a gap-free layout — no holes, no
  refused clicks.
- Goal: existing Horizontal / Vertical / standard layouts and saved settings
  behave exactly as before.
- Non-goal: freeform spans of 3+ spots, or per-cell drawing of the grid.
- Anti-goal: a control that can produce a broken or partly empty grid.

## Approaches

| | Approach | Trade-off |
|---|---|---|
| A | **Hand-drawn presets** — "Mixed" is one fixed layout per image count | Quickest; no choice of how many doubles; only the layouts drawn |
| **B** | **Doubles as a setting** (picked) — Big images count, Tall/Wide, Flip; the app solves the grid | Matches "select x number of double images"; always tiles; which photo is big is set by drag-reordering into a big slot |
| C | **Per-cell toggle** — select a cell, mark it Tall/Wide/Single | Most direct, but many combinations can't tile (4 images + 1 double = 5 spots) and the grid reshuffles on every press |

The owner picked **B**, and asked that A and C stay on record to test later.
Both sit on the same span geometry B introduces: A would be a table of
`mixedLayout()`-shaped results, C a different way of choosing which cells span.

## Design (B)

**Geometry.** A mixed grid is a C×R lattice (each side ≤ 4). Tall bigs span
two rows; the rows are paired into *bands*, and in each band a big takes a
full column while small cells stack two to a column. So for n images with k
bigs: `n + k = C·R`, R even, and `n − k` even. Bigs are spread across bands
as evenly as possible, bands alternate sides (staggered), and **Flip** mirrors
the whole thing. **Wide** is the same solution transposed (bigs span two
columns; Flip then swaps top/bottom). When several lattices fit, the one whose
small cells are closest to square on the current canvas ratio wins. Cells are
numbered in reading order (top-left first).

**Coverage** (Big images offered per count): 3→1 · 4→2 · 5→1,3 · 6→2 ·
7→1,5 · 8→4 · 9→3,7 · 10→2,6 · 11→1,5 · 12→4. Counts 1–2 have no Mixed.

**UI.** The Arrangement section shows for every count that has a choice:
`Horizontal | Vertical | Mixed` for 2–3, `Standard | Mixed` for 4–12. Mixed
reveals **Big images** (only valid counts), **Big shape** Tall/Wide and
**⇄ Flip**. The Cells list marks big cells. Which photo is big: drag it into
a big slot with the existing reorder grip.

**Behaviour.** Any Mixed change is a geometry change: filled cells re-centre
their crop at the new cell shape (as count/ratio changes already do).
`G.mixed = { bigs, shape, flip }` persists with the other grid settings; an
invalid saved combination falls back to the first valid one.

## Left to the builder

Exact tie-breaks between equally square lattices; the big-cell marker glyph.
