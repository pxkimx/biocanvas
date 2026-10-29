# BioCanvas

A scientific figure studio for the Mac, in the spirit of BioRender and Illustrator, built on free graphics.
Draw on journal-size artboards in millimetres with 5,000+ free science icons, membranes, DNA, cells, pathway
arrows and scale bars, then export vector PDF or SVG (editable in Illustrator) or PNG/TIFF at any dpi.

**Page and Mac download:** https://paul-h-kim.com/software/biocanvas

- **Free icon library:** Bioicons and the Reactome Icon Library (about 5,200 icons), searchable, with each icon's
  licence tracked. The Credits tab writes the acknowledgement text for your figure legend and warns about
  share-alike icons. The library downloads once on first launch and is not stored in this repository.
- **Science tools:** lipid bilayer along any path, DNA helix, cell with organelles, receptor, channel, vesicle,
  ligand, pathway arrows (activate, inhibit, dashed, both), panel letters, and a calibrated scale bar that asks
  for the image's µm per pixel (it never guesses).
- **Editing:** pen (Bézier), pencil, shapes, rich text, smart guides, grid, rulers, align and distribute,
  groups, layers, colour-blind-safe palettes and a greyscale check, undo/redo, autosave.
- **Templates:** signalling pathway, experimental timeline, mouse study design, cell diagram, graphical abstract,
  western blot layout, multi-panel figure, and a worked example graphical abstract (`Examples/`).
- **Import** PNG, JPEG, SVG and TIFF (16-bit microscopy TIFFs shown linearly). **Export** PDF, SVG, PNG and TIFF
  (optionally CMYK).
- **AI draft (optional):** describe a figure and Claude Code, signed in with your own Claude plan, lays out an
  editable first draft.
- Light | Dark interface. Figures stay on your Mac in `~/Library/Application Support/BioCanvas/projects`.
  Closing the browser tab quits the app completely.

## Run it

Needs macOS and Python 3.10–3.13 (python.org recommended).

```bash
git clone https://github.com/pxkimx/biocanvas.git
cd biocanvas
source/build_mac.sh        # builds "BioCanvas.app" next to this README
open "BioCanvas.app"
```

The first start creates a private Python environment and downloads the icon library into
`~/Library/Application Support/BioCanvas/` (needs internet once), then opens http://localhost:8780.
`Start BioCanvas.command` runs the same thing in a Terminal window. See `README-FIRST.txt` for everyday use
and `source/README.md` for how it works.

## Tests

```bash
cd source
"$HOME/Library/Application Support/BioCanvas/venv/bin/python" -m unittest discover tests -v
```

They use a throwaway folder, a four-icon library and a stand-in for Claude Code: nothing downloads, nothing touches
your figures, and your Claude plan is never used.

## Licence

MIT, Copyright (c) 2026 Paul H. Kim. Bundled third-party code and fonts keep their own licences, and the icons
keep theirs: see `THIRD_PARTY_LICENSES.md`.
