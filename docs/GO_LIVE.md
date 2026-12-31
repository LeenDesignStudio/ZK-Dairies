# Go-live checklist

The code is ready for real customers. What is left is accounts and keys that only the dairy can
get. Until a key is in place, its provider stays `fake`: messages are logged, not sent.

In production the API refuses to start while any provider is `fake`, unless that provider is
listed in `ALLOW_FAKE_PROVIDERS`. It also refuses to start with a missing key or a localhost URL. The
startup error names each problem. Settings go in `infra/env/production.env`; copy it from
`production.env.example`.

## 1. Accounts and keys to get

| What | Where to get it | Settings |
| --- | --- | --- |
| WhatsApp messages and sign-up flow | Meta Business Manager → WhatsApp Cloud API: a verified business, a phone number, a permanent system-user token, approved message templates | `WHATSAPP_PROVIDER=meta`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_FLOW_PRIVATE_KEY` |
| WhatsApp sign-in codes | In WhatsApp Manager, create an **Authentication** template with a "Copy code" button, in English and Urdu, and wait for approval. Codes go by SMS and WhatsApp together, so sign-in keeps working while it is pending | `WHATSAPP_OTP_TEMPLATE` (default `zk_sign_in_code`) |
| SMS sign-in codes | Any Pakistani SMS gateway with an HTTP API and a registered sender ID | `SMS_PROVIDER=gateway`, `SMS_GATEWAY_URL` (use `{to}`, `{to_plus}` and `{message}`), `SMS_GATEWAY_METHOD`, `SMS_GATEWAY_BODY`, `SMS_GATEWAY_SUCCESS` |
| Email (staff invites, receipts) | Any SMTP service, with SPF and DKIM set up on your domain | `EMAIL_PROVIDER=gateway`, `SMTP_URL`, `EMAIL_FROM` |
| Maps and address lookup | Google Cloud: Places API (New) for address search, Geocoding, Directions and Distance Matrix. Search keeps to Lahore. Use one server key restricted to the server's IP, plus one app key per app | `MAPS_PROVIDER=google`, `MAPS_API_KEY` |
| Payments | JazzCash, Easypaisa and/or a card acquirer merchant account. At least one is needed | `PAYMENTS_PROVIDER=live`, the `JAZZCASH_*`, `EASYPAISA_*` and `CARD_*` settings, `PAYMENTS_RETURN_URL` |
| Push notifications | An Expo account. Run `eas init` in `apps/customer`, and add your FCM (Android) and APNs (iOS) credentials with `eas credentials` | API: `PUSH_PROVIDER=gateway`, optional `EXPO_ACCESS_TOKEN`. App build: `EAS_PROJECT_ID` |
| Photos and backups | The bundled MinIO, or any S3 service | `S3_*` |
| Error alerts (optional) | Sentry | `SENTRY_DSN` |
| Domain and TLS | Your domain; point it at the server | `PUBLIC_URL`, `ADMIN_ORIGIN` |

There is no real call-masking provider yet, so keep `ALLOW_FAKE_PROVIDERS=mask`. Riders then
see the customer's number as before.

## 2. Secrets

Generate each secret fresh and keep it only in `production.env`. Never commit that file.

```sh
openssl rand -base64 48   # JWT_ACCESS_SECRET, JWT_REFRESH_SECRET (one each)
openssl rand -base64 32   # FIELD_ENCRYPTION_KEY: back it up; encrypted data is lost without it
```

## 3. First deploy

1. In `production.env`, set `SEED=true`, `SEED_MODE=production` and the `SEED_ADMIN_*`
   settings. The password needs at least 12 characters.
2. Run `infra/deploy.sh production`. The production seed creates roles, zones, products,
   settings and one owner account. It creates no sample staff, riders or customers. The demo
   data script refuses to run in production.
3. Sign in to the admin as the owner and change the password. Then set `SEED=false` and
   delete `SEED_ADMIN_PASSWORD`.
4. Add the real staff, riders, products and prices in the admin.

## 4. Before you open to customers

- Sign up in the customer app with your own phone: check that the WhatsApp message and the SMS code arrive. Invite yourself as staff to check email.
- Make a small real payment with each gateway, then refund it.
- Install a store build of the customer app, allow notifications, and check that a delivery update arrives.
- Run a restore of last night's backup on a spare machine (see `docs/RUNBOOK.md`).
- Sign in as a rider, load a route, complete one stop and end the shift.
