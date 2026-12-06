# FinMind mobile app

The FinMind app for iPhone and Android, built with Expo (React Native). It uses the same FinMind backend as the website and the same light (white and light blue) and dark (black and blue) design.

## What's in the app

| Tab | What you can do |
| --- | --- |
| Home | Total balance with a 30-day balance chart, net cash flow, runway, accounts, recent activity, notifications |
| Payments | Send money between your accounts or to saved payees, add and remove payees, schedule one-off, weekly or monthly payments |
| Budgets | Monthly budgets per category, savings goals (add money, release, delete), bills and subscriptions found from repeat charges |
| Assistant | Ask FinMind AI about your money, with Private mode to keep a question off cloud AI |
| More | Cards (freeze, online, contactless and ATM switches, daily limit), full transaction history with search, notifications, sign out |

The same safety rules as the website apply, because the server enforces them: no account goes below zero, payee payments of RM 10,000 or more ask for your password again, and payee payments are capped at RM 50,000 a day.

Sign-in tokens are stored in the phone's keychain (iOS) or keystore (Android) with `expo-secure-store`. The app holds no API keys.

## Try it on your phone

You need the free **Expo Go** app from the App Store or Google Play, and your phone on the same Wi-Fi as this computer.

1. Start the backend so the phone can reach it. It must listen on your network, not only on this computer:

   ```bash
   .venv/bin/uvicorn backend.app.main:app --host 0.0.0.0 --port 8000
   ```

2. Start the app from this folder:

   ```bash
   cd mobile && npm install && npx expo start
   ```

3. Scan the QR code with the iPhone Camera app, or from inside Expo Go on Android.

The app finds the backend at port 8000 of the computer that served it. To point it somewhere else, set `EXPO_PUBLIC_API_URL`, for example `EXPO_PUBLIC_API_URL=https://api.example.com npx expo start`.

If the app says it can't reach FinMind, check that the backend is running with `--host 0.0.0.0`, that both devices are on the same Wi-Fi, and that the Mac firewall allows incoming connections for Python.

## In a browser

`npx expo start --web` opens the app in a browser at http://localhost:8081. It is useful for quick checks during development.

## Checks

```bash
npx tsc --noEmit
npx expo lint
npx expo-doctor
```

## Store builds

App Store and Google Play builds are made with EAS Build (`npx eas-cli@latest build`), which builds in Expo's cloud, so this Mac doesn't need Xcode or Android Studio. A store build needs:

* an Expo account, plus an Apple Developer account (for iOS) and a Google Play developer account (for Android)
* the backend on a public **HTTPS** address, set with `EXPO_PUBLIC_API_URL` (store builds should not use plain HTTP)
* a FinMind app icon and splash image in `assets/images/` (the current ones are Expo's placeholders)

Not in the app yet: voice and photo input for the assistant, document upload, the analytics and prediction pages, settings, and creating a new account (do that on the website).
