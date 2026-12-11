# The Recipe Spot

A South African community recipe-sharing mobile application with step-by-step cooking guidance and AI cooking assistance.

**Status: In progress.** This is an actively developed portfolio project, not a production release. Core recipe, account and messaging features are implemented; testing, documentation and release preparation are ongoing.

## What the app does

- Browse recipes across Baking, Meals, Traditional and Desserts.
- Publish community recipes with ingredients, steps and photos; edit recipes owned by the signed-in cook.
- Register, sign in, manage a profile and request a password reset through Supabase Auth.
- Save recipes in My Cookbook, with account bookmark storage and device-local data support.
- Follow cooks and exchange direct messages, with daily date headings, message times and in-app unread-message notices.
- Request ingredient substitutions, explanations of cooking steps and help troubleshooting a dish through server-side AI functions.

Cloud features require Supabase configuration. AI features also require deployed Edge Functions and provider credentials. Unread-message notices work inside the app; they are not background phone push notifications.

## Technology

| Area | Tools |
| --- | --- |
| Mobile application | React Native, Expo, TypeScript |
| Navigation | Expo Router |
| Backend | Supabase Auth, PostgreSQL, Storage and Edge Functions |
| Local storage | AsyncStorage and platform-specific photo storage |
| AI integration | OpenAI and Gemini, called from Edge Functions |

## Engineering highlights

- Separates routes, reusable UI components and data-access helpers.
- Combines community recipes with existing device-local recipes without colliding recipe IDs.
- Uses database row-level security for account-owned records and participant-only direct messages.
- Keeps AI provider keys on the server and applies authenticated usage limits.
- Handles photo uploads differently on native and web platforms.

Developed by [Slindile Mbali Mthimunye](https://github.com/Slindile16) as a software engineering portfolio project. The project demonstrates mobile UI development, backend integration, authentication, messaging and iterative feature development.

## Run locally

### 1. Install the application

Use Node.js and npm with support for the Expo version declared in [package.json](package.json). For Android testing, have an emulator or compatible device ready.

```bash
git clone https://github.com/Slindile16/The_Recipe_Spot.git
cd The_Recipe_Spot
npm ci
```

### 2. Configure Supabase

Create a dedicated development Supabase project. In its SQL Editor, apply these scripts **once, in this order**, to a fresh database:

1. [supabase/setup_profiles.sql](supabase/setup_profiles.sql)
2. [supabase/setup_recipes.sql](supabase/setup_recipes.sql)
3. Each SQL file in [supabase/migrations/](supabase/migrations/), in ascending filename order.

Use `setup_recipes.sql`: the current app reads and writes the `recipes.user_id` column. Do **not** also run `setup_community_recipes.sql`, which defines an alternative `owner_id` schema. These scripts are not a reset procedure and should not be rerun blindly against an existing database.

Create a gitignored `.env.local` in the project root:

```dotenv
EXPO_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
```

Only the project's public/publishable client key belongs in the app. Keep service-role keys, database passwords and AI provider keys out of `EXPO_PUBLIC_*` variables.

Configure Auth confirmation and recovery redirect URLs for your development environment. See [password recovery setup](docs/PASSWORD_RECOVERY.md).

### 3. Configure AI features (optional)

Deploy the functions from these folders to your development Supabase project, using the Supabase dashboard or CLI:

- [ingredient-swap](supabase/functions/ingredient-swap/)
- [explain-recipe-step](supabase/functions/explain-recipe-step/)
- [fix-recipe](supabase/functions/fix-recipe/)

Set the provider secrets required by the functions in Supabase: `OPENAI_API_KEY` for ingredient swaps and `GEMINI_API_KEY` for the Gemini-backed helpers. Do not place these secrets in the mobile app. The functions use Supabase authentication and the usage-limit migration listed above.

AI features can be left unconfigured while exploring the rest of the app.

### 4. Start Expo

```bash
npm start
```

Or choose a target:

```bash
npm run android
npm run web
```

Restart Expo after changing environment variables. Android emulator use has been exercised during development; iOS release testing is still pending.

## Project structure

```text
src/app/              Expo Router screens and layouts
src/components/       Recipe, account, cookbook and messaging UI
src/lib/              Supabase access, recipes and storage helpers
supabase/functions/   Server-side AI helpers
supabase/migrations/  Incremental database changes
docs/                 Feature-specific setup notes
```

The setup sequence in this README reflects the current `user_id` recipe schema. Some older feature notes and UI copy still describe earlier local-only behaviour and are being reconciled.

## Verification

Development checks:

```bash
npm run lint
npx tsc --noEmit
```

An automated application test suite is not yet configured. Manual checks should include:

1. Browse a recipe and follow its cooking steps.
2. Register and sign in; save profile changes and sign in again.
3. Publish a recipe and verify it from a second account.
4. Save and remove a bookmark.
5. Send a direct message between two accounts; check timestamps and the in-app unread notice.
6. If AI is configured, request a suggestion and check error/usage-limit handling.

These are verification instructions, not a claim that every platform or clean installation has passed them.

## Current limitations and next steps

- In-app message notices do not provide background push notifications.
- Older device-local recipes require an explicit transfer to become community recipes; local-only data can be lost when app/browser storage is cleared.
- AI output can be incomplete or incorrect and depends on provider availability and request limits.
- Automated tests, accessibility review, broader device testing and fresh-database setup verification remain work in progress.
- Public release preparation includes moderation/reporting, account and photo cleanup workflows, privacy information and production configuration review.
- Screenshots and a short demonstration video are planned.

## License

[MIT](LICENSE).
