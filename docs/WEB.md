# Fuel on the web

Use Expo Router web from the existing codebase. The screens, deterministic portion math and private server routes already share the same domain model. Browser records live in IndexedDB on the installed origin. Clearing website data deletes the diary. Cloud sync is deferred.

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

Vercel Hobby costs $0 for eligible personal use within its quotas. Model calls use your Anthropic account and are billed separately. No sync service is required. In Vercel, import the repository, select Other as the framework preset, choose the reviewed branch and Node 24, and keep the build/output settings from vercel.json. The function bundles Expo's server export to handle API routes. Set ANTHROPIC_API_KEY and USDA_API_KEY as private environment variables. Restrict access to this personal deployment before enabling paid AI calls. Confirm GET /api/health and log a test meal on the final HTTPS origin before keeping a real diary.

[Hosting plan](https://vercel.com/docs/plans/hobby)
