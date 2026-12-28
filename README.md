# Marge

A notebook for writing on PDF books, with Google sign-in and Google Drive storage. No database to run.

Set it up in this order. Use your **personal** GitHub, Vercel and Google accounts, not your work ones.

## 1. GitHub

1. Create a new **private** repository called `marge` at https://github.com/new.
2. On its page choose **uploading an existing file**, then drag in everything inside this folder: the `api` and `public` folders and the loose files.
3. Press **Commit changes**.

## 2. Vercel

1. Sign up at https://vercel.com with your GitHub account and pick the free **Hobby** plan.
2. **Add New > Project**, choose `marge`, press **Deploy**. Leave the settings as they are.
3. Open the project's **Settings > Domains** and add your domain, for example `marge.yourdomain.com`. Vercel shows the DNS record to add where you bought the domain.

The site opens now, but signing in says it isn't fully set up. That's expected until step 4.

## 3. Google

At https://console.cloud.google.com, signed in with the Google account whose Drive you want to use:

1. Create a project called `Marge`.
2. Search for **Google Drive API** and press **Enable**.
3. Open **Google Auth Platform** and press **Get started**. App name `Marge`, your email, audience **External**.
4. In **Branding**, set the home page to `https://YOUR-DOMAIN`, the privacy policy to `https://YOUR-DOMAIN/privacy.html`, and add your domain under authorized domains.
5. In **Data access**, add the scope `https://www.googleapis.com/auth/drive.file`. Add no others.
6. In **Clients**, create a client of type **Web application**. Under *Authorized redirect URIs* add exactly:
   `https://YOUR-DOMAIN/api/callback`
7. Keep the **client ID** and **client secret** for the next step.
8. In **Audience**, press **Publish app**. If you leave it in *Testing*, add yourself as a test user; Google then makes you sign in again every 7 days.

## 4. Settings in Vercel

**Settings > Environment Variables**, for Production:

| Name | Value |
|---|---|
| `GOOGLE_CLIENT_ID` | from step 3 |
| `GOOGLE_CLIENT_SECRET` | from step 3 |
| `ALLOWED_EMAILS` | your Google email. Nobody else can sign in. Separate several with commas, or use `*` to let anyone sign up |
| `SESSION_SECRET` | a long random password (40 characters), made by your password manager |
| `APP_URL` | `https://YOUR-DOMAIN` |

Then **Deployments > ••• > Redeploy**, because settings only apply to new deployments.

Never put these values in GitHub, in a chat or in a screenshot.

## 5. Move your books

1. In the Claude version, tap your name, then **Back up all books**, and save the file.
2. On your own site, sign in, tap **Add a PDF** and choose that file.
3. Wait for the green cloud before closing the page.

## Opening it to other people

1. Test it with your own account for a while first.
2. In Google's **Audience** page the app must be published, not in *Testing*.
3. Change `ALLOWED_EMAILS` to a list of people, or to `*` for everyone, and redeploy.

Each person signs in with their own Google account and keeps their books in their own Drive. You can't see their books, and they can't see yours. Everyone shares the same translation allowance if you use a Google key. Vercel's free plan is for personal, non-commercial use, so move to a paid plan before you charge money or run ads. Add a contact email to `public/privacy.html` before opening it to the public.

## 6. On the iPad

Open your site in Safari, then **Share > Add to Home Screen**. Open it once from there and sign in. It then works offline too, for books and pages you've already opened on that iPad.

## Better translations (optional)

Translation works straight away with MyMemory, which is free. For Google's quality:

1. In the same Google project, turn on billing and enable **Cloud Translation API**.
2. In its **Quotas**, set characters per day to `15000`. That keeps a month under Google's free 500,000 characters.
3. In **APIs & Services > Credentials**, create an API key and restrict it to Cloud Translation API.
4. Add it in Vercel as `GOOGLE_TRANSLATE_KEY` and redeploy.

If Google's translator fails, Marge falls back to the free one.

## Looking after it

- **Changing the app:** edit the files in GitHub. Vercel publishes each change by itself. If something breaks, open **Deployments**, find the last good one and choose **Instant Rollback**.
- **Where your data is:** the `Marge` folder in your Google Drive contains one updated PDF per book; the internal `Marge data (do not delete)` folder keeps editable pages and notes. PDFs update after edits settle while the app is open, or use **Update PDF in Google Drive** in the book menu. The exported PDFs combine imported pages and annotations; the original PDF is not retained. Do not delete the internal data folder.
- **Backups:** Drive is a copy of your notes, not a history of them. Use **Back up everything to a file** now and then.
- **Lost iPad:** remove Marge at https://myaccount.google.com/connections, or change `SESSION_SECRET` and redeploy. Both sign out every device. Books already on the iPad stay on it, so erase it with Find My as well.

## What's in here

| File | Job |
|---|---|
| `public/app.js` | the app: importing, reading, writing, translating |
| `public/host.js` | saving on the device and syncing with Drive |
| `public/index.html`, `public/boot.js`, `public/peek.js` | the home page, and choosing between it and the library |
| `public/verbs.js`, `public/verbs.json` | the conjugator and its verb list (free licence, see `verbs-license.txt`; keep that file) |
| `public/ink.js` | drawing and shrinking pen strokes |
| `public/zip.js` | backup files |
| `api/login.js`, `callback.js`, `token.js`, `logout.js` | Google sign-in |
| `api/translate.js` | translation |
