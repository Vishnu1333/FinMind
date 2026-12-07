# Putting FinMind on the App Store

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
| Build profiles | `mobile/eas.json` |
| Version, build number, encryption answer, privacy manifest | `mobile/app.json` |

The app asks for no phone permissions: no camera, microphone, photos or location.

## What you have to do (needs your own accounts)

### 1. Put the backend on the internet
The backend has to run somewhere public over HTTPS, for example Render, Railway or Fly.io, with managed PostgreSQL.
Set these environment variables there and nowhere else. Never put them in the app or in Git.

- `DATABASE_URL`: the managed Postgres URL
- `APP_ENV=production`
- `JWT_PRIVATE_KEY` and `JWT_PUBLIC_KEY`: the same random value. Generate it with `openssl rand -hex 32`.
- `GEMINI_API_KEY`: only if you want the cloud assistant. It stays on the server.
- `SUPPORT_EMAIL`: the address shown on `/privacy` and `/support`
- Leave `DEMO_DATA` unset.

Run the database migrations (`alembic upgrade head`), then open `https://<your-server>/privacy` to check it works.

### 2. Join the Apple Developer Program
Join at developer.apple.com ($99 a year).
Then in App Store Connect, create the app with a bundle ID you own, for example `com.<yourname>.finmind`.
If it differs from `com.finmind.app`, change `ios.bundleIdentifier` in `mobile/app.json` to match.

### 3. Build and upload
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
cd mobile && eas env:create --environment production --name EXPO_PUBLIC_API_URL --value https://<your-server> --visibility plaintext
```
```bash
cd mobile && eas build --platform ios --profile production
```
```bash
cd mobile && eas submit --platform ios --profile production
```
EAS asks you to sign in with your Apple ID and creates the signing certificates.

### 4. Fill in the App Store listing
- **Privacy policy URL:** `https://<your-server>/privacy`
- **Support URL:** `https://<your-server>/support`
- **App Privacy:** you collect contact info (email) and financial info (what users record) for app functionality. It is linked to the user and not used for tracking. If the cloud assistant is on, also declare that questions are processed by Google Gemini.
- **Screenshots:** 6.9-inch iPhone. The simulator's iPhone Pro Max works.
- **App Review account:** create a reviewer account on the production server through the app, record a few entries, and give its email and password in the review notes.
- **Category:** Finance. **Age rating:** 4+.

Apple usually reviews within one to two days. After approval, release it and anyone can download it.

## Notes
- Android: the same steps with `eas build --platform android` and a Google Play developer account ($25 once).
- Version numbers: `autoIncrement` raises the build number on each production build. Change `version` in `app.json` for each new store release.
