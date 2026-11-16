# Move older device-only recipes into your Recipe Spot account

Recipes published before the community backend was connected were saved in the **browser/device**, not in Supabase. GitHub syncs code, while Supabase only syncs recipes that have actually been uploaded. Opening the same account on a different machine does not move those earlier recipes by itself.

## On the computer where you originally saved the recipe

1. Use the **same browser profile and localhost URL** as before. Changing from Chrome to Firefox or from `localhost` to `127.0.0.1` may show different browser storage.
2. Pull the latest Recipe Spot code from GitHub and start Expo.
3. Log into your existing Recipe Spot account.
4. Open **My Profile → My Recipes → Saved on this device**.
5. Choose **☁ Upload to my account** next to the recipe. This is voluntary: the button does not run without your action.
6. Wait for **✓ Uploaded to your account**. Both recipe text and original stored photo (where available and within the cloud image format/25 MB limits) are uploaded.
7. The original recipe and image stay in your browser/device storage as a backup.

## On the other computer

Log into the same Recipe Spot account, open **My Profile → My Recipes**. The uploaded recipe should appear in your **online** list. It will also be available in **Discover recipes**.

### Important

- This is a public community upload, not a private cross-device backup.
- If you are on Windows but the recipe was originally saved in the **Linux browser**, it **will not appear in the Windows local section**. Run the transfer on Linux when you next have that computer.
- If your browser storage was cleared, or the recipe was saved under a different origin/browser profile, the data may no longer be available in the current browser. This feature cannot retrieve a recipe that is no longer stored locally.
- The app tries to remember which device-only recipes have been uploaded for your account to avoid accidental repeats. Keep the browser data until the migration is confirmed.
- Older local photos can be stored in IndexedDB. If their original image is missing or unsupported, edit the local recipe first to choose an available JPG, PNG or WebP image. Online image uploads have a maximum size of 25 MB.
- Published recipes have public visibility. Do not upload private photos or information.
