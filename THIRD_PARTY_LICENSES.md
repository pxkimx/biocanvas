# Third-party software in BioCanvas

BioCanvas itself is MIT-licensed (see `LICENSE`). It bundles these files, each under its own licence.

## JavaScript libraries (`source/static/vendor/`)

| Library | File | Licence |
|---|---|---|
| [Fabric.js](https://github.com/fabricjs/fabric.js) 5.3.0 | `fabric.min.js` | MIT, Copyright (c) 2008-2015 Printio (Juriy Zaytsev, Maxim Chernyak) |
| [jsPDF](https://github.com/parallax/jsPDF) 2.5.1 | `jspdf.umd.min.js` | MIT, Copyright (c) 2010-2021 James Hall, 2015-2021 yWorks GmbH |
| [svg2pdf.js](https://github.com/yWorks/svg2pdf.js) | `svg2pdf.umd.min.js` | MIT, Copyright (c) 2015-2023 yWorks GmbH, 2013-2015 Vitaly Puzrin |

## Fonts (SIL Open Font License 1.1)

Bundled in `source/static/fonts/`, unmodified. Each is free to use, embed and redistribute under the
[SIL Open Font License 1.1](https://openfontlicense.org/open-font-license-official-text/); they may not be sold on their own.

| Font | Copyright |
|---|---|
| Caveat | Copyright 2014 The Caveat Project Authors (Pablo Impallari) |
| Gaegu | Copyright 2018 JIKJI SOFT |
| Kalam | Copyright 2014 Indian Type Foundry |
| Nanum Pen Script | Copyright 2010 NAVER Corporation (Sandoll Communication) |
| Patrick Hand | Copyright 2012 Patrick Wagesreiter |

## Science icons (not in this repository)

The icon library is downloaded on first launch into `~/Library/Application Support/BioCanvas/library` and is not
redistributed here: [Bioicons](https://bioicons.com) (each icon under its own licence: CC0, CC BY 3.0/4.0, CC BY-SA,
MIT or BSD) and the [Reactome Icon Library](https://reactome.org/icon-lib) (CC BY 4.0). BioCanvas records each
icon's licence and its Credits tab writes the attribution text for your figure legend.

## Example figure

`Examples/` holds a graphical abstract drawn in BioCanvas from Kim PH et al., *Cell Death & Disease* 16, 557 (2025),
[doi:10.1038/s41419-025-07853-0](https://doi.org/10.1038/s41419-025-07853-0). It uses the Servier "Mouse-gray" icon
(Servier Medical Art via Bioicons, CC BY 3.0).
