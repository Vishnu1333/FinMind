# Running FinMind live

FinMind is a website (Next.js, on Vercel) backed by an API and a Postgres
database (on Render). Sign-in is a password plus a 6-digit code emailed through
Brevo.

| Piece | Where it runs | Address |
|---|---|---|
| Website | Vercel project `fin-mind`, root folder `frontend` | https://fin-mind-psi.vercel.app |
| API | Render web service `finmind-api` | https://finmind-api-vil0.onrender.com |
| Database | Render Postgres `finmind-db` | (private) |

Both deploy automatically from the `feature/assistant-routing` branch.

## Settings

Secrets live only in Render's settings, never in Git or the website.

**Render (`finmind-api`)**, described in `render.yaml`:
- Set by the blueprint: `APP_ENV=production`, `DATABASE_URL`, `JWT_PRIVATE_KEY` (generated), `CORS_ORIGINS` and `CORS_LOCAL_ORIGIN_REGEX` (the website's addresses).
- Typed in by you: `BREVO_API_KEY`, `OTP_EMAIL_FROM` (e.g. `FinMind <you@gmail.com>`, confirmed as a sender in Brevo), `SUPPORT_EMAIL`, and optionally `GEMINI_API_KEY` for the cloud assistant.

The API refuses to start in production without a strong signing key and a way to send email, so a bad deploy fails loudly instead of running unsafely. Tables are created when it starts; there is no migration step. Leave `DEMO_DATA` unset.

**Vercel (`fin-mind`)**: one setting, `NEXT_PUBLIC_API_URL` = the Render address above. It is public, not a secret.

## Email for sign-in codes

Render's free plan blocks normal email (SMTP), so codes go through Brevo's HTTPS API (free, 300 emails a day):
1. In Brevo, add your Gmail address under **Senders** and click the confirmation link.
2. Under **SMTP & API → API Keys**, create a key and paste it into `BREVO_API_KEY` on Render.

On a paid Render plan you can use a Gmail app password instead (`SMTP_USER`, `SMTP_PASSWORD`), or Resend with your own domain (`RESEND_API_KEY`).

## Free plan limits

- The API sleeps after 15 idle minutes; the next request takes about a minute.
- **Render deletes the free database 30 days after it was created (around 2027-01-12).** Upgrade it in Render before then to keep everyone's data.

## Checking it

- `https://finmind-api-vil0.onrender.com/health` should say `ok`.
- Sign up on the website, get the code by email, and enter it.
