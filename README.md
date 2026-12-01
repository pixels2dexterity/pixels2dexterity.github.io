# From Pixels to Physically Consistent Dexterity: project page

Static project page: plain HTML, CSS and a little JavaScript. No build step, no external requests (no web fonts, no CDNs).

```
index.html              the page
static/css/style.css    styles, light + dark theme
static/js/main.js       theme toggle, video slots, paired playback, BibTeX copy
static/img/favicon.svg
static/videos/          put the videos here (see below)
.nojekyll               tells GitHub Pages to serve the files as they are
```

## Preview locally

```bash
python3 -m http.server 8802 --bind 127.0.0.1 --directory .
```

Then open http://localhost:8802.

## Draft mode

`<html data-draft="true">` highlights every placeholder (class `ph`) in amber and shows a draft bar.
Before publishing, fill every `ph` element, remove the `ph` class from filled ones, and set `data-draft="false"`.
With `data-draft="false"`, a missing video shows a neutral "Coming soon" instead of its file name.

The page also carries `<meta name="robots" content="noindex, nofollow">` so that search engines skip it while it is a
draft. Remove that line when the page should be indexed.

## Video slots

Each slot is a muted, looping, autoplaying `<video playsinline>`. It shows a placeholder until the file exists.
The two videos in a results pair are kept on the same frame when they have the same length.

| File | Where | Aspect (set by `--ar` on the slot) |
|---|---|---|
| `static/videos/teaser.mp4` | teaser | 16 / 9 |
| `static/videos/r1_input.mp4` … `r4_input.mp4` | results pairs, left | 1 / 1 |
| `static/videos/r1_sim.mp4` … `r4_sim.mp4` | results pairs, right | 1 / 1 |
| `static/videos/c_input.mp4` | one video, many candidates | 1 / 1 |
| `static/videos/c_kept.mp4`, `c_falls.mp4`, `c_penetrates.mp4` | same block | 1 / 1 |

If a clip has another shape, change `style="--ar: W / H"` on its `.media` element.

Encode for the web (H.264, no audio, starts playing before it is fully downloaded):

```bash
ffmpeg -i in.mp4 -an -c:v libx264 -preset slow -crf 23 -pix_fmt yuv420p -movflags +faststart -vf "scale='min(1280,iw)':-2" out.mp4
```

Keep each clip under about 5 MB; GitHub Pages serves files up to 100 MB, but large files load slowly.

## Publishing on GitHub Pages (only when the page is ready)

The site is meant to live at `https://pixels2dexterity.github.io`:

1. Create the GitHub organization `pixels2dexterity` (free plan) in the GitHub web UI.
2. Create the public repository `pixels2dexterity/pixels2dexterity.github.io`.
3. Push this folder to its `main` branch. Pages serves an organization's `<org>.github.io` repository from `main`
   automatically; check Settings → Pages if it does not appear within a few minutes.
