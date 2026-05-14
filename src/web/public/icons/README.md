# PWA icons

PHASE-18a expects 3 icons referenced by `/manifest.json`:

| File | Size | Purpose |
|------|------|---------|
| `icon-192.png` | 192×192 | Default home-screen icon |
| `icon-512.png` | 512×512 | High-resolution / splash screen |
| `icon-maskable-512.png` | 512×512 | Adaptive (Android) — safe zone in centre |

**Generate**: run a single source PNG (≥512px) through https://maskable.app or a Sharp script.

**Brand colour**: `#7c6aef` background. Logo white/light.

These files are intentionally absent in git — replace placeholders before
production deploy. Without them, the PWA install prompt may still fire but
the icon will be the browser default.
