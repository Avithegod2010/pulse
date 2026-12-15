# Community themes

Shareable Pulse theme files. Each one is a small JSON document you can import in
**Settings → Appearance → Import JSON** (no build step needed). Imported themes are saved
locally in your browser, can be edited further in the custom theme studio, and exported again.

## Format

```json
{
  "version": 1,
  "name": "Nordic Dusk",
  "base": "ocean",
  "mode": "dark",
  "surface": "#0B1220",
  "accent": "#88C0D0"
}
```

| Field | Rules |
| --- | --- |
| `version` | `1` (optional; anything else is rejected) |
| `name` | 1–32 characters, shown in the theme picker |
| `base` | One of the eight presets: `dark`, `light`, `ocean`, `forest`, `ember`, `plum`, `sand`, `paper`. Supplies text and status colours for the selected mode. |
| `mode` | `dark` or `light` |
| `surface` | `#RRGGBB` background / surface tone |
| `accent` | `#RRGGBB` accent colour (primary buttons, links, charts, focus) |

Pulse builds the full palette from these five values (panels, borders, hover states, chart
fills, status tints, scrollbars) and contrast-corrects text, muted copy and accent links so
normal text stays readable.

## Included examples

- `nordic-dusk.json` — cool blue-grey dark theme with an icy cyan accent
- `matcha-latte.json` — warm light theme with a deep matcha green accent
- `sunset-drive.json` — aubergine dark theme with a coral-orange accent

To share your own, export it from the theme picker (**Export theme JSON**) and open a pull
request adding the file here. Only include colour values and a name — never personal data.
