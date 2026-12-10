# Uptown Phase 2 Site Walk

Mace site walk app for DMCC Uptown Phase 2. Served at `/uptown-phase-2/`.

- `server.js`: Node 20+, no packages. Password sign-in (each person has their own), shared walk data, photos.
- `public/`: the installable app (PWA).
- `data.enc`: project items and programme, encrypted. The server needs `DATA_KEY` to read it.

Variables: `DATA_KEY`, `ADMIN_PIN` (admin password), `ADMIN_NAME`, `DATA_DIR` (a volume, e.g. `/data`), `BASE` (default `/uptown-phase-2`).

## Programme issues (Plan tab)

- Upload a P6 XER, an Excel/CSV export, or a zip of them. The browser reads the file in pieces, so size is not a limit, and sends a small compressed copy.
- The server never parses a programme. It streams it to `DATA_DIR/prog/<id>.json.gz` and serves it back compressed. Older issues saved as plain `.json` still open.
- The approved baseline in the walk register is the yardstick. ASC's weekly file is a claim under test: every walk item shows the baseline, ASC's claim and the walk side by side.
- Paths view: the critical path of the approved baseline (register items marked critical) and ASC's longest path (P6 driving path flag, or lowest float when the file has no flag), each drawn as a flow of stages and steps with alerts. It also lists the open milestones in ASC's file and where its float-critical work sits. Both paths can be shown in 4D and exported to Excel.
- 4D routes: the Plan tab publishes three routes in `window.PLAN.R` (walk plan `W`, baseline critical path `C`, ASC longest path `L`), each as stages in order with the model areas they touch. The 4D tab has a mode for each: it colours the areas by alert, draws the route as a line through them, numbers the stages, lists them in a side panel and can fly the route stage by stage.
- `build/plan.js`, `build/d4.js` and `build/shim.js` are the sources of the matching blocks inside `public/index.html`. Keep them identical.
