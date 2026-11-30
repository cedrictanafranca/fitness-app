# Fuel on the web

Use Expo Router web from the existing codebase. The screens, deterministic portion math and private server routes already share the same domain model. Browser records live in IndexedDB on the installed origin. Clearing website data deletes the diary. If the browser declines persistent storage or does not support it, it can also evict the diary under storage pressure. Settings → Data can download a JSON backup of all local records, including photos and water. Keep that file private. To move from Safari to the installed app, download the backup in Safari and restore it inside the installed app. A restore replaces the entire destination diary after validation and confirmation. Backups preserve zero profile values saved by older versions of Settings. Correct those fields in Settings after restoring.

| Checklist | Plan |
|---|---|
| Photo, text and voice | Browser capture and dictation into the existing meal review |
| Barcode | Decode a package image locally and resolve its product by code |
| Calories and macros | Reuse dashboard and nutrient targets |
| Onboarding | Collect profile, activity and daily targets |
| Weight, chart and streaks | Reuse Progress and daily logging streak |
| Saved foods, recents and edit portion | Reuse food search and quantity review |
| Water | Record drinks by day |
| Exercise and daily history | Reuse activity credit and date navigation |

## Try locally

Use Node 24.3 or newer and run `npm ci`. Copy `.env.example` to `.env` and supply Anthropic and USDA keys for those providers. Run `npm run web` for development. For the installable production build, run `npm run build:web` followed by `npx expo serve`. Open the printed localhost URL. Service workers require HTTPS on a phone, or localhost on the development machine.

## Install on iPhone

Open the HTTPS site in Safari, use Share → Add to Home Screen, enable Open as Web App if offered, then launch Fuel from the icon. Enter goals and start logging in the installed app. Keep the same URL for subsequent releases. Saved diary entries are available locally. Claude and remote database lookups require connectivity.

## Deploy when ready

Vercel Hobby costs $0 for eligible personal use within its quotas. Model calls use your Anthropic account and are billed separately. No sync service is required. In Vercel, import the repository, select Other as the framework preset, choose the reviewed branch and Node 24, and keep the build/output settings from vercel.json. The function bundles Expo's server export to handle API routes.

Deploy first with **no provider keys**. In Project Settings → Deployment Protection enable Vercel Authentication, select **All Deployments**, and save. Hobby supports this scope for production domains, branch aliases and generated URLs. Standard Protection leaves production domains public. Restrict project access to yourself and remove exceptions, shareable links, trusted sources and automation bypasses. [Vercel protection scopes](https://vercel.com/docs/deployment-protection) · [Vercel Authentication](https://vercel.com/docs/deployment-protection/methods-to-protect-deployments/vercel-authentication)

From a clean terminal without authentication cookies or bypass headers, repeat this check for **each** production alias, custom domain and generated deployment URL. Set ORIGIN to the HTTPS origin under test.

```sh
for route in chat extract-recipe analyze-meal; do
  curl -q -i -X POST -H 'Content-Type: application/json' -d '{}' "$ORIGIN/api/ai/$route"
done
```

Require a Vercel authentication challenge or redirect to Vercel login on every request, before the Fuel handler responds. A Fuel JSON response (even a validation failure), missing URL, or ambiguous error fails the check. Keep keys absent until all checks pass. Then set private production environment variables ANTHROPIC_API_KEY and USDA_API_KEY, redeploy and repeat the anonymous checks. Sign in as owner to verify /api/health. No hosted configuration or endpoint was exercised during this local change.
