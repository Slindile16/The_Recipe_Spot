# AI kitchen assistant chat

The home screen's **Ask your kitchen assistant** button opens `/assistant`. Signed-in cooks can type simple cooking questions, use starter prompts and ask follow-ups. The composer stays above the keyboard, shows pending/error states, and restores the question if the request fails. **New chat** clears the current conversation. Signing out or changing accounts unmounts the conversation and cancels the client request.

## Conversation and privacy

- Chat messages stay in screen memory, not AsyncStorage or the database. They are not synced or saved to the account.
- Each request sends the new question and up to five preceding question/answer pairs through Supabase to Google Gemini. Older messages remain visible in the session but are not sent as context.
- Questions are limited to 1000 characters, replies to 2000, and the visible conversation to 30 exchanges. Start a new chat after that.
- The UI explains the Google processing and asks users to avoid personal information. The handler does not log chat bodies, tokens or provider responses. Provider processing remains subject to the project's Google API terms and settings.
- The system instructions keep replies focused on cooking and include food-safety and allergy precautions. Answers are AI-generated and may be wrong; this is not a substitute for verified food-safety guidance.

## Backend

`supabase/functions/kitchen-assistant/index.ts` provides the Deno entry point. `handler.ts` contains the testable request handler. It validates the signed-in user with Supabase Auth, validates a bounded body and alternating message roles, then reserves an AI request using the existing `reserve_ingredient_swap` RPC before calling Gemini 3.1 Flash-Lite.

The 15-request daily allowance is shared with the existing ingredient swaps, step explanations and cooking tips, resetting at midnight UTC. Attempts that reach the provider count even if the provider subsequently fails. There are no automatic retries. No new database tables or migrations are required if the existing quota migration has been applied.

## Deployment required

Adding the files to the app does not deploy the Supabase Edge Function. Deploy **kitchen-assistant** to the same Recipe Spot project configured in `.env.local`, through the connected Supabase tools or an authenticated CLI:

```sh
npx supabase functions deploy kitchen-assistant --project-ref YOUR_RECIPE_SPOT_PROJECT_REF
```

The function needs the existing server-side `GEMINI_API_KEY` secret and Supabase's supplied `SUPABASE_URL` and `SUPABASE_ANON_KEY`. Keep provider keys out of `EXPO_PUBLIC_*` and source control. Verify that `supabase/migrations/20261127210000_ingredient_swap_usage.sql` has been applied. Keep user authentication enforced: the handler requires a valid user access token and performs its own `auth.getUser(token)` check before using quota or calling Google.

Before enabling it for users, test the deployed endpoint with a signed-in account and confirm that a missing/invalid access token is rejected. Then test a short question, a contextual follow-up, network failure, an expired session and a quota-exhausted account in a test environment. Do not use real private information in test messages.

## Local checks

Use Node 22.18 or newer for the tests (native TypeScript stripping):

```sh
npm run test:assistant
npm run lint
npm run typecheck
deno check supabase/functions/kitchen-assistant/index.ts
npx expo export --platform all
```

The handler tests use injected Auth, quota and provider doubles; they do not call Google, consume real requests or prove the hosted function has been deployed.

References: [Gemini content generation](https://ai.google.dev/api/generate-content), [Gemini 3.1 Flash-Lite](https://ai.google.dev/gemini-api/docs/models/gemini-3.1-flash-lite), [Supabase function authentication](https://supabase.com/docs/guides/functions/auth), [function deployment](https://supabase.com/docs/guides/functions/deploy).
