# Crankwright

Draw one line. Get a hand-cranked card machine that draws it again.

**Try it: https://serginator.github.io/crankwright/**

One crank turns two cams. Each cam pushes an arm, and the two arms move a pen. The page works out the cams for your line, runs the machine, and gives you a four-page PDF of parts at true size.

    npm start    # then open http://localhost:4173
    npm test     # needs Node 20.11 or later
    npm run build   # copies the page into dist/

There are no dependencies and there is no build step. The page loads one typeface from Google Fonts.

## Publishing

The workflow in `.github/workflows/pages.yml` runs the tests, builds `dist/` and publishes it to GitHub Pages on every push to `main`. In the repository settings, set Pages to the source "GitHub Actions" once.

## Files

- `js/machine.js` has the geometry. `design()` goes from a line to two cams. `run()` goes from two cut cams to a line, and never sees the original drawing.
- `js/line.js` resamples, smooths and scales lines.
- `js/shapes.js` has the six example lines.
- `js/parts.js` lays the parts out on A4 and writes the PDF.
- `js/app.js` is the page.

## What the tests check

All six example lines come back within 0.3 mm at a drawing width of 50 mm. The push between roller and cam stays below 45 degrees, no cam reaches an arm pin, and every mark stays on its sheet. One test gives the machine a cam from the wrong drawing and expects it to fail.

## What nobody has checked

Nobody has built one from card. The simulation has no friction, no play in the pins and no bending. A cutting slip of 0.5 mm moves the pen by up to about 1.8 mm.
