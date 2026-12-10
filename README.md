# Uptown Phase 2 Site Walk

Mace site walk app for DMCC Uptown Phase 2. Served at `/uptown-phase-2/`.

- `server.js`: Node 20+, no packages. Password sign-in (each person has their own), shared walk data, photos.
- `public/`: the installable app (PWA).
- `data.enc`: project items and programme, encrypted. The server needs `DATA_KEY` to read it.

Variables: `DATA_KEY`, `ADMIN_PIN` (admin password), `ADMIN_NAME`, `DATA_DIR` (a volume, e.g. `/data`), `BASE` (default `/uptown-phase-2`).

## Programme issues (Plan tab)

- Upload a P6 XER, an Excel/CSV export, or a zip of them. The browser reads the file in pieces, so size is not a limit, and sends a small compressed copy.
- The server never parses a programme. It streams it to `DATA_DIR/prog/<id>.json.gz` and serves it back compressed. Older issues saved as plain `.json` still open.
- `build/plan.js`, `build/d4.js` and `build/shim.js` are the sources of the matching blocks inside `public/index.html`. Keep them identical.
