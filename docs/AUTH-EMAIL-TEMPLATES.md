# Supabase Auth email templates

## Why these templates are required

The app uses `@supabase/ssr` with PKCE. The default Supabase `{{ .ConfirmationURL }}` email link returns an authorization code that depends on a verifier stored in the browser that started the flow. A contributor may open the email on another browser or device, where that verifier is missing. In the live signup test, the email was confirmed but the callback showed `PKCE code verifier not found in storage` and could not create a session.

The app's `/auth/callback` already accepts `token_hash` and calls `verifyOtp`. This was verified in an isolated Preview browser with no signup flow state: confirmation, Next.js session and redirect to `/contribute` all passed. The templates below send that token hash to the callback directly. They also preserve the requested Preview or Production host through `{{ .RedirectTo }}`.

## Dashboard setup

In the `ohjqnodpjldysngggdox` Supabase project, open **Authentication → Emails → Templates**. Keep **Confirm email** enabled under the Email Auth provider. Replace the body of **Confirm signup** with:

```html
<!doctype html>
<html lang="en">
  <body style="font-family:Arial,sans-serif;line-height:1.5;color:#182330">
    <h1>Confirm your Unibyte Archive account</h1>
    <p>Confirm your email to contribute exam resources.</p>
    <p><a href="{{ .RedirectTo }}&amp;token_hash={{ .TokenHash }}&amp;type=signup">Confirm my email</a></p>
    <p>If you did not create this account, you can ignore this message.</p>
  </body>
</html>
```

Replace the body of **Reset password** with:

```html
<!doctype html>
<html lang="en">
  <body style="font-family:Arial,sans-serif;line-height:1.5;color:#182330">
    <h1>Reset your Unibyte Archive password</h1>
    <p>Use the link below to set a new password.</p>
    <p><a href="{{ .RedirectTo }}&amp;token_hash={{ .TokenHash }}&amp;type=recovery">Set a new password</a></p>
    <p>If you did not request this change, you can ignore this message.</p>
  </body>
</html>
```

The app passes a callback URL containing `?next=/contribute` for signup and `?next=/auth/reset-password` for recovery, so each template appends further query parameters with `&amp;`. Keep those `next` query values in the app and add exact callback URLs to Supabase Auth Redirect URLs for every deployed host. If a future flow passes a callback URL without a query string, update the template separator accordingly.

After saving, test a new signup in a different browser from the one that started signup, and test recovery. Do not paste confirmation or recovery links into chat or logs; they are one-time credentials. If email tracking is enabled in the sending provider, disable it for Auth messages because rewritten links may fail.

References: [Supabase email templates](https://supabase.com/docs/guides/auth/auth-email-templates), [Supabase password auth and PKCE](https://supabase.com/docs/guides/auth/passwords).
