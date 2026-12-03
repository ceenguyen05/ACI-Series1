# Contributing

## Setup

```bash
npm install
npm run dev        # http://localhost:5173
```

Node 20.19+ or 22.12+ (CI uses the version in `.nvmrc`).

## Workflow

1. Branch off `main`: `git checkout -b feature/my-change`.
2. Make the change. Keep `src/sim` free of DOM / WebGL. The simulation runs in Node tests,
   and rendering, audio and UI only consume its events and state.
3. Before pushing, run `npm run check`. For browser-facing changes, also run `npm run check:boot`.
4. Push and open a pull request. CI runs automatically and must be green.
5. Merging to `main` triggers the Vercel deployment. Render deploys the game server after CI passes.

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for how CI and deploys work.

## Things that are easy to forget

* **Map changes:** if you edit `src/sim/maps/aciHq.ts`, re-bake the lighting with
  `npm run bake` and commit `public/lightmaps/`. A test fails until you do.
* **Assets** in `public/` use relative paths or `import.meta.env.BASE_URL`. Match the exact case of file names for Linux builds.
* **New mechanics:** add a test in `tests/game/`, `tests/zombies/` or `tests/online/` (the
  simulation is deterministic, so seed a `Match` and step it). For input or visual changes,
  run `npm run test:keys` /
  `npm run test:handling` / `npm run test:visual` locally (they need a GPU).
* **Zombies:** tuning lives in `src/config/zombies.ts`, the map layout (zones, shutters,
  wall-buys, machines) in `src/sim/maps/aciHqZombies.ts`. A layout test checks every machine
  stands against a wall and clear of props. Run `npm run test:zombies` for a browser pass and
  `SOAK=1 npx vitest run tests/zombies/zombies-soak.test.ts --silent=false` for long bot games.
* **Online play:** run `npm run dev:online` for the frontend plus game server. The server is
  authoritative: clients send only commands, so validate every new message field in
  `src/net/protocol.ts` and cover it in `tests/online/`. Matchmaking rules live in
  `server/matchmaking.ts`. Run `npm run test:online:browser` (needs a GPU) before release.
* **Scripts:** browser checks are in `scripts/checks/`, screenshot tours in `scripts/visual/`,
  performance probes in `scripts/perf/` and one-off tools in `scripts/tools/`.
* **Docs:** controls go in the README table and the in-game *How to play* page
  (`src/ui/screens/MainMenu.ts`); Search & Destroy rules in `docs/GAME_DESIGN.md`, Zombies
  rules and numbers in `docs/ZOMBIES.md`.
