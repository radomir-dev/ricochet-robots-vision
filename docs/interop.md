# Interop with kevincox/ricochetrobots

The reference solver this project is meant to interoperate with lives at
<https://gitlab.com/kevincox/ricochetrobots> (Apache-2.0, Rust + WASM), with a live
instance at <https://ricochetrobots.kevincox.ca>. Its URL fragment `#s=…` carries a
whole game in the compact binary format described below.

Our solver (`src/solver/`) is an independent 4-robot BFS; nothing is ported from that
project. The format matters only so a scanned board can be handed over to the reference
solver and its solutions read back.

## `#s=` payload

URL-safe Base64, no padding, decoding to a raw byte buffer. A 16×16 board has no
mirrors produces 75 bytes; the 122-character example decodes to 91 bytes because it
contains 8 mirrors.

| Offset | Size      | Field                                                         |
| ------ | --------- | ------------------------------------------------------------- |
| 0      | 1         | board width (`16`)                                            |
| 1      | 1         | board height (`16`)                                           |
| 2      | 32        | `horizontal_walls[0..15]`, one `u16` little-endian per column |
| 34     | 32        | `vertical_walls[0..15]`, one `u16` little-endian per row      |
| 66     | 1         | mirror count                                                  |
| 67     | 2 × count | per mirror: position byte, mirror byte                        |
| …      | 1         | robot count (`5`)                                             |
| …      | 5         | robot positions in colour order                               |
| …      | 2         | target: position byte, robot index byte                       |

Walls are bit planes, not two bits per cell:

- `horizontal_walls[x]` bit `y` is the wall above `(x, y)`; bit `y + 1` is the wall below.
- `vertical_walls[y]` bit `x` is the wall left of `(x, y)`; bit `x + 1` is the wall right.
- The shift wraps at 16 (`u16::rotate_left`), and bit 0 is always set because it is the
  outer border, so the far edge of the last row/column reads as walled without a 17th bit.

Position byte: `(x << 4) | y`.

Robot index: `0` black, `1` red, `2` green, `3` yellow, `4` blue. All five robots are
always written, including colours not on the board. Target robot `255` means any robot.

Mirror byte: bit 7 left-leaning, bits 0–5 robot colour (`0x00` is a plain mirror).

## Example

`https://ricochetrobots.kevincox.ca/#s=EBAJIAEAEQQhAAEAQYAJAIELgQMJQAEBgQADEAEgAQRBAiEEASCBBAECCQABACEIgQOBBwUACUCBAAEgAQRBAIEICEHEY8PkwoVDSEHJwh3E3sEFDEBiKurcAg`

Decodes to exactly 91 bytes: 8 mirrors, five robots at black `(0,12)`, red `(4,0)`,
green `(6,2)`, yellow `(2,10)`, blue `(14,10)`, target `(13,12)` for green. This is the
site's default demo game, not a stored puzzle.

## Mapping to our model

Our `Board` stores the transpose: `hWalls[row]` bit `x` and `vWalls[col]` bit `y`, with
bounds treated as walls instead of stored border bits. Converting therefore folds row 16
and column 16 into bit 0 (`bit row & 15`) and always sets bit 0, which is the shared outer
border.

Mirrors are not detected from the photo: they are part of the quarter tile, so the four
matched quarters carry their two mirrors each, rotated into board coordinates the same
way as walls (the lean flips on odd quarter rotations).

The target position is the cell of the detected centre symbol, not the board centre: a
symbol sits inside one cell of the centre block, and which one moves with the quarter
rotation. A vortex is `robot = 255` (any), otherwise the robot index of its colour.

Round-trip check: feeding our payload to the reference `Game::identify_quadrant` returns
exactly the four quarters we recognised, mirrors included.

## Reference solver

`vendor/ricochetrobots/` is Kevin Cox's crate built for the web
(`cargo build --release --target wasm32-unknown-unknown`, then
`wasm-bindgen --target web`), Apache-2.0. `src/solver/reference.ts` loads it and
runs `execute({ Solve: compact })`, which is what the review page reports as the
solution length. Rebuild it whenever the upstream solver changes.
