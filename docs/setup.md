# Setup

`npm run dev` needs no accounts: it runs on made-up data with sign-in turned off. A deployed app always needs sign-in.

## Sign-in with Google (once, before the first deploy)

Only one Google account, `OWNER_EMAIL`, can open the app. The app asks Google for the email address and nothing else.

1. Open [Google Cloud Console](https://console.cloud.google.com/) and create a project, for example "productivity-tracker".
2. Go to **APIs & Services → OAuth consent screen** (now called **Google Auth Platform**). Choose **External**, fill in the app name and your email, and add your own Google account as a test user.
3. Go to **Clients → Create client**. Type: **Web application**. Under **Authorized redirect URIs** add `https://<your app's address>/api/v1/auth/google/callback`.
4. Copy the client ID and client secret.

Sign-in only asks for the email address, so Google needs no review for it. The Calendar milestone will ask for more later.

## Secrets

Set these as Worker secrets in Cloudflare, never in a file in this repo:

| Secret | What it is |
| --- | --- |
| `OWNER_EMAIL` | The Google account allowed in |
| `GOOGLE_CLIENT_ID` | From step 4 |
| `GOOGLE_CLIENT_SECRET` | From step 4 |
| `SESSION_SECRET` | 32 or more random characters. Changing it signs out every device. |

Until all four are set, the sign-in button answers that sign-in is not set up.

## Database

Tables are created by the numbered SQL files in `migrations/`. `npm run dev` applies them to the local database. Before a deploy, apply them to the real database with `cf d1 migrations apply <database id>`.
