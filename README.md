# Tung Ngo - Software Developer Portfolio

Welcome to the repository of my professional portfolio website. This site covers my
background, education, co-op experience, projects and contact information.

## Structure

| Path | Purpose |
| --- | --- |
| `index.html` | Redirect from the repo root to the site. |
| `404.html` | Not-found page, served by GitHub Pages across the site. |
| `sitemap.xml` | For submitting to Google Search Console. |
| `html/home.html` | The site itself. |
| `html/style.css` | All styling: theme tokens, the CSS sky, layout, print and responsive rules. |
| `html/main.js` | Navigation, loading screen, slideshow, lazy video, marquee, theming, scroll effects. |
| `html/posters/` | First-frame stills, shown inside the monitor until a clip loads. |
| `html/icons/` | Technology logos (PNG and SVG). |

No build step and no runtime dependencies - open `html/home.html` in a browser.

## Features

- **CSS-only animated sky.** The hero background is drawn entirely in CSS: a drifting, twinkling starfield and a moon at night, a glowing sun and slow-moving clouds by day. No image files, no canvas, no WebGL.
- **Dynamic day/night mode.** The switch flips a `night-mode` class on `<body>`; the palette lives in CSS custom properties and the choice persists in `localStorage`.
- **Sticky navigation.** Transparent over the hero, solid once you scroll, with the active section underlined as you go and a hamburger menu on small screens.
- **Reading progress bar** across the top, and a back-to-top button once you are a screen down.
- **Experience timeline.** Co-op and freelance history with the stack used in each role.
- **Scrolling technology marquee.** Two rows drifting in opposite directions, paused on hover. Icons whose file is missing are dropped at runtime, so adding a new icon is just adding the file.
- **Interactive portfolio.** Alternating project cards with poster frames, links to the code and live previews.
- **Odin slideshow.** Arrow keys when it is on screen, swipe on touch devices, and clickable dots.
- **Lazy video loading.** Project clips are fetched only when they scroll into view and pause when they leave.
- **Responsive design.** Breakpoints at 1024px, 900px and 480px.
- **Accessible.** Skip link, visible focus rings, real buttons for the carousel dots, `aria-current` on the active section, and labelled controls.
- **Reduced motion.** Every animation is disabled, and smooth scrolling turned off, for visitors who ask for that in their OS settings.
- **Print stylesheet.** Chrome, hero and media are dropped so the page prints as a readable CV.
- **Structured data.** A schema.org `Person` block and a proper 1200x630 link-preview card.

## Adding a technology icon

Drop a square PNG or SVG into `html/icons/` using the exact filename referenced in the
marquee inside `html/home.html`. Nothing else needs to change - a missing file is
removed from the row automatically, and the row reflows once the file exists.

## Regenerating derived assets

`html/posters/*.jpg`, `html/image-of-me.webp` and `html/og-image.jpg` are generated with
ffmpeg from `html/projects-videos/*.mp4` and `html/image-of-me.png`. The source PNG is
kept in the repo for that reason even though the page no longer loads it.

## Technologies Used

- **HTML** - For structuring the web pages.
- **CSS** - For styling, layout and all animation.
- **JavaScript** - For the interactive elements.

## References
- Technology logos from [Devicon](https://devicon.dev) (MIT) and [Simple Icons](https://simpleicons.org) (CC0)
- Remaining icons, the monitor frame and the portrait were taken from or made in Canva
