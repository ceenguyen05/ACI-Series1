# Deployment and CI

GitHub Actions runs checks. Vercel deploys the browser game, Render deploys the multiplayer server, and Neon stores player profiles. See the [online deployment guide](ONLINE_DEPLOYMENT.md) for host settings.

## GitHub Actions

[CI](../.github/workflows/ci.yml) runs on pull requests, pushes to `main`, and manual runs from **Actions → CI → Run workflow**. Its single job installs with `npm ci` and runs `npm run check` for TypeScript, tests, and a production build. Node comes from `.nvmrc`.

If `main` has required checks, select **Typecheck, tests and build** from the CI workflow.

## Deployments

| Host | What happens on `main` |
| --- | --- |
| Vercel | Builds and deploys the frontend through its Git integration. Set `VITE_MULTIPLAYER_URL` in Vercel. |
| Render | Deploys the game server after the commit's CI checks pass. Configure server environment variables in Render. |

View each deployment and its commit in the Vercel or Render dashboard. To roll back both hosts together, revert the commit on `main`.

## Local checks

```sh
npm run check
npm run check:boot
```

The boot check uses the build from `npm run check` to start Search & Destroy and Zombies in headless Chromium. Run `npx playwright install chromium` before the first boot check. For more browser checks, use `npm run verify` or see the [development guide](DEVELOPMENT.md).

| Problem | Check |
| --- | --- |
| `npm ci` fails because the lockfile is out of sync | Run `npm install` locally and commit the updated `package-lock.json`. |
| Tests fail on the lighting hash | Run `npm run bake` after a map change and commit the updated lightmaps. |
| Browser assets return 404 | Match the file name's exact case and use relative paths or `import.meta.env.BASE_URL`. |
