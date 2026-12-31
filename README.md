# LCP search

> [!WARNING]
> **This is slop.** Claude, an AI, wrote the code, the tests and this README.
> Nobody has reviewed it closely. Expect bugs, and check a result against its
> source before you rely on it.

Full-text search for Lancer content packs (`.lcp`), because Comp/Con has none.
Find, for example, every NPC feature that mentions JAMMED.

Use it at <https://disconsented.github.io/lcp-search/>.

## Use

Drop your pack files or folder on the page. It reads `.lcp` and `.zip` files in
any subfolder, in the V2 and V3 layouts. The page does not upload them: they stay
in your browser's storage.

No packs are included. Only the core tags and statuses are built in.

- Words must all match. `"quotes"` match a phrase. `-word` drops results that
  contain the word, including ones that also match for another reason.
- Filter by kind, NPC feature type, NPC role and pack.
- Select a tier to see and copy the values for that tier.
- **Copy** puts formatted and plain text on the clipboard. **+ List** collects
  several results to copy together.
- Only the newest version of each pack name shows, unless you tick **Include old
  pack versions**.

## Develop

```sh
npm ci
npm run dev
npm run lint && npm run check && npm test
npm run build   # one self-contained file: dist/index.html
```

`dist/index.html` also works when you open it from disk. A push to `main` runs
the checks and publishes the page to GitHub Pages.

## Licence

GPL-3.0-or-later. The built page includes text from
[`@massif/lancer-data`](https://github.com/massif-press/lancer-data), which has
that licence. The colours come from Comp/Con's GMS Dark theme.

Lancer is © Massif Press. This project is not affiliated with Massif Press.
