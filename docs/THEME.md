# Hack The Planet — Theme & Design System

## Overview

The platform follows a **cyberpunk / retro-futuristic** aesthetic inspired by hacker culture, terminal interfaces, and 80s sci-fi. The design is dark-first with electric purple accents, grid backgrounds, scanline overlays, and pixel typography.

---

## Color Palette

### Core Colors

| Token | Hex | Usage |
|-------|-----|-------|
| `bg` | `#0a0714` | Page background (deep space black-purple) |
| `surface` | `rgba(18,12,36,0.9)` | Card/panel backgrounds with transparency |
| `border` | `#2e2350` | Default borders, dividers |
| `border-accent` | `#5f3ac7` | Highlighted borders, card edges |
| `purple` | `#6f35ff` | Primary brand color, buttons, glows |
| `purple-2` | `#9b7dff` | Secondary purple, headings, hover states |
| `muted` | `#c6b8e8` | Subdued text, descriptions |
| `text` | `#f4f0ff` | Primary text (near-white with purple tint) |

### CSS Custom Properties

```css
:root {
  --bg: #0a0714;
  --line: #2e2350;
  --line-2: #5f3ac7;
  --text: #f4f0ff;
  --muted: #c6b8e8;
  --purple: #6f35ff;
  --purple-2: #9b7dff;
  --lime-soft: rgba(111, 53, 255, 0.22);
}
```

### Status Colors (from Tailwind defaults)

| Status | Color | Usage |
|--------|-------|-------|
| Success / Open | `green-400` | Registration open, attendance confirmed |
| Warning / Limited | `yellow-400` | Capacity filling, pending states |
| Danger / Full | `red-400` | Capacity full, errors, cancelled |
| Info / Cyan | `sky-300` | Informational badges |
| Neutral | `muted (#c6b8e8)` | Closed, disabled states |

---

## Typography

### Font Stack

| Type | Font | Usage |
|------|------|-------|
| **Pixel** | `"Press Start 2P"` | Headings, buttons, badges, kickers |
| **Mono** | `ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas` | Body text, inputs, data |

### Heading Hierarchy

```css
h1 { font-pixel, uppercase, tracking-wide, text-3xl → text-5xl }
h2 { font-pixel, uppercase, tracking-wide, text-lg → text-2xl, color: purple-2 }
h3 { font-pixel, uppercase, text-base }
```

### Body Text

- Base font size: `15px`
- HTML root: `18px`
- Mobile inputs: forced `16px` to prevent iOS zoom

---

## Visual Effects

### Grid Background

The entire page has a subtle purple grid overlay:

```css
background-image:
  linear-gradient(to right, rgba(111,53,255,0.07) 1px, transparent 1px),
  linear-gradient(to bottom, rgba(111,53,255,0.07) 1px, transparent 1px);
background-size: 32px 32px;
```

### Scanline Overlay

CRT-style horizontal lines on cards and posters:

```css
.scanline::after {
  background: repeating-linear-gradient(
    to bottom,
    rgba(255,255,255,0.024) 0, rgba(255,255,255,0.024) 1px,
    transparent 1px, transparent 5px
  );
}
```

### Frame Corners

Decorative corner brackets on hero sections and cards:

```css
.frame-corner { border-purple, opacity-75, 24x24px }
/* Positioned: top-left, top-right, bottom-left, bottom-right */
```

### Glow Effect

Title text shadow for emphasis:

```css
.glow-title { text-shadow: 0 0 24px rgba(111,53,255,0.4); }
```

---

## Component Styles

### Cards

```css
.card {
  border: 1px solid #5f3ac7;
  background: linear-gradient(135deg, rgba(28,18,52,0.82), rgba(14,10,30,0.92));
  backdrop-filter: blur(12px);
  box-shadow: 0 4px 24px rgba(0,0,0,0.4), inset 0 0 0 1px rgba(111,53,255,0.08);
}
```

### Interactive Tiles

Hover state lifts the element and intensifies the purple glow:

```css
.tile:hover {
  transform: translateY(-2px);
  border-color: #9b7dff;
  box-shadow: 0 12px 32px rgba(111,53,255,0.22);
  background: linear-gradient(135deg, rgba(40,24,72,0.9), rgba(20,14,40,0.95));
}
```

### Buttons

| Variant | Style |
|---------|-------|
| **Primary** | `bg-purple, border-purple, text-white, font-pixel, uppercase` |
| **Secondary** | `bg-transparent, border-border-accent, text-text` |
| **Danger** | `bg-red-900, border-red-700, text-red-100` |

All buttons use `font-pixel`, `uppercase`, `tracking-widest`, and `text-sm`.

### Inputs

```css
.input {
  background: #0a0714;
  border: 1px solid #2e2350;
  color: #f4f0ff;
  font-family: monospace;
  /* Focus: border-purple-2, ring-1 ring-purple */
}
```

### Badges

```css
.badge        { border-border-accent, text-muted, bg-surface }
.badge-purple { border-purple, text-purple-2 }
.badge-green  { border-green-700, text-green-400 }
.badge-red    { border-red-700, text-red-400 }
.badge-yellow { border-yellow-700, text-yellow-400 }
.badge-cyan   { border-sky-600, text-sky-300 }
```

---

## Animations

| Name | Duration | Effect |
|------|----------|--------|
| `page-in` | 320ms | Fade up (translateY 6px → 0, opacity 0 → 1) |
| `pulse-slow` | 3s | Gentle pulse for live indicators |
| Card hover | 160ms | translateY(-4px) + border glow |
| Poster zoom | 400ms | scale(1.04) on image hover |

---

## Layout Patterns

### Page Structure

```
┌─────────────────────────────────────┐
│  Navbar (fixed, backdrop-blur)      │
├─────────────────────────────────────┤
│                                     │
│  Content (max-w-5xl, mx-auto)       │
│  ┌─────────────────────────────┐    │
│  │  Card with frame corners    │    │
│  │  ┌─────────────────────┐    │    │
│  │  │  Kicker label        │    │    │
│  │  │  Heading (glow)      │    │    │
│  │  │  Content             │    │    │
│  │  └─────────────────────┘    │    │
│  └─────────────────────────────┘    │
│                                     │
├─────────────────────────────────────┤
│  Footer (minimal)                   │
└─────────────────────────────────────┘
```

### Responsive Breakpoints

- Mobile: single column, stacked cards
- Tablet (sm/md): 2-column grids
- Desktop (lg+): multi-column layouts, side-by-side panels

---

## Design Principles

1. **Dark-first** — No light mode. The dark background is integral to the cyberpunk aesthetic.
2. **Purple is the accent** — Every interactive element traces back to the purple spectrum.
3. **Pixel font for identity** — "Press Start 2P" gives the hacker/retro feel. Used sparingly for headings and buttons.
4. **Monospace for data** — All body text, inputs, and data displays use monospace for the terminal aesthetic.
5. **Subtle motion** — Hover lifts, page fades, and glow transitions. Nothing flashy or distracting.
6. **Grid + scanlines** — Background grid and CRT scanlines reinforce the digital/matrix theme.
7. **Glassmorphism cards** — Semi-transparent backgrounds with backdrop blur for depth.
8. **No rounded corners** — Sharp edges throughout for the angular, technical look.

---

## Tailwind Configuration

The full custom theme extends Tailwind with project-specific tokens:

```js
// tailwind.config.js
theme: {
  extend: {
    colors: {
      bg: '#0a0714',
      surface: 'rgba(18,12,36,0.9)',
      border: '#2e2350',
      'border-accent': '#5f3ac7',
      purple: '#6f35ff',
      'purple-2': '#9b7dff',
      muted: '#c6b8e8',
      text: '#f4f0ff',
    },
    fontFamily: {
      mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace'],
      pixel: ['"Press Start 2P"', 'monospace'],
    },
  },
}
```
