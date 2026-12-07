# Putting FinMind live: backend, website and App Store

FinMind ships as a money tracker. New users start with an empty business,
add their own accounts, and record money in and out. Nothing is pre-filled,
and the app never moves real money.

## Already prepared in this repo

| Piece | Where |
|---|---|
| Real sign-ups start empty (sample data only if `DEMO_DATA=true`) | `backend/app/config.py`, `provisioning_service.py` |
| Add accounts, record and delete entries; balances replay correctly | `backend/app/services/ledger_service.py`, `mobile/src/app/add.tsx`, `new-account.tsx` |
| In-app account deletion (App Store rule 5.1.1(v)) | More → Delete account; `POST /auth/delete-account` |
| Privacy policy and support pages | `GET /privacy`, `GET /support` on the backend |
| Release builds refuse to build without an HTTPS backend URL | `mobile/app.config.js` |
| Backend refuses to start in production with the default signing key | `backend/app/jwt_utils.py` |
| Sign-in is password plus a 6-digit emailed code; codes are hashed, expire in 10 minutes and allow 5 tries | `backend/app/services/otp_service.py`, `mobile/src/app/login.tsx`, `frontend/src/components/code-step.tsx` |
| Backend refuses to start in production without an email sender (Brevo, Resend or Gmail) | `backend/app/config.py` |
| Render blueprint for the API and database | `render.yaml`, `backend/requirements-prod.txt` |
| Build profiles | `mobile/eas.json` |
| Version, build number, encryption answer, privacy manifest | `mobile/app.json` |

The app asks for no phone permissions: no camera, microphone, photos or location.

## What you have to do (needs your own accounts)

Steps 1 to 3 put the backend and website online. Steps 4 to 6 publish the iPhone app.

### 1. Set up Brevo to email the sign-in codes
Every sign-in is your password plus a 6-digit code emailed to you, so the server must be able to send email. Render's free plan blocks normal email (SMTP), so codes go through Brevo's HTTPS API, sent from your Gmail address.

1. Create a free account at brevo.com (300 emails a day).
2. Under **Senders, Domains & Dedicated IPs → Senders**, add your Gmail address and click the confirmation link Brevo emails you.
3. Under **SMTP & API → API Keys**, create a key named "FinMind" and copy it. It only ever goes into Render (step 2), never into the app, the website or Git.

On a paid Render plan you can use a Gmail app password instead (`SMTP_USER` and `SMTP_PASSWORD`), or Resend with your own domain (`RESEND_API_KEY`).

### 2. Put the backend and database on Render
`render.yaml` in the repo root describes both.

1. Push this branch to GitHub.
2. In Render choose **New → Blueprint** and pick the repository. Render creates `finmind-api` and `finmind-db` (Postgres), both on the free plan,, and generates `JWT_PRIVATE_KEY` itself.
3. Render then asks for:
   - `CORS_ORIGINS`: your website address from step 3, e.g. `https://finmind.vercel.app`. You can fill it in after step 3 and redeploy.
   - `BREVO_API_KEY`: the key from step 1, and `OTP_EMAIL_FROM`: your confirmed sender, e.g. `FinMind <you@gmail.com>`.
   - `SUPPORT_EMAIL`: shown on the privacy and support pages.
   - `GEMINI_API_KEY`: optional; only for the cloud assistant. It stays on the server.
4. When it is live, open `https://<your-api>.onrender.com/health` (should say `ok`) and `/privacy`.

The tables are created when the server starts, so there's no migration step. Leave `DEMO_DATA` unset.
The server refuses to start in production without a strong signing key and a way to send email, so a misconfigured deploy fails loudly instead of running unsafely.

The blueprint uses Render's free plans, which suit a demo: the web service sleeps after 15 idle minutes (the next request takes about a minute), and **the free database is deleted 30 days after it's created**. Before then, upgrade the database (and ideally the web service to Starter) in Render to keep everyone's data.

### 3. Put the website on Vercel
1. In Vercel choose **Add New → Project** and import the same repository.
2. Set **Root Directory** to `frontend`. Vercel detects Next.js.
3. Add one environment variable: `NEXT_PUBLIC_API_URL` = `https://<your-api>.onrender.com`. This is a public address, not a secret. No keys go here.
4. Deploy. Put the Vercel address into `CORS_ORIGINS` on Render (step 2) and let Render redeploy.
5. Check it: sign up on the website, get the code by email, and enter it.

### 4. Join the Apple Developer Program
Join at developer.apple.com ($99 a year).
Then in App Store Connect, create the app with a bundle ID you own, for example `com.<yourname>.finmind`.
If it differs from `com.finmind.app`, change `ios.bundleIdentifier` in `mobile/app.json` to match.

### 5. Build the app and upload it
```bash
npm install -g eas-cli
```
```bash
cd mobile && eas login
```
```bash
cd mobile && eas init
```
```bash
cd mobile && eas env:create --environment production --name EXPO_PUBLIC_API_URL --value https://<your-api>.onrender.com --visibility plaintext
```
```bash
cd mobile && eas build --platform ios --profile production
```
```bash
cd mobile && eas submit --platform ios --profile production
```
EAS asks you to sign in with your Apple ID and creates the signing certificates.

### 6. Fill in the App Store listing
- **Privacy policy URL:** `https://<your-api>.onrender.com/privacy`
- **Support URL:** `https://<your-api>.onrender.com/support`
- **App Privacy:** you collect contact info (email) and financial info (what users record) for app functionality. It is linked to the user and not used for tracking. If the cloud assistant is on, also declare that questions are processed by Google Gemini.
- **Screenshots:** 6.9-inch iPhone. The simulator's iPhone Pro Max works.
- **App Review account:** Apple's reviewers can't read your email, so give them one account with a fixed code:
  1. Sign up in the app with an address you control, e.g. `appreview@yourdomain.com`, and confirm it with the emailed code. Record a few entries.
  2. On Render, set `REVIEW_EMAIL` to that address and `REVIEW_CODE` to 6 random digits. Only that account gets the fixed code; everyone else still gets emailed codes, and the 5-wrong-tries limit still applies.
  3. Put the email, password and the 6-digit code in the review notes.
  4. After approval, remove `REVIEW_EMAIL` and `REVIEW_CODE` from Render.
- **Category:** Finance. **Age rating:** 4+.

Apple usually reviews within one to two days. After approval, release it and anyone can download it.

## Notes
- Android: the same steps with `eas build --platform android` and a Google Play developer account ($25 once).
- Version numbers: `autoIncrement` raises the build number on each production build. Change `version` in `app.json` for each new store release.
