# Free online deployment: GitHub + Vercel + Render + Neon PostgreSQL

This setup uses **free plans only**, within each provider's usage limits:

| Service | What it does | Plan to select |
|---|---|---|
| GitHub | Stores code and runs checks | Your existing repository |
| Vercel | Hosts the game website | Hobby / Free (personal, non-commercial use) |
| Render | Runs multiplayer matches | **Free Web Service** |
| Neon PostgreSQL | Keeps online XP, ranks and profiles | **Free** |

The included `render.yaml` selects Free, uses Neon for saves, and runs without a persistent disk. The backend creates its database table automatically.

For an existing Aiven deployment, follow [Move ACI-SND from Aiven to Neon](NEON_MIGRATION.md).

## 1. Create your Neon database

1. Create a Neon project in a region close to your Render service.
2. Open **Connect**, turn on connection pooling, and copy the pooled connection string. Choose a role that can create and write `public.aci_accounts` in this database.
3. Save the connection string for the Render setup. Keep it in the backend's environment settings.

[Neon connection guide](https://neon.com/docs/connect/connect-from-any-app)

## 2. GitHub: push the updated code

1. In your repository, ensure **Settings > Actions > General** allows GitHub Actions.
2. For Vercel-only website hosting, add a repository variable under **Settings >
   Secrets and variables > Actions > Variables > New repository variable**:

   | Name | Value |
   |---|---|
   | `DEPLOY_GITHUB_PAGES` | `false` |

   This skips Pages publishing while keeping the checks Render waits for. Leave the
   variable unset only if you also want GitHub Pages and already configured it.
3. On your computer, push the complete pending game changes, including the new
   PostgreSQL code, `package.json`, `package-lock.json`, and `render.yaml`:

   ```powershell
   cd C:\Users\caseyn\Downloads\ACI-SND
   npm run check
   git status --short
   git add .
   git commit -m "Set up multiplayer hosting with Neon saves"
   git push origin main
   ```

   Review the file list before staging. `.env` files and `server-data/` are ignored;
   `.env.example` contains examples only. For protected `main`, merge a pull request.
4. Wait for GitHub's **Typecheck, tests and build** and **Browser boot check** to pass.
   On `main`, these are inside **Deploy to GitHub Pages**, even when its publishing
   job is skipped. Keep that workflow enabled.

## 3. Render: deploy the free backend

1. Sign in at [dashboard.render.com](https://dashboard.render.com/). Choose **New >
   Blueprint**, connect your GitHub account, and select `ACI-SND`. Connecting through
   GitHub enables automatic deployment; do not use the public-repository-URL option.
2. Select branch **main**, Blueprint path **render.yaml**, and a Blueprint name such
   as `aci-online-free`.
3. Fill in the prompted variables:

   | Variable | What to enter |
   |---|---|
   | `ALLOWED_ORIGINS` | Your exact production website origin, e.g. `https://YOUR-GAME.vercel.app` |
   | `DATABASE_URL` | Pooled connection string from Neon |

   Website origins have no trailing slash or path. For multiple websites, separate
   exact origins with commas. Example:
   `https://YOUR-GAME.vercel.app,https://ceenguyen05.github.io`.
   Add each preview/custom website origin explicitly; wildcards are not supported.
4. Before deploying, confirm **Free** and **no disk**. The Blueprint also sets:

   | Setting | Value |
   |---|---|
   | Runtime / Node | Node / 22 from `.nvmrc` |
   | Instances / branch | **1** / `main` |
   | Build command | `npm ci --include=dev && npm run build` |
   | Start command | `npm start` |
   | Health check | `/health` |
   | Auto-deploy | **After CI Checks Pass** |
   | `ACCOUNT_STORAGE` | `postgres` |
   | `NODE_ENV` | `production` |
   | `MAX_CONNECTIONS_PER_IP` | `128` (handles shared Render proxy peer IPs) |

   Render supplies `PORT`. No `DATA_DIR`, disk, Docker configuration, or paid Render
   database is needed. The Blueprint uses Ohio; edit `region` before creation if desired.
5. Choose **Deploy Blueprint**. Open the resulting **aci-snd-online** service and
   wait for **Live**. Copy its actual `https://...onrender.com` URL.
6. Visit `https://YOUR-BACKEND.onrender.com/ready` with your actual hostname. Wait
   until you see JSON containing **`"status":"ok"` and `"storage":"postgres"`**.
   Startup checks PostgreSQL connectivity and creates `aci_accounts` if needed.

Keep one backend instance: adding a database does not make room state multi-server.
If you already created the previous paid setup, changing this file alone does not
remove its paid disk or cancel its costs. Back up existing data before changing old
resources. This guide is for a fresh Neon deployment. The [cutover guide](NEON_MIGRATION.md) covers transferring Aiven profiles.

## 4. Vercel: point the website at Render

1. Open your existing Vercel project. Use the **Hobby / Free** plan for a personal,
   non-commercial game. Confirm the GitHub repository and Production Branch **main**.
2. Use these build settings:

   | Setting | Value |
   |---|---|
   | Framework preset | Vite |
   | Root directory | Repository root |
   | Install command | `npm ci --include=dev` |
   | Build command | `npm run build` |
   | Output directory | `dist` |
   | Node.js | 22.x |

3. Under **Environment Variables**, add this for **Production**:

   | Name | Value |
   |---|---|
   | `VITE_MULTIPLAYER_URL` | `wss://YOUR-BACKEND.onrender.com/online` |

   Use Render's actual hostname. Keep `wss://` and `/online`. This is a public
   address. Keep the Neon connection string in Render’s backend environment.
4. Save and **Redeploy** your production deployment. Vite embeds this address during
   the build; saving the variable alone does not update the existing website.
5. If you also use GitHub Pages, set the same `VITE_MULTIPLAYER_URL` as a GitHub
   Actions repository variable and rerun its workflow. Preview deployments need the
   Vercel variable too, plus their exact website origins in Render's allow-list.

[Vercel environment settings](https://vercel.com/docs/environment-variables/managing-environment-variables)

## 5. Wake the backend and test with a friend

1. First open the Render **`/ready`** address in a browser. After inactivity, allow
   about a minute for Render to wake. When it reports `status: ok` and `storage: postgres`, retry the game connection.
2. Both players open the **Vercel production website** on separate devices or browser
   profiles. Two tabs sharing one online identity cannot connect as two players.
3. Choose **Play Online**. Under **Game server connection**, verify the Render
   `wss://.../online` endpoint and replace any older saved override.
4. Create a private S&D room, share its code, join from the second device, and press
   **Play now**. Confirm people synchronize and bots fill the remaining slots.
5. Try public matchmaking with identical settings, then online Zombies. Empty rooms
   start with bots after three minutes. Start with one small match when testing Free.
6. Complete an active match and check **Career & Rank**. Close the game, reopen it in
   the same browser, and verify XP returns. Restart Render **between matches**, then
   repeat to confirm progress survives without a disk.

Profiles remain anonymous and browser-bound. Clearing browser storage or using a
new device creates a separate profile.

## 6. Keep it free and understand the limits

- Keep all three hosting services on their free plans. Use the supplied `.vercel.app`
  and `.onrender.com` addresses; a purchased domain is optional.
- Render sleeps after 15 minutes without inbound traffic; normal incoming game
  WebSocket messages keep it awake. Restarts/redeploys still disconnect players and
  clear active rooms. PostgreSQL preserves saved career data.
- Render Free has limited CPU/RAM. Private rooms, queues, bots, XP, ranks and both
  modes stay available, but many matches or large Zombies waves may lag. Test before
  inviting a crowd; smooth 5v5 on Free has not been established.
- PostgreSQL saves changed profiles periodically (every 15 seconds) and on match/room
  completion and graceful shutdown. A sudden process failure can lose recent unsaved
  progress. After a failed save, `/ready` reports storage unavailable while the server retries the pending saves.
- Watch billing/usage in each dashboard. Render can bill bandwidth/build overages
  when a payment method is attached; without one, applicable services/builds stop at
  limits. A free service choice is not a promise of unlimited traffic or zero bills
  under every existing account setting. Avoid paid upgrades and review your current
  Render billing/spend settings before launch.

Sources: [Render Free limits](https://render.com/docs/free),
[Render Free WebSocket behavior](https://render.com/changelog/free-web-services-now-remain-active-while-receiving-websocket-messages),
[Neon plans](https://neon.com/pricing),
[Vercel Hobby](https://vercel.com/docs/plans/hobby).

## 7. Future pushes

Push/merge to `main`: Vercel rebuilds the website; Render rebuilds the backend after
commit checks pass. No deploy tokens are needed. Wait for both deployments, then
refresh the website. Deploy between play sessions because active rooms restart.
Change Neon credentials or website allow-lists in **Render > service > Environment**
and redeploy; never commit those values.

## Quick fixes

| Problem | Check |
|---|---|
| Backend fails during startup | `DATABASE_URL` is configured for the intended Neon branch and role, and the role can create tables. |
| Certificate error | Copy the pooled connection string from Neon again and confirm the endpoint hostname. |
| Health says `storage: file` | Set `ACCOUNT_STORAGE=postgres` on Render and redeploy. |
| First connection fails | Open Render `/ready`, wait for `status: ok`, then retry the game. |
| Health works but multiplayer gets 403 | `ALLOWED_ORIGINS` exactly matches the actual Vercel website origin, with no path/trailing slash; also check capacity. |
| Profile already connected | Close the other tab using that browser identity; use separate profiles to test multiple players. |
| Progress looks reset | Confirm the same browser credential and backend hostname, plus `storage: postgres`. Changing the endpoint creates a separate browser identity. |
| Render does not auto-deploy | Ensure GitHub is connected and all checks passed. Set `DEPLOY_GITHUB_PAGES=false` if unused Pages publishing fails. |

Implementation details: [multiplayer](MULTIPLAYER.md) / [progression](PROGRESSION.md).
