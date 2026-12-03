# From Pixels to Physically Consistent Dexterity: project page

Static project page: plain HTML, CSS and a little JavaScript. No build step, no external requests (no web fonts, no CDNs).

```
index.html              the page
static/css/style.css    styles, light + dark theme
static/js/main.js       theme toggle, video slots, paired playback, BibTeX copy
static/js/*3d.js        3D hero story and method cards (see below)
static/hero/            data for the 3D stages
static/vendor/          three.js r128 (MIT)
static/img/             favicon, Bilkent emblem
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

## 3D stages (teaser and method cards)

The teaser and the six method cards are drawn live with three.js r128 (`static/vendor/three.min.js`, MIT) from one real
clip, a HOT3D test recording, as processed by our system:

```
static/hero/hero.json, hero.bin     the kept physics rollout: both simulated hands (MANO skin), object, camera
static/hero/cands.json, cands.bin   every candidate: proposal, rollout, camera, agreement with the video, low-poly hands,
                                    the video estimate of the hands, the start rule and score; the video's mask outline
static/hero/hero_input.mp4          the input video (512 px)
static/js/p2d3d.js                  shared loader and clay helpers
static/js/hero3d.js                 teaser: input video with the trials' pot paths (3D, seen through each trial's camera)
                                    vs. the video's mask, score bar per trial | the kept rollout in 3D, in sync
static/js/method3d.js               six stacked method cards (input, estimate, propose, simulate, check, keep);
                                    the front card plays, a finished card sinks to the bottom
```

A step can be linked directly, paused: `?step=3` (and `&t=6` for 6 s into it).

The data files come from an export script in the research code, not from this repository.

## Video slots

Results videos are muted, looping, autoplaying `<video playsinline>` slots that show "Coming soon" until the file exists.
The two videos in a results pair are kept on the same frame when they have the same length.

| File | Where | Aspect (set by `--ar` on the slot) |
|---|---|---|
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
