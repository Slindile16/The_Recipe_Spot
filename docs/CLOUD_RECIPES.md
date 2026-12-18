# Cloud recipes — The Recipe Spot

The Recipe Spot now uses a dedicated Supabase project for community recipes:

- New recipes require a logged-in cook and are saved to `public.recipes` with their immutable Supabase `user_id`.
- Public recipe discovery fetches community records from Supabase.
- A cook's Profile > My Recipes displays only recipes with their own `user_id`.
- New recipe photos are uploaded to the public `recipe-photos` bucket in a folder named for the cook's account ID.
- Uploaded images are limited to 25 MB per photo by this bucket. Earlier demo images remain locally stored without an app-set cap.
- New online recipe IDs are converted to negative IDs in the app so they cannot collide with old positive local/demo recipe IDs or bookmarks.
- Built-in sample recipes have been removed. Older locally published recipes remain on the device/browser; **older local recipes are not automatically uploaded or attributed to a logged-in account.**
- My Cookbook syncs saved community recipe IDs to the signed-in account. Retired sample bookmarks (IDs 1–6) are ignored. Older device bookmarks can be explicitly imported; bookmarks for device-only recipes stay local.

Security: RLS is enabled on recipes; anyone can read them, only the signed-in owner can create/edit/delete their own. Photo uploads are restricted to each authenticated user's own folder. The recipe photo bucket is PUBLIC because community recipes are public. Never upload private documents or confidential photos.

## Local app setup

Keep these in your local gitignored `.env.local` (do not commit secrets):

```env
EXPO_PUBLIC_SUPABASE_URL=https://wrsgxwmcrkvlvmznllhk.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<your publishable API key>
```

The database migration `supabase/setup_recipes.sql` has already been applied to The Recipe Spot Supabase project.

Run:

```bash
git pull origin main
npm install
npx expo start --clear
```

Test registration/login first. Then from the home screen, choose Share your recipe and publish. Return to My Profile to find the new recipe under My Recipes. On a second device/browser, open the app and check that the published recipe is visible in the shared recipe discovery feed.

If an upload fails, the form displays the error and you can retry. For a photo in an unsupported format, use JPG, PNG or WebP.

The release update adds reports, blocking, server-side recipe-array validation, confirmed deletion, queued photo cleanup and cursor-based discovery pagination. Apply its migration and deploy the functions before shipping the updated client. See [release instructions](RELEASE.md). Before production, verify password protection settings, the operator moderation workflow, actual cleanup scheduling and bookmark synchronization on two devices. Review current password protection guidance: https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection.
