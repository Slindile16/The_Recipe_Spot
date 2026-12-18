# Release preparation

The December release changes are implemented locally. Do not ship the updated client before applying the matching backend migration and deploying its functions. The older app continues to work with the expanded schema, but the new photo-upload flow requires `queue_uploaded_photo`.

## Backend deployment

Use only the dedicated Recipe Spot Supabase project configured in `.env.local`. An authenticated Supabase CLI or connected Supabase plugin is required. A publishable app key cannot apply migrations or deploy functions.

1. Back up the project. On staging first, run `supabase/migrations/20261218000000_release_safety.sql` after the existing setup/migrations. Existing projects must not rerun the original table-creation scripts. Use the active `user_id` recipe schema; the incompatible legacy setup has been removed.
2. Deploy these functions using the actual project reference:

   ```sh
   npx supabase functions deploy kitchen-assistant --project-ref YOUR_PROJECT_REF
   npx supabase functions deploy delete-account --project-ref YOUR_PROJECT_REF
   npx supabase functions deploy cleanup-photos --no-verify-jwt --project-ref YOUR_PROJECT_REF
   ```

3. Keep `GEMINI_API_KEY` on the server. `delete-account` uses Supabase's server-supplied service-role key; never copy it to the app. It validates the user's token and verifies their current password before removing photos and deleting that same user. Keep JWT verification enabled for user-facing functions.
4. Set a long random `PHOTO_CLEANUP_SECRET` in Edge Function secrets. Configure a trusted hourly scheduler to POST to `/functions/v1/cleanup-photos` with `Authorization: Bearer <PHOTO_CLEANUP_SECRET>`. This worker deliberately has gateway JWT verification disabled because it checks its own scheduler secret. Do not put the secret in mobile environment variables or source control.
5. The worker handles 100 queued paths per run, with a 24-hour upload grace period, checks current references and uses the Storage API for deletion. Repeat runs if the backlog exceeds capacity. Monitor `photo_cleanup_queue`; failed removals remain queued. Existing abandoned uploads from before this release need a separate reviewed inventory. A crash between upload and queue registration can also leave an untracked upload; include those in periodic inventory review.
6. Run `npm run verify:backend`. This performs read-only public checks, not authenticated acceptance testing or a schema/security review.

Account deletion is irreversible. It removes photos before deleting the Auth user (Supabase will not delete a user who still owns Storage objects). If either stage fails, the client displays a retry message; some photos may already be removed. Concurrent uploads can cause deletion to fail and need retry. Related profile, recipe, follow, message, bookmark and block rows cascade; moderation reports retain their reason/status and clear deleted foreign keys. Provider backups and downloaded copies follow their own retention policies.

## Moderation operations

Assign a named operator before public launch. Review `content_reports` in the Supabase dashboard daily; the client cannot read the queue or change its status. Set `status` to `reviewing`, then `resolved` or `dismissed` after review. Investigate the reported recipe/cook/message using authorized backend access. Avoid copying private messages outside the moderation process.

For an inappropriate recipe, an authorized operator can set `recipes.is_hidden = true`; only backend administrators can change this flag. The recipe is then excluded from app reads, including its owner's lists. Unhide or delete it through the dashboard after review. Ban abusive accounts through Supabase Auth when necessary. Direct public photo URLs remain public until their objects are deleted; hiding a recipe is not photo removal. Reports are limited to 10 per signed-in user per rolling day. This is an initial moderation workflow, not automated review or a staffed support service.

Blocking is enforced in both directions for recipe reads, message reads/sends and follow creation/reads. Inbox/follower RPCs also exclude blocked relationships. Existing follows remain stored and can reappear after unblocking. Blocks are private to the blocker. Public profiles and public image URLs remain accessible; guests can still browse public recipes. Users can manage their own blocks through My Profile > Blocked cooks. A received message can be reported before blocking.

## Build and store setup

`eas.json` provides internal preview and production profiles. Preview produces an Android APK for direct device testing; iOS internal builds require registered devices and signing. No build, store submission or billing has been started.

Before the first build:

- Link the correct Expo account/project with `npx eas-cli@latest init`.
- Confirm the proposed `com.slindile.therecipespot` iOS bundle identifier and Android package in app config before the first store build. These are local configuration values, not registered/reserved identifiers.
- Configure `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and `EXPO_PUBLIC_SUPPORT_EMAIL` for both EAS preview and production environments. The support address is `slindilemthimunye64@gmail.com`. Never put service or Google API keys there.
- Review the new cooking-pot artwork in `assets/branding/` before store submission. The PNG icon, Android adaptive/monochrome images, favicon and splash are configured in `app.json`; the SVG source and `scripts/generate-brand-assets.ps1` make them reproducible. Check safe areas on actual launchers.
- Review the in-app `/about` privacy/community text against actual provider settings, operator identity, retention and applicable obligations. Confirm the publisher's legal name, publish a stable privacy-policy URL, set Auth email branding/production SMTP and redirect allowlists, and complete store privacy/data-safety disclosures. The in-app text is a starting point and is not a legal compliance certification.
- Build with `npx eas-cli@latest build --profile preview --platform android`, then production only after acceptance checks. Configure store destinations/credentials before `npx eas-cli@latest submit`.

## Acceptance checks on staging and real phones

Use two disposable accounts and test on both Android and iOS, plus web:

- Register, confirm email, log in/out and reset a password through a real email link. Confirm the production URL/custom scheme opens the intended screen, including a cold start.
- Publish/edit a recipe, change/remove photos, create a version, upload a device recipe, and sync bookmarks across two devices.
- Load more than 200 recipes, including ties in creation timestamps; verify no repeats/skips. Filters currently apply to loaded posts, with a visible reminder to load older recipes.
- Follow, message, check unread counts, report a received message, and block in both directions. Confirm direct API calls cannot bypass blocking or read another user's block list/reports.
- Submit a report, review it as an operator and hide/unhide the recipe. Verify normal users cannot change `is_hidden`, read reports, or invoke the cleanup endpoint.
- Delete a recipe and confirm bookmarks disappear and its photo is removed. Replace avatar/recipe photos and verify the queue removes old objects after the grace period while preserving current references. Force a storage failure and confirm a later retry works.
- On disposable data, try account deletion with no token, the wrong password and the right password. Confirm unrelated users/data remain intact. Verify the deleted user cannot upload with an old access token, and a second device loses access to account data. Test deletion failure/retry.
- Ask the live assistant a question/follow-up; test missing/expired tokens, quota exhaustion, provider failures and network loss. The handler tests use doubles and do not prove deployment or consume live quota.
- Exercise guest/offline/error flows, keyboard avoidance, photo selection, long text, accessibility labels and large font sizes.

Local checks: `npm run lint`, `npm run typecheck`, `npm test`, `npx expo install --check`, `npx expo-doctor`, and `npx expo export --platform all`. Edge Functions also require Deno checking separately.

## Verified locally on 18 December 2026

- Lint, TypeScript, 25 handler tests and 11 isolated PostgreSQL migration/RLS checks passed.
- All seven Edge Function entry points passed Deno checking.
- Expo Doctor passed all 20 checks. The generated app icon is opaque, as required for the iOS icon asset.
- Android, iOS and web production exports passed on the updated SDK install. These are bundle checks, not signed store builds or device acceptance tests.
- SDK 58-compatible packages were updated and `expo install --check` passed. The critical `cross-spawn` and other fixable build-tool findings were removed. The final npm audit reports three moderate entries along the same `expo` → `@expo/fingerprint` → `minimatch` dependency chain. npm's proposed automatic fix downgrades Expo to SDK 52; do not force it. Resolve through a compatible upstream dependency update or a separately reviewed override.
- Read-only hosted checks found public recipe/profile access, Auth settings and the kitchen-assistant preflight available. `delete-account` and `cleanup-photos` returned 404 and still require deployment. These checks did not validate signed-in AI answers or live migration state.
