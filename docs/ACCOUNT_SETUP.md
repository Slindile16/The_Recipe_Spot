# The Recipe Spot — Accounts & Profile Photos

The app includes registration, login, logout, user profiles, a biography, and profile photo picking/upload. **These features require a separate Supabase project**. Until configured, the Account screen explains what to set up instead of requesting passwords through a fake login.

## 1. Create a separate Supabase project

In https://supabase.com/dashboard create a new project named **The Recipe Spot** within the organization of your choice. Do **not** reuse the Heirloom Verse store database. Choose a free project when available and review any pricing before confirming.

## 2. Configure the database and avatar storage

Open your new project's **SQL Editor**. Paste and run the complete file at `supabase/setup_profiles.sql`.

The SQL creates:
- `public.profiles` with row-level security and public profile reads
- an account signup trigger that adds a corresponding profile
- a public `avatars` storage bucket (10 MB per file, JPG/PNG/WebP)
- an upload policy allowing signed-in users to upload to **their own user-ID folder only**

For testing with a new account, keep Supabase Auth email confirmation enabled and use a real email address. If an email confirmation is required, confirm first and then log in.

## 3. Configure environment variables

From your **new Recipe Spot project**, copy the Project URL and **publishable** key from the Connect/API Keys settings. Place them in a `.env.local` file in the app root:

```env
EXPO_PUBLIC_SUPABASE_URL=https://YOUR_RECIPE_SPOT_PROJECT_ID.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_YOUR_PUBLIC_KEY
```

Only the publishable key belongs in the mobile app. **Never** paste a service-role key, secret key, database connection string, or database password into the Expo app. The `.env.local` file is gitignored and must not be committed.

Restart Expo after creating or updating the file:

```bash
npm install
npx expo start --clear
```

## 4. Test

1. On the Recipe Spot home screen tap **My profile · Sign up / Log in**.
2. Register with a name, email and password (minimum 8 characters).
3. If prompted, confirm your email from the link and log in.
4. Open your profile, tap the profile image to choose a photo, write a short bio and save.
5. Log out and back in. Your profile photo and details should still be there.

Community recipes, profile details and account bookmarks now sync through Supabase. Public cook profiles, follows and messaging are implemented. Earlier device-only recipes remain local until explicitly uploaded. The app persists the sign-in session, and does not save the password entered into the login form.

## Before launch

Password recovery, deletion confirmations, reports/blocking, privacy information and handler tests are implemented. Deploy the release migration/functions, assign a moderation operator, verify email delivery/redirects, and test the storage/profile/blocking policies with separate accounts. See [release instructions](RELEASE.md) for deployment dependencies and outstanding acceptance checks.
