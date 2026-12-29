# ReWear Connect Design System

Generated with **ui-ux-pro-max** guidance and adapted for a sustainable local clothing donation & distribution platform (`Accessible & Ethical` style + warm forest-green sustainability palette).

## Semantic Tokens (`client/src/index.css`)

| Role | Token | Value | Contrast / Notes |
| --- | --- | --- | --- |
| Background | `--rw-bg` | `#f7f5f0` | Warm linen canvas |
| Surface | `--rw-surface` | `#ffffff` | Cards, navbar, forms |
| Primary | `--rw-forest` | `#1f5a45` | White text contrast >= 7.8:1 |
| Primary Dark | `--rw-forest-dark` | `#153e2f` | Hover/active & focus contrast |
| Primary Soft | `--rw-forest-soft` | `#e4efe9` | Soft pills, selected match |
| Accent / CTA | `--rw-clay` | `#b85324` | Hero primary CTA |
| Accent Soft | `--rw-clay-soft` | `#fbeee7` | Need quantity pills (`#8a3813` ink) |
| Ink | `--rw-ink` | `#1a211e` | Body text |
| Muted | `--rw-muted` | `#4b5550` | >= 6.4:1 on linen, >= 7:1 on white |
| Border | `--rw-border` | `#dad6cc` | Subtle surface separation |
| Focus Ring | `--rw-focus` | `#1f5a45` | `3px solid` with `2px` offset |

## Typography

- **Headings**: `Fraunces` (editorial warmth, `text-wrap: balance`)
- **Body / Controls / Tables**: `DM Sans` (clean readability, `tabular-nums` on impact counters)

## Accessibility & UX Checklist

- [x] Skip to main content link (`#main-content`)
- [x] Crisp inline SVG icons (no emojis as UI icons)
- [x] `3px` high-contrast `:focus-visible` outlines on interactive controls
- [x] `prefers-reduced-motion: reduce` respected globally
- [x] `44px` minimum touch targets on primary action buttons (`.btn-lg`, `.rw-touch-btn`)
- [x] Compact badges use `white-space: nowrap` and include non-color dot indicators
- [x] Semantic `<button aria-pressed>` for selectable match cards (no `<div onClick>`)
- [x] Explicit `htmlFor` / `id` associations and `role="alert"` / `aria-live="polite"` regions
- [x] Visible OpenStreetMap attribution on all Leaflet maps
- [x] Contextual notification badge label (`Notifications, N unread`) + `Escape` dismissal
