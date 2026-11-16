# Password recovery for The Recipe Spot

The app has a **Forgot password?** link on the **Log in** tab under **My Profile**.

It uses Supabase Auth to send a six-digit one-time recovery code and verify it. The app only allows changing the password **after** the recovery code is verified. The new password is sent to Supabase Auth through `updateUser`; this app never stores it in a custom database table.

## Required Supabase setup — recovery email template

**Important: Supabase's default password recovery template typically sends a clickable link, not a visible six-digit code. The code-based screen will NOT work as expected until the recovery email template includes the code.**

1. Open the dedicated [The Recipe Spot Supabase project](https://supabase.com/dashboard/project/wrsgxwmcrkvlvmznllhk).
2. Go to **Authentication → Email Templates → Reset Password** (the exact navigation label may vary).
3. Keep the recovery email subject clearly recognizable, such as `Reset your Recipe Spot password`.
4. Replace the email **body** with a code-based message, for example:

```html
<h2>Reset your Recipe Spot password</h2>
<p>Someone requested a password reset for your Recipe Spot account.</p>
<p>Enter this six-digit code in The Recipe Spot app:</p>
<p style="font-size: 26px; font-weight: bold; letter-spacing: 5px;">{{ .Token }}</p>
<p>If you did not request this reset, you can ignore this email.</p>
<p>Never share this code with anyone.</p>
```

5. **Save** the template.

The `{{ .Token }}` variable is supplied by Supabase, and is intended for the email's verification code. Do not generate or store a recovery code in app code. Do not paste passwords or actual OTPs into ChatGPT.

## Test

1. Log out, open **My Profile → Log in → Forgot password?**.
2. Enter the account email, then tap **Email me a reset code**.
3. Check inbox and spam (Supabase's built-in email service may restrict recipients or hit limits; configure custom SMTP for production).
4. Enter the six-digit code and tap **Verify code**.
5. Choose and confirm a password of at least eight characters and tap **Save new password**.
6. Log in with the new password.

A recovery email request doesn't confirm whether an account exists, to avoid exposing user accounts. Codes expire and Supabase imposes email rate limits; if the code is expired, request a new one.

If the recovery email contains only a clickable link, return to **Authentication → Email Templates → Reset Password** and make sure the actual body includes `{{ .Token }}`, then request a fresh reset email.

This is separate from the ordinary email confirmation template; do not change that one.

## References

- [Supabase resetPasswordForEmail](https://supabase.com/docs/reference/javascript/auth-resetpasswordforemail)
- [Supabase email templates](https://supabase.com/docs/guides/auth/auth-email-templates)
- [Supabase verifyOtp](https://supabase.com/docs/reference/javascript/auth-verifyotp)
