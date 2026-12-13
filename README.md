# From Pixels to Physically Consistent Dexterity: project page

Static project page: plain HTML, CSS and a little JavaScript. No build step. The only external request is the web font
(Geist and Geist Mono from Google Fonts); the page falls back to system fonts without it.

Since the 9 Dec 2026 redesign the page shows one idea per section, with real rollouts as the only illustrations:
title with "Pixels" filled with moving pixels -> the idea in three acts (to watch) -> the problem (an RGB tracker's
object pose executed in physics, static/videos/920008_tracker_tabled.mp4, next to the wrist vs object error rates from the
paper; since 13 Dec a rerun of the paper's tracker run with the table at its true height, labelled on the page, because
the paper's run put the table a metre low under the tracker's jumped poses; the older pb_920008.mp4 is unused)
-> a deck of clips -> the hypothesis explorer (clip 910004, where the kept hypothesis clearly leads) -> results (three
numbers and the four-column gallery) -> robot hands -> limitations.

```
index.html                  the page
static/css/style.css        base styles, light + dark theme
static/css/home.css         the redesign on top of style.css (layout, typography, deck, film, explorer)
static/js/main.js           theme toggle, video slots, synced video groups ([data-sync]), BibTeX copy
static/js/results.js        clip gallery (from static/videos/manifest.json), active section in the top bar; chart code
                            for the earlier page, unused now
static/js/pixels.js         the word "Pixels" in the title, filled with moving pixels (masked by the real glyphs)
static/js/idea.js           the idea in three acts: input video, all 20 hypotheses in physics, the kept rollout on the video
static/js/teaser.js         deck of clips (manifest clips): input | our physics rollout, one clock, scrubber, overlay switch
static/js/explore.js        hypothesis explorer: pick a start and a grasp time, watch that hypothesis over the video and in
                            physics, with its score and rank (static/videos/explore_<clip>.json, <clip>_x_<tag>*.mp4)
static/js/*3d.js, static/hero/, static/vendor/
                            the earlier interactive 3D teaser and method deck: kept, not loaded
static/img/                 logo-px-*.png (emblem and tab icon, 10 Dec: the Blender clay hand in front of a wall of glowing 3D pixel tiles, full-bleed square), Bilkent emblem; logo-mix-*.png (the earlier flat-pixel emblem) and favicon.svg are older drafts, unused
static/videos/              rendered videos, posters, picker thumbnails, gallery manifest, explorer data
.nojekyll                   tells GitHub Pages to serve the files as they are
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
clip, OakInk2 920008 from Set A (a beaker moved across the table), as processed by the 20-hypothesis system.
The page's view code assumes a square video whose principal point is at the centre and whose pixels are square; a wide
clip (OakInk2 / H2O are 832x480) is therefore resampled onto such a square before it is copied here (dark outside the
real image; `valid` in the JSON is the real image's rectangle, and crops stay inside it). Short object name for the text:
`data-noun` on `#pair3d`.

```
static/hero/hero.json, hero.bin     the kept physics rollout: both simulated hands (MANO skin), object, camera
static/hero/cands.json, cands.bin   all 20 hypotheses (5 starts x 4 grasp shifts): proposal, rollout, camera, per-frame
                                    mask agreement F and F_still, gain, start rule, low-poly hands, the video estimate of
                                    the hands; the video's mask outline
static/hero/hero_input.mp4          the input video, on that square (674 px)
static/js/p2d3d.js                  shared loader and clay helpers
static/js/hero3d.js                 teaser: input video with each admitted hypothesis's object (seen through its own
                                    camera) vs. the video's mask, 5 x 4 hypothesis grid with gains | the kept rollout in
                                    3D, in sync
static/js/method3d.js               six stacked method cards (input, estimate, propose, simulate, check, keep);
                                    the front card plays, a finished card sinks to the bottom
```

A step can be linked directly, paused: `?step=3` (and `&t=6` for 6 s into it).

When anything in `static/hero/` changes, bump the `?v=` tag in `static/js/p2d3d.js` and on the two `hero_input.mp4`
sources in `index.html`; when a script or the stylesheet changes, bump the `?v=` tag on its tag in `index.html`, so cached
copies are not reused.

The data files come from an export script in the research code, not from this repository.

## Video slots

Videos are muted, looping `<video playsinline>` slots, 720 x 720, rendered with the paper's figure pipeline (Blender
Cycles). Posters (`static/videos/poster/<name>.jpg`, the first frame) and picker thumbnails (`static/videos/thumb/`) are
made with ffmpeg from the videos.

The clip gallery in Results is filled from `static/videos/manifest.json`; without that file it shows nothing. One entry
per clip:

```json
{ "clips": [ { "id": "920007", "dataset": "OakInk2", "object": "alcohol burner", "start": "starts on the table",
               "thumb": "static/videos/thumb/920007.jpg",
               "files": { "input": "...", "overlay": "<clip>_ours_cam.mp4", "tracker": "...", "ours": "...", "mocap": "..." },
               "poster": { "input": "...", "tracker": "...", "ours": "...", "mocap": "..." },
               "outcome": { "tracker": "carried", "ours": "carried", "mocap": "carried" }, "note": "..." } ] }
```

Outcome labels are the paper's carried criterion on physics seed 0, taken from the render manifest; never write one by
hand. All columns of one clip play on one clock (Pix2Dex leads); "+ Pix2Dex" swaps the input column for `overlay`.

Other video blocks (overview card, "All 20, executed in physics", robot hands, the failure case) are `[data-sync]`
groups: each `<video>` carries `data-src`, or `data-pat` with `{clip}` filled from the group's `data-clip` (buttons with
`data-clip` switch it). A group loads only when it comes near the viewport, then all its videos start together.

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
