# h1la-playground

An interactive Hebrew (RTL) personal playground and portfolio website where each project appears as a tactile, draggable shape you can explore and click to open.

## Highlights

- **Interactive project playground:** Every project renders as a distinct colored shape that visitors can drag, play with, and click to inspect in an overlay card.
- **Light & dark theme:** Respects `prefers-color-scheme` and persists user preference in `localStorage`.
- **Custom visual details:** Animated typing hero title, subtle film-grain backdrop, hand-drawn SVG accents, custom walking-cat cursor, and [Tabler Icons](https://tabler.io/icons).
- **Zero-build static stack:** Pure HTML, CSS, and vanilla JavaScript — no bundler or framework required.

## Featured Projects

| Project | Description | Stack | Links |
| --- | --- | --- | --- |
| **Shared Cart** | Shared shopping lists for families and roommates | PHP, SQL | [Live](https://sharedcart.h1la.com/) · [GitHub](https://github.com/HBLCODE28/SharedCart) |
| **DPSAC** | Personal music recommendation system using YAMNet & transfer learning (93% blind-test accuracy) | Python, TensorFlow, YAMNet, ML | [Paper](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=6168227) · [GitHub](https://github.com/HBLCODE28/school-Teder-ai) |
| **Taer Oti** | Party guessing game for friends — describe your friend in one word | PHP, JS, CSS | [Live](https://taeroti.h1la.com/) · [GitHub](https://github.com/HBLCODE28/TaerOti) |
| **יומן כנסים (KenesCalendar)** | Calendar tracking Israeli anime & fantasy conventions, volunteering, booths, and content deadlines | JS, HTML, PHP | [Live](https://kenes.h1la.com/) · [GitHub](https://github.com/HBLCODE28/KenesCalendar) |

## Project Structure

```text
.
└── h1la-playground/
    ├── index.html            # Main RTL page markup and theme bootstrap
    ├── projects.js           # Project catalog (window.PROJECTS)
    ├── app.js                # Playground physics/dragging, overlays, typing & theme logic
    ├── styles.css            # Core layout, light/dark themes, and animations
    ├── overlay-kicker.css    # Overlay header and Tabler icon styling
    ├── assets/images/        # Custom cat artwork assets
    └── .htaccess             # Apache hosting rules
```

## Adding a Project

Open [`h1la-playground/projects.js`](h1la-playground/projects.js) and append an entry to `window.PROJECTS`. A new interactive shape is generated automatically:

```js
{
  id: "my-project",
  title: "Project Title",
  subtitle: "Short subtitle",
  description: "What the project does.",
  technologies: ["JS", "HTML", "CSS"],
  website: "https://example.com/",        // optional
  github: "https://github.com/user/repo", // optional
  research: "https://...",                // optional
  color: "#D88180",
  icon: "sparkles"                        // any Tabler icon name
}
```

## Running Locally

Serve the `h1la-playground/` folder with any static HTTP server (avoid opening `index.html` directly over `file://`):

```bash
cd h1la-playground
python3 -m http.server 8080
```

Then open `http://localhost:8080` in your browser.

## Deployment

Upload the contents of `h1la-playground/` to any static web host. The included `.htaccess` file provides configuration for Apache-compatible hosting.

## License

No license has been selected yet. All rights reserved — do not redistribute this project without the owner's permission.
