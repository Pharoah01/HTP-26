# HackThePlanet Frontend Theme & Preferences

## Stack
- React 18 + Vite (no router library — custom SPA via pushState/popstate)
- No CSS framework — pure custom CSS in `src/styles.css`
- Fonts: `"Press Start 2P"` (Google Fonts, headings/counters), `ui-monospace` stack for body
- Font import in `index.html`: `https://fonts.googleapis.com/css2?family=Press+Start+2P&display=swap`

## Theme: TUI / Terminal / Cyberpunk
Dark background, purple/violet accent, monospace fonts, sharp corners (`border-radius: 0` on most elements), grid-line background overlay, scanline effect, frame corners on hero cards.

## CSS Variables
```css
:root {
  --bg: #0a0714;
  --line: #2e2350;
  --line-2: #5f3ac7;
  --text: #f4f0ff;
  --muted: #c6b8e8;
  --purple: #6f35ff;
  --purple-2: #9b7dff;
  --cyan: #ffffff;
  --lime: #6f35ff;
  --lime-soft: rgba(111, 53, 255, 0.22);
}
```

## Key Design Tokens
| Token | Value |
|---|---|
| Background | `#0a0714` |
| Primary accent | `#6f35ff` (--purple) |
| Secondary accent | `#9b7dff` (--purple-2) |
| Text | `#f4f0ff` |
| Muted text | `#c6b8e8` |
| Border subtle | `#2e2350` |
| Border accent | `#5f3ac7` |
| Card bg | `rgba(18, 12, 36, 0.9)` |
| Topbar bg | `rgba(13, 9, 25, 0.92)` |

## Typography
- Headings (h1, h2, h3), `.countdown-value`, `.neo-stat`, `.neo-icon`: `"Press Start 2P", monospace`
- Body: `ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace`
- Base: `html { font-size: 18px }`, `body { font-size: 15px }`
- h1: `clamp(1.8rem, 5vw, 3.2rem)`, uppercase, letter-spacing 0.06em
- h2: `clamp(1.12rem, 2.8vw, 1.55rem)`, color `var(--purple-2)`, uppercase
- h3: `1rem`, uppercase
- All headings + buttons: uppercase, letter-spacing

## Layout
- Container: `width: min(1100px, 92vw); margin: 0 auto;`
- Page grid gap: `2.2rem` (`.neo-page`: `2.6rem`)
- Cards: `border-radius: 0`, `border: 1px solid var(--line-2)`, `background: rgba(18, 12, 36, 0.9)`, `padding: 1.08rem`, no box-shadow

## Background Overlay (grid lines)
```css
.bg-overlay {
  position: fixed; inset: 0; z-index: -1; pointer-events: none;
  background-image:
    linear-gradient(to right, rgba(155, 125, 255, 0.08) 1px, transparent 1px),
    linear-gradient(to bottom, rgba(155, 125, 255, 0.08) 1px, transparent 1px);
  background-size: 26px 26px;
}
```

## Scanline Effect
```css
.scanline { position: relative; overflow: hidden; }
.scanline::after {
  content: ""; position: absolute; inset: 0; pointer-events: none;
  background: repeating-linear-gradient(
    to bottom,
    rgba(255,255,255,0.024), rgba(255,255,255,0.024) 1px,
    transparent 1px, transparent 5px
  );
}
```

## Frame Corners (decorative, used on hero/cta cards)
```css
.frame-corner { position: absolute; width: 26px; height: 26px; border-color: var(--purple); border-style: solid; z-index: 4; opacity: 0.75; }
.frame-tl { top:10px; left:10px; border-width: 2px 0 0 2px; }
.frame-tr { top:10px; right:10px; border-width: 2px 2px 0 0; }
.frame-bl { bottom:10px; left:10px; border-width: 0 0 2px 2px; }
.frame-br { bottom:10px; right:10px; border-width: 0 2px 2px 0; }
```
Usage in JSX:
```jsx
<span className="frame-corner frame-tl" aria-hidden="true" />
<span className="frame-corner frame-tr" aria-hidden="true" />
<span className="frame-corner frame-bl" aria-hidden="true" />
<span className="frame-corner frame-br" aria-hidden="true" />
```

## Buttons
- `border-radius: 0`, uppercase, letter-spacing 0.08em, font-weight 700, padding `0.78rem 1.15rem`
- Primary: `background: var(--purple)` (`#6f35ff`), color `#fff`, no box-shadow
- Secondary: transparent bg, `border-color: var(--line-2)`, color `var(--text)`
- Disabled: opacity 0.55, cursor not-allowed, pointer-events none

## Navigation (Topbar)
- Sticky (`top: 0.5rem`), `border-radius: 0`, `border-color: var(--line-2)`, `background: rgba(13, 9, 25, 0.92)`
- Nav links: uppercase, letter-spacing 0.08em, font-size 1rem, color `var(--purple-2)`
- Mobile (`≤760px`): topbar unsticky, stacked column, nav links get border + border-radius 8px

## Interactive Tiles
```css
.interactive-tile {
  transition: transform 130ms ease, border-color 130ms ease, box-shadow 130ms ease, background-color 130ms ease;
}
.interactive-tile:hover {
  transform: translateY(-3px);
  border-color: var(--line-2);
  box-shadow: 0 10px 22px rgba(58,35,100,0.35);
  background: #141327;
}
.interactive-tile:active { transform: translateY(0); }
```

## Page Transition
```css
.page-enter { animation: pageIn 320ms ease; }
@keyframes pageIn {
  from { opacity: 0; transform: translateY(6px); }
  to   { opacity: 1; transform: translateY(0); }
}
```

## Responsive Breakpoints
- `920px`: single-column grids, event layout stacks
- `760px`: font-size 16px, topbar unsticky/stacked, nav centered
- `480px`: font-size 15px, countdown 2-col, smaller frame corners (18px)

## Routing (custom, no library)
- `src/utils/router.js`
  - `getRouteFromPath(path)` → `{ page, slug }`
  - `navigateTo(path)` → pushState + dispatch popstate
- Routes: `/` → home, `/events` → events list, `/events/:slug` → event detail, `/contact` → contact
- `App.jsx` listens to `popstate`, re-renders on route change

## SEO Utility
- `src/utils/seo.js`: `updateSeo({ title, description, image, type, path, keywords, structuredData })`
- Dynamically updates `<title>`, canonical link, og:*, twitter:*, robots meta, JSON-LD structured data

## Component Structure
```
src/
  App.jsx                          — root: routing + SEO
  main.jsx                         — ReactDOM.createRoot
  styles.css                       — all styles (single file)
  data/events.js                   — static data (→ replace with API calls)
  pages/
    HomePage.jsx                   — hero, countdown, CTA sections
    EventsPage.jsx                 — poster card grid
    EventPage.jsx                  — event detail + rules + register
    ContactPage.jsx                — contact channels
  components/
    layout/
      MainHeader.jsx               — sticky topbar + nav
      UniversityStrip.jsx          — university logo strip below topbar
    common/
      ButtonLink.jsx               — styled anchor button (wraps InternalLink)
      InternalLink.jsx             — SPA-aware anchor (intercepts pushState)
    events/
      EventDetailsGrid.jsx         — date/time/venue/format/prize grid
      EventCard.jsx                — compact event list item
  utils/
    router.js
    seo.js
```

## Assets (public/)
- `logo.PNG` — event logo (favicon + nav brand)
- `dome_bama.PNG` — university building image (UniversityStrip)
- `Sathyabama_logo.svg` — university SVG logo
- `posters/` — event poster images

## Notable CSS Classes Reference
| Class | Purpose |
|---|---|
| `.neo-hero` | Main hero card with gradient + scanline |
| `.neo-cta` | CTA card with pink/purple gradient |
| `.neo-countdown` | Countdown section card |
| `.neo-kicker` | Small uppercase label above headings |
| `.glow-title` | h1 with purple text-shadow glow |
| `.home-dept-line` | "Dept presents" line, Press Start 2P font |
| `.card` | Base card style |
| `.card-glow` | Card with stronger glow/shadow |
| `.scanline` | Adds scanline overlay via ::after |
| `.frame-corner` | Decorative corner brackets |
| `.interactive-tile` | Hover lift + border highlight |
| `.event-poster-card` | Poster card with hover overlay |
| `.event-poster-overlay` | Gradient overlay on poster (hover reveal) |
| `.event-pill` | Tag pill on event detail page |
| `.event-tag` | Tag badge on cards |
| `.event-open` | "Open Details" badge |
| `.btn-primary` | Purple filled button |
| `.btn-secondary` | Outlined button |
| `.btn-disabled` | Disabled state |
| `.page-enter` | Page fade-in animation |
| `.bg-overlay` | Fixed grid-line background |
| `.container` | Max-width centered wrapper |
| `.section-head` | Section heading + subhead block |
| `.hero-kicker` | Pill-style kicker label |
| `.subhead` | Muted paragraph below headings |
