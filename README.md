# The Recipe Spot

A mobile-first recipe community built with Expo SDK 58, React Native and Expo Router. Cooks can discover recipes, publish and edit their own, save favourites, follow cooks, send messages and chat with an AI kitchen assistant.

**Status: In progress.** This is an actively developed portfolio project, not a production release. Core features are implemented; hosted deployment, device acceptance testing and store preparation remain ongoing.

Developed by [Slindile Mbali Mthimunye](https://github.com/Slindile16) as a software engineering portfolio project. The project demonstrates mobile UI development, backend integration, authentication, messaging and iterative feature development.

## Features and technology

- Browse South African community recipes across Baking, Meals, Traditional and Desserts, with step-by-step cooking guidance.
- Publish/edit recipes, create your own version, save favourites and continue unfinished drafts offline.
- Register, sign in, reset a password, manage a profile and visit public cook profiles.
- Follow cooks and exchange direct messages with date headings, times and in-app unread notices.
- Ask the kitchen assistant, request ingredient substitutions, explain a step or troubleshoot a dish.
- Report content, block cooks and manage recipe/account deletion through the release backend workflows.

| Area | Tools |
| --- | --- |
| Mobile application and navigation | Expo SDK 58, React Native, TypeScript, Expo Router |
| Backend | Supabase Auth, PostgreSQL with row-level security, Storage and Edge Functions |
| Device storage | AsyncStorage, native document storage and browser IndexedDB for photos |
| AI integration | OpenAI and Gemini through server-side functions |

Routes, reusable components and data-access helpers are separated. Community and device recipes use distinct ID ranges; participant-only messages and account-owned records use database policies. Provider keys stay on the server, with authenticated AI usage limits.

## Run locally

```sh
git clone https://github.com/Slindile16/The_Recipe_Spot.git
cd The_Recipe_Spot
npm ci
npx expo start
```

For a browser preview, use `npm run web`. Configure the dedicated Recipe Spot Supabase URL and publishable key in a gitignored `.env.local`:

```env
EXPO_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
```

Never put a service-role key or AI provider key in the mobile app. Provider keys belong in Supabase Edge Function secrets. Without a configured backend, previously saved device recipes remain available, but online features do not.

On a **fresh, dedicated development database**, apply `supabase/setup_profiles.sql`, then `supabase/setup_recipes.sql`, then each file in `supabase/migrations/` in ascending filename order. These scripts are not a reset procedure: do not rerun the table-creation scripts blindly against an existing project. Configure confirmation/recovery redirect URLs as described in [password recovery setup](docs/PASSWORD_RECOVERY.md), and restart Expo after environment changes.

AI features are optional for local exploration. Deploy the required functions from `supabase/functions/` and configure the provider secrets they use (`OPENAI_API_KEY` for the OpenAI-backed ingredient function and `GEMINI_API_KEY` for Gemini-backed helpers). See [kitchen assistant setup](docs/KITCHEN_ASSISTANT.md) and [release deployment](docs/RELEASE.md) for the complete backend dependencies.

## Project structure

- `src/app/`: Home, Profile, Social, Kitchen Assistant, Drafts and public cook profile (`/cooks/[id]`) routes. `/explore` redirects to Home for older links.
- `src/components/`: Recipe, cookbook, profile, messaging notice and AI interfaces.
- `src/lib/`: Supabase access, cloud bookmarks and device storage.
- `supabase/`: SQL setup, migrations and Edge Functions.

The active recipe schema is `supabase/setup_recipes.sql` (`user_id` ownership), together with `setup_profiles.sql` and the subsequent migrations. `setup_community_recipes.sql` is an older, incompatible alternative, not an additional migration; do not apply both recipe setup files.

## Recipe versions and storage

“My version” copies the ingredients, method, category, time and servings into a new form under the current cook's display name. It keeps the dish name for discovery grouping and asks for a new photo rather than copying another cook's photo. Publishing creates a separate recipe; the original remains unchanged. Versions currently group by dish name, not a database parent/child relationship. Renaming a recipe later can change its group.

Community recipes and account bookmarks sync through Supabase. Earlier device-only recipes remain local until explicitly uploaded. Older device bookmarks can be imported from My Cookbook. See [cloud recipes](docs/CLOUD_RECIPES.md), [accounts](docs/ACCOUNT_SETUP.md), [password recovery](docs/PASSWORD_RECOVERY.md) and [local recipe transfer](docs/TRANSFER_LOCAL_RECIPES.md).

Built-in sample recipes have been removed. Their retired bookmark IDs (1–6) are ignored on device/account reads and must not be reused. Community recipes and user-created device recipes remain available.

Unfinished recipes and photos can be saved offline with **Save draft**, then reopened from **Recipe drafts** on Home. Drafts stay on that device, are visible to other people using that app installation, and never upload automatically. Sharing checks connectivity and preserves a draft on failure. See [draft storage and offline sharing](docs/RECIPE_DRAFTS.md).

Tapping a community cook's name opens their public profile: saved name, profile picture, bio and published recipes, with Follow and Message actions. Author names on recipe cards/details, follower names, inbox names and chat headers link to this page. Profile recipe links fetch the selected published record directly, including recipes outside the newest discovery page. Profile and recipe failures have separate messages and retry, with initials and an empty-bio message when those details have not been added.

## Validation

```sh
npm run lint
npm run typecheck
npm test
npx expo export --platform all
```

The app typecheck covers `src/` and Expo-generated route types. Edge Functions run on Deno and need their own check with Deno installed:

```sh
deno check supabase/functions/ingredient-swap/index.ts supabase/functions/gemini-demo-swap/index.ts supabase/functions/explain-recipe-step/index.ts supabase/functions/fix-recipe/index.ts supabase/functions/kitchen-assistant/index.ts supabase/functions/delete-account/index.ts supabase/functions/cleanup-photos/index.ts
```

Before release, test on real Android and iOS devices: signup/login, confirmation and password reset links, photo selection, publishing/editing, creating a version, account bookmark sync across devices, follows, messaging/unread counts, and AI success/error/quota responses. Test guest mode and offline/network failures too.

The new chat requires deployment of the `kitchen-assistant` Edge Function before it can answer live questions. See [kitchen assistant setup and checks](docs/KITCHEN_ASSISTANT.md). Run the handler tests with Node 22.18 or newer.

## Release preparation

The app now includes confirmed recipe/account deletion, private reports, blocked cooks, a privacy/community/support page and paginated discovery. The matching `20261218000000_release_safety.sql` migration, `delete-account` function and scheduled `cleanup-photos` worker must be deployed before shipping this client. Photo uploads require the new queue RPC. `eas.json` contains preview and production build profiles.

See [release deployment and acceptance checks](docs/RELEASE.md) for the exact setup, moderation workflow, deletion behavior and outstanding owner/device checks. Production deployment, store identity/artwork approval, email/redirect configuration, privacy-policy review and real-device acceptance remain release gates. Run `npm test` for assistant and destructive-action tests, `npm run test:database` for isolated PostgreSQL migration/RLS checks, and `npm run verify:backend` for read-only backend reachability checks. None of these substitutes for testing a deployed app with disposable accounts.

## Current limitations and next steps

- Unread-message notices are in-app notices, not background phone push notifications.
- Device-only recipes and drafts can be lost when app/browser storage is cleared; drafts are not account-synced.
- AI output can be incomplete or incorrect and depends on provider availability and request limits.
- Broader device testing, accessibility review, production email verification and a staffed moderation/support workflow remain release work.
- The remaining moderate Expo dependency audit findings and safe update constraints are recorded in the release guide.
- Screenshots and a short demonstration video are planned.

## License

[MIT](LICENSE).
