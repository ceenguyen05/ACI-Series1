# Move ACI-SND from Aiven to Neon

**Delete Aiven only after Step 5 passes. Keep a private copy of any profiles you export.** Aiven says its free MySQL services and their data will be removed on **December 21, 2026**. Export before that date. [Aiven retirement notice](https://aiven.io/changelog/507f8b1b-dd8f-4841-ac4a-940ac492b688)

## 1. Create the Neon database

Create a Neon project and open **Connect**. Copy two connection strings for the **same branch and database**. [Neon connection guide](https://neon.com/docs/connect/connect-from-any-app)

| Connection string | Where it goes |
| --- | --- |
| **Direct** (pooling off) | Your local `.env.migration` file |
| **Pooled** (pooling on) | Your existing Render service |

## 2. Set up the migration on your computer

Run these commands in PowerShell from the ACI-SND project folder.

```powershell
npm ci --include=dev
Copy-Item .env.migration.example .env.migration
```

In `.env.migration`, fill in the six `MYSQL_*` values from your current Aiven or Render settings. For `MYSQL_SSL_CA`, paste the certificate text. Set `DATABASE_URL` to the **direct** Neon string. [Aiven connection details](https://aiven.io/docs/products/mysql/get-started)

## 3. Export Aiven and import into Neon

1. Let active matches finish, then **suspend your Render service** so the old backend stops writing to Aiven. Leave Aiven running for the export.
2. Run the commands below in order. Wait for the export to succeed before starting the import. Use an empty Neon database.

   ```powershell
   npm run db:migrate-aiven -- export
   npm run db:migrate-aiven -- import
   ```

3. Confirm both commands report the **same number of profiles**. Keep a private copy of `server-data/aiven-accounts.json`.

If the Aiven database never held any profiles, skip the export and import. If you want an early backup before the cutover, run `npm run db:migrate-aiven -- export server-data/aiven-early.json` while Aiven is still running.

## 4. Switch your existing Render service to Neon

1. In **Render → your service → Environment**, set these two values and choose **Save only**. [Render environment settings](https://render.com/docs/configure-environment-variables)

   | Key | Value |
   | --- | --- |
   | `ACCOUNT_STORAGE` | `postgres` |
   | `DATABASE_URL` | Your **pooled** Neon connection string |

2. Push or merge the updated code to the branch Render deploys from. Resume the service and deploy the latest commit.
3. Keep your existing `ALLOWED_ORIGINS` and Render hostname. Your Vercel `VITE_MULTIPLAYER_URL` can stay as it is.

## 5. Verify the live game

- [ ] Open `https://YOUR-BACKEND.onrender.com/ready`. It shows `"status":"ok"` and `"storage":"postgres"`.
- [ ] Open your Vercel game in the browser you played in before. Check that your old XP and rank are still there if you migrated profiles.
- [ ] Earn new XP. Restart the Render service between matches, then reopen the game in the same browser and confirm the new XP is still there.

## 6. Delete Aiven

Once the checks in Step 5 pass, confirm you have a private copy of the export if you migrated profiles. Remove the old `MYSQL_*` keys from Render. If another app uses the Aiven service, move that app and its data first.

When ACI-SND is verified on Neon and no other app needs the old service, go to **Aiven → Services → your MySQL service → Actions → Delete service**. This is permanent. Keep the export after deletion. [Aiven deletion instructions](https://aiven.io/docs/products/mysql/howto/power-cycle-service#delete-a-service)
