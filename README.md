# Marge
Personal PDF study app. Import a PDF, annotate directly on the original pages, add note pages, translate text, and export an annotated PDF. Books and editable notes are stored in IndexedDB on the same browser and device. No account-based file sync or automatic PDF snapshots.

## Storage
- One independent PDF blob per imported source, compact editable per-page notes, and bookmarks. Autosave replaces that page's current note record rather than appending versions.
- Back up library or Back up this book produces a ZIP with PDFs, notes and vocabulary. Save it outside browser storage. Save as PDF with notes exports a readable PDF with visible annotations.
- Older Marge ZIPs containing JPEG pages are recovered into one PDF; their existing resolution cannot be improved. Use original PDF to make a new copy with original text and quality, when the exact original edition is available. The old cached books are read locally without altering their previous storage.
- Browser storage is not a backup. Clearing site data, eviction, device loss, and private browsing may erase books. Google sign-in identifies the account; it does not sync devices.

## Deploy
Static site and Vercel functions. No install or build step. Project root has public/ and api/. Set the environment variables from .env.example in Vercel.
1. Google Auth Platform: create a Web application OAuth client; set application origin to the HTTPS app address and redirect URI to that address plus /api/callback. Configure the allowed test user if the consent screen is in testing.
2. Add GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, ALLOWED_EMAILS, SESSION_SECRET (long random string), APP_URL (HTTPS URL) to production variables. Sign-in requests only openid, email and profile.
3. Deploy. The optional GOOGLE_TRANSLATE_KEY configures Google Cloud Translation; otherwise the translation endpoint uses MyMemory. Selected text is transmitted only when translation is requested.
4. Sign in, import a test PDF, write notes, reload, export, and restore a ZIP before relying on the app.

Never commit credentials, study documents, or backups.
