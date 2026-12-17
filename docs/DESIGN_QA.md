# Design check

Checked against the product design file, pages `00 · Cover, flow map & foundations`, `01 · Phase 1 — WhatsApp & Dashboard`, and `02 · Phase 2 — Customer app, Rider app & Ops`. 128 frames. Colours in the app are `#00803A`, `#0A4026`, `#EAF5EE`, `#0E2218`, `#4A5A52`, `#E2E9E5`, and `#F6F8F7`.

Status:

- **Built** — a screen or bot flow does this job with live data.
- **Partial** — the job exists, but the frame is a separate layout, a control does less than the frame, or the screen is combined with another.
- **Missing** — nothing in the app does this job.
- **Reference** — a cover or index, not a product screen.

Sample names on the frames (Hassan Irtaza, Ayesha Khan, Imran, yogurt, 1,184 deliveries) are not stored. The app shows the signed-in staff member, the seeded customers, Ali Raza, Usman Khan, Bilal Ahmed, and Full cream milk.

## Page 00

| Frame | Screen | Status | Differences |
|---|---|---|---|
| Cover | — | Reference | Title page. Not a route. |
| Screen index | — | Reference | Index of the first set of frames. |
| Foundations | `apps/admin` tokens | Built | The green palette is the dashboard, customer app, and rider app. |
| Screen index v2 | — | Reference | Index of the 58 later frames. |

## Page 01 · WhatsApp

These are chats, not dashboard routes. The matching code is the registration flow and `apps/api/src/whatsapp/self-service.ts`.

| Frame | Screen | Status | Differences |
|---|---|---|---|
| WA 01 · Welcome | Registration flow | Built | Unknown numbers get the welcome and the register flow. |
| WA 02 · Register: details | Register flow | Built | Name, address, area, and pin are collected in the flow. |
| WA 03 · Register: plan | Register flow | Built | Product, quantity, slot, and start date. Cutoff blocks an earlier start. |
| WA 04 · Registered | Register flow | Built | An in-zone pin creates the customer and sends the confirmation. |
| WA 05 · Out of zone | Register flow | Built | Saved as a lead. Listed on Customers. |
| WA 06 · Main menu | Self-service menu | Built | Pause, resume, quantity, slot, skip, missed, invoice, support. |
| WA 07 · Pause | `pause` / `band` / `ruk` | Built | Starts on the next day that is still before the 9 pm change cutoff. |
| WA 08 · Change quantity | quantity reply | Built | Whole numbers 1 to 10. |
| WA 09 · Missed delivery | missed date | Built | Marks that delivery missed and opens one ticket. |
| WA 10 · Invoice and payment | `invoice` / `bill` | Built | Reads the latest invoice. Card and wallet checkout are not inside the chat. |
| WA 11 · Reminder and balance | Billing reminders | Partial | Reminders are sent from Billing, not as this chat layout. |
| WA 12 · Talk to a person | `support` | Built | The conversation is marked for a person and shows in Inbox. |
| WhatsApp · Skip and resume | `skip`, `resume` | Built | Skip is one day. Resume ends an open pause. |
| WhatsApp · Payment proof | Billing proofs | Partial | Staff verify a pending payment on Billing. The chat does not collect a proof image. |
| WhatsApp · Delivery updates | Dispatch notify | Built | A delivered or failed stop notifies the customer when notify is configured. |
| WhatsApp · Roman Urdu | Self-service text | Built | `band`, `ruk`, `kal nahi`, `doodh nahi aya`, `subah`, `sham`. |
| WhatsApp · Template message | `/templates` | Built | Outside 24 hours only an approved template is sent. |
| WhatsApp · Cancel plan | — | Missing | No cancel reply. See Questions. |

## Page 01 · Dashboard

| Frame | Screen | Status | Differences |
|---|---|---|---|
| Dashboard · Sign in | `/login` | Built | Green panel and button. |
| Dashboard · Home | `/` | Built | Counts, zones, needs attention, and customer changes use live data. Counts are pouches. The changes table stays empty until a subscription change is stored. Each count, attention row, zone, chiller alert, and customer name now opens the matching screen. |
| Dashboard · Deliveries | `/deliveries` | Built | Seven days, morning and evening, search, zone, status, export, and rider assign. |
| Dashboard · Dispatch | `/dispatch` | Partial | Auto-assign, drag onto a rider, route build, and print work. Optimise routes, Send all manifests, and WhatsApp run the same route build. That build sends the rider the stop list. Road kilometres need a maps key. |
| Dashboard · Manifest (A4 print) | `/dispatch/manifests/:id/pdf` | Partial | Prints the dairy name, rider, date, slot, load-out count, stops, notes, and map links. No cash total, signature lines, or done boxes. |
| Dashboard · Inventory | `/inventory` | Built | Receive, temperature, return or waste, batches, and movements. |
| Dashboard · Billing | `/billing` | Built | Weekly run, invoices, payments, credit notes, reminders, and billing mode. An invoice number opens its PDF. The customer name opens the profile. |
| Dashboard · Record payment | `/billing` payment form | Built | The form is on Billing, not a separate route. |
| Dashboard · Reconciliation | `/reconciliation` | Built | Day close uses the existing cash and stock rules. |
| Dashboard · Reports | `/reports` | Built | Date range, on-screen table, CSV, Excel, and PDF. |
| Dashboard · Customers | `/customers` | Built | Search, subscriptions, and out-of-zone leads in the same table. |
| Dashboard · Customer profile | `/customers/[id]` | Partial | Subscriptions, thread, and wallet. It is not a separate “360” layout. See the ops frame. |
| Dashboard · Inbox | `/support` | Built | Waiting list, chat, and tickets on one screen. |
| Dashboard · Settings · Zones | `/zones` | Built | Street map. Corners load and save. Google tiles need a maps key. |
| Dashboard · Settings · Products | `/products` | Built | Price, active flag, add-on, and stock received. Cut-off and billing clocks are read-only. |
| Dashboard · Settings · Users | `/users` | Built | Team, last active, two-step flag, and the role matrix from live permissions. |
| Dashboard · Two-step code | `/login` | Partial | The code field is on the same form as the password, not a second step. |
| Dashboard · Locked and reset | `/login` | Partial | Five failures lock the account and the login shows that error. There is no reset screen. |
| Dashboard · Leads | `/customers` | Partial | Leads are rows in the customer table, not their own page. Home’s lead count opens Customers. |
| Dashboard · Import customers | `/customers` | Built | The import check and apply form is on Customers. |
| Dashboard · Run results | `/reports` | Partial | Today’s delivered, failed, and missed numbers are on Home and in the deliveries report. There is no separate results board. |
| Dashboard · Invoice detail | `/billing` | Partial | The row opens the invoice PDF. Line items are not a page of their own. |
| Dashboard · Tickets | `/support` | Partial | Tickets are the list on Inbox, not a separate board. Home’s ticket count opens Inbox. |
| Dashboard · Riders | `/riders` | Built | Devices, shift cash, rate, and payout statement. The sidebar now includes Riders. |
| Dashboard · WhatsApp templates | `/templates` | Built | Name, language, variables, and approval. |
| Dashboard · Audit log | `/audit` | Built | Staff writes are listed. |
| Dashboard · Holidays | `/holidays` | Built | The next seven days. Mark and clear use the schedule holiday action. The tab is under Settings. |
| Dashboard · Business settings | `/products` | Partial | Cut-off, invoice weekday, and reminder days are shown and cannot be edited. See Questions. |

## Page 02 · Customer app

Routes are under `apps/customer/app`. English and Urdu, with Urdu right to left.

| Frame | Screen | Status | Differences |
|---|---|---|---|
| App 01 · Welcome | `/` | Built | Phone sign-in and a link to create an account. |
| App 02 · Phone login | `/` | Built | Same screen as welcome. |
| App 03 · Verify code | `/code` | Built | The code from the SMS or WhatsApp challenge. |
| App 04 · Home | `/home` | Partial | A list of links into the other screens, not the illustrated home. |
| App 05 · Notifications | — | Missing | No customer list of notification rows. See Questions. |
| App 06 · My plans | `/subscriptions` | Built | Plans, pause, resume, skip, and vacation. |
| App 07 · New plan | `/subscriptions` | Built | The new-plan form is on My plans. |
| App 08 · Vacation mode | `/subscriptions` | Built | From and to dates on each plan. |
| App 09 · Add-on order | `/shop` | Built | Catalogue products and a PIN when one is set. |
| App 10 · Order confirmed | `/shop` | Partial | Success is a notice on the shop screen, not its own page. |
| App 11 · Wallet | `/wallet` | Built | Balance and top-up. |
| App 12 · Top up | `/wallet` | Built | Amount on the wallet screen. |
| App 13 · Approve payment | `/wallet` | Partial | The gateway is the configured provider. Sandbox accounts are not set, so this uses the fake gateway. |
| App 14 · Top-up successful | `/wallet` | Partial | The balance updates on the wallet screen. |
| App 15 · Bank transfer | `/wallet` | Built | Bank top-up request. Staff still confirm it. |
| App 16 · Low balance and auto-pause | `/wallet` | Partial | The low-balance alert is sent by the wallet service. The app does not have this as its own screen. |
| App 17 · Live tracking | `/delivery/[id]` | Built | Rider on street tiles, refreshed on a timer. ETA is a straight line until a maps key is set. |
| App 18 · Delivered and rating | `/delivery/[id]` | Built | Star rating after delivery. |
| App 19 · Support chat | `/support` | Built | The customer thread. |
| App 20 · Account | `/profile` | Built | Profile, PIN, family, notification switches, and sign out. |
| App 21 · Delete account | `/profile` | Built | Asks to delete. Staff approve it. |
| Customer · Create account | `/onboard` | Built | Name, address, pin, product, and slot. |
| Customer · Add address | `/addresses` | Built | Add and edit. |
| Customer · Outside area | `/onboard` | Built | The area check refuses a pin outside a live zone. |
| Customer · Addresses | `/addresses` | Built | The saved list. |
| Customer · Set PIN | `/profile` | Built | Set and change. Shop and wallet ask for it. |
| Customer · Calendar | `/calendar` | Built | Opens a delivery. |
| Customer · Plan details | `/subscriptions` | Partial | Details are on the plan row, not a separate page. |
| Customer · Pause or skip | `/subscriptions` | Built | Pause, resume, and skip. |
| Customer · Catalogue | `/shop` | Built | Active products. |
| Customer · Transactions | `/wallet` | Partial | The statement is the wallet screen, not a separate list page. |
| Customer · Receipt | `/invoices` | Partial | Invoices are listed. A single receipt page is not separate. |
| Customer · Auto top-up | `/wallet` | Partial | The wallet can hold an auto top-up flag. There is no settings screen for it. |
| Customer · Bills | `/invoices` | Built | Invoice list. |
| Customer · Refer and promo | — | Missing | Referral claim exists on the API. The app has no screen for it. |
| Customer · Profile | `/profile` | Built | Same account screen. |
| Customer · Family contacts | `/profile` | Built | Add and remove on the account screen. |
| Customer · Notifications settings | `/profile` | Built | Push, SMS, and WhatsApp switches. |
| Customer · Support tickets | `/support` | Partial | One thread, not a ticket list. |
| Customer · Help | — | Missing | No help or legal screen in the app. Store drafts live in `docs/store/` and still need the client’s public phone and email. |
| Customer · Offline | — | Partial | Failed calls show an error. There is no offline page. |
| Customer · Home Urdu | `/home` | Partial | The language switch is right to left. The home is still the link list. |

## Page 02 · Rider app

Routes are under `apps/rider/app`.

| Frame | Screen | Status | Differences |
|---|---|---|---|
| Rider 01 · Sign in | `/` and `/code` | Built | Phone and code. An unknown device waits on `/pending`. |
| Rider 02 · Start shift | `/home` | Built | Start shift opens the location notice, then the shift. |
| Rider 03 · Load-out checklist | `/load` | Built | The load has to match the route. |
| Rider 04 · Route | `/route` | Built | Opens each stop. |
| Rider 05 · At the door | `/stop/[id]` | Built | Deliver, fail, retry, and call. |
| Rider 06 · Customer OTP | `/stop/[id]` | Built | Requests the customer code. |
| Rider 07 · Couldn’t deliver | `/stop/[id]` | Built | Reasons include nobody home, refused, wrong address, gate closed, and other. |
| Rider 08 · Cash | `/cash` | Built | Cash added to a wallet is credited once. |
| Rider 09 · End shift | `/home` | Partial | Sign out is on home. There is no separate end-of-shift screen. |
| Rider · Location notice | `/location` | Built | Explains tracking before the phone asks permission. |
| Rider · Shift summary | `/home` | Partial | Counts are on home, not a summary sheet. |
| Rider · Stop map | `/stop/[id]` | Partial | The stop has the address. A full-screen map is the customer tracking screen, not the rider stop. |
| Rider · Photo proof | — | Missing | Proof of delivery is stored for a delivery. The rider screen does not take a photo. |
| Rider · Signature | `/stop/[id]` | Partial | A signature action is on the stop. It is not a separate pad screen. |
| Rider · Report issue | `/home` | Built | Issue and emergency are stored for staff and show on the rider’s staff screen. |
| Rider · Offline sync | rider queue | Built | Failed actions stay queued. A success or a client rejection leaves the queue. |
| Rider · Profile | — | Missing | No rider profile screen. Sign out is on home. |
| Rider · Cash to wallet | `/cash` | Built | The cash screen credits the customer wallet. |

## Page 02 · Ops console

| Frame | Screen | Status | Differences |
|---|---|---|---|
| Ops · Wallet console | `/wallet` | Built | Ledger, adjustment, and refund request. The requester cannot approve their own change. |
| Ops · Approve refund | `/wallet` | Built | Approval is on the wallet screen. |
| Ops · Gateway reconciliation | `/wallet` | Partial | Settlements can be posted. There is no separate gateway-day board. Sandbox gateways are not configured. |
| Ops · Customer ledger | `/customers/[id]` | Partial | The profile shows the wallet. A full ledger is the wallet console. |
| Ops · Live map | `/map` | Built | Riders on shift, with delivered, failed, and still-out counts. |
| Ops · Promotions | `/promotions` | Built | Codes, cashback, referral amount, and reward review on one screen. |
| Ops · Campaigns | `/campaigns` | Built | Audience and a queued send. Cap of 500 is enforced by the API, not drawn as a counter. |
| Ops · Analytics | `/reports` | Built | Cohorts, demand, products, collections, and the other named reports. |
| Ops · Riders and devices | `/riders` | Built | Approve a device from the rider. |
| Ops · Rider payouts | `/riders` | Partial | Rate, statement, and mark paid are on the rider, not a payout board. |
| Ops · Customer 360 | `/customers/[id]` | Partial | Profile, subscriptions, thread, and wallet. No single 360 layout. |
| Ops · Segments | `/segments` | Built | Now in the sidebar for staff who can read support. |
| Ops · Add-on products | `/products` | Built | Add-on flag on the product. |
| Ops · Zone editor | `/zones` | Built | Same zone screen. |
| Ops · Security | `/security` | Built | Sessions and privacy requests. |
| Ops · Reward review | `/promotions` | Partial | Approve and reject are on Promotions. |
| Ops · New promo | `/promotions` | Built | The create form is on Promotions. |
| Ops · New campaign | `/campaigns` | Built | The create form is on Campaigns. |

## Buttons that do not open a different action

These controls are on a frame and do not open the screen the frame implies:

- **Forgot password?** on Sign in shows a note. There is no reset screen and no reset API.
- **Cancel plan** in WhatsApp has no handler.
- **Optimise routes**, **Send all manifests**, and **WhatsApp** on Dispatch all build the route. The build sends the rider the stop list on WhatsApp. They are not three different tools, and they do not open a maps optimiser unless `MAPS_API_KEY` is set.
- **Notifications** on the customer home frame has no screen.
- **Refer and promo** has no screen.
- **Help and legal** has no screen.
- **Rider profile** and **photo proof** have no screen.

Home counts, attention rows, the chiller line, invoice numbers, invoice customers, and the Riders and Segments entries now open a real screen.

## Questions

- Password reset is not built. Forgot password cannot send a link until that flow exists.
- Cancelling a plan from WhatsApp or the customer app is not built. The schedule already skips cancelled subscriptions, but nothing sets that status from a customer.
- Cut-off clocks, the invoice weekday, the invoice hour, and reminder days can be read. Nothing lets staff change them.
- The customer app cannot list notification history. Campaign rows are not exposed on the customer API.
- The rider app cannot attach a photo to a delivery.
- A manifest does not include cash to collect. Payments exist, but they are not on the manifest snapshot.
- Road kilometres, routed ETAs, and Google tiles need `MAPS_API_KEY`. Without it, order is nearest-neighbour and the ETA is a straight line.
- JazzCash, Easypaisa, and card sandbox accounts are not configured.
- Help and legal pages need the client’s public site, support phone, and email.
