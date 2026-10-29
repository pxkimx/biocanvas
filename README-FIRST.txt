BioCanvas — a scientific figure studio that runs on your Mac
=============================================================

Open it:   double-click BioCanvas.app (a copy is in Desktop/Toolbox).
           It opens in your browser at http://localhost:8780.
Close it:  close its browser tab. BioCanvas then quits completely (nothing keeps running).

First launch
  • Installs its Python packages (about a minute; needs Python 3.10–3.13 from python.org).
  • Downloads the free icon libraries once (Bioicons + Reactome, about 5,200 icons, ~45 s).
    You can draw while it downloads. After that everything works offline.

What it does
  • Journal-size artboards in millimetres (single/double column, full page, graphical abstract, slide, A4…).
  • 5,000+ free science icons, searchable, each with its licence tracked. The Credits tab writes the
    acknowledgement text for your figure legend and warns about share-alike icons.
  • Science tools: lipid bilayer along any path, DNA helix, cell with organelles, receptor, channel, vesicle,
    ligand, pathway arrows (activates, inhibits, dashed, both ways), panel letters, scale bars.
    The calibrated scale bar asks for the image's µm-per-pixel; it never guesses.
  • Pen (Bézier), pencil, shapes, text with sub/superscript and Greek symbols, smart guides, grid, rulers,
    align/distribute, groups, layers, colour-blind-safe palettes and a greyscale check.
  • Templates: signalling pathway, experimental timeline, mouse study design, cell diagram, graphical abstract,
    western blot layout, six-panel figure (drop microscopy images straight into the panels).
  • Import PNG, JPEG, SVG and TIFF (16-bit microscopy TIFFs are shown linearly from 0 to the image's maximum).
  • Export vector PDF and SVG (editable in Illustrator), PNG and TIFF at any dpi (TIFF optionally CMYK).
  • AI draft: describe a figure and Claude Code (your Claude plan) lays out an editable first draft.

Files
  Your figures:  ~/Library/Application Support/BioCanvas/projects   (autosaved as you work)
  Log:           ~/Library/Application Support/BioCanvas/biocanvas.log

If something goes wrong
  • "Start BioCanvas.command" runs it in a Terminal window so you can see every message.
  • "Stop BioCanvas.command" stops it if it is somehow still running.
  • "Run self-test.command" checks the installation offline (about 40 s).
