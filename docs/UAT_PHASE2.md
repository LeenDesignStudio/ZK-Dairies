# Phase 2 acceptance checklist

Walk each row on a device from the matrix below, then on the staff dashboard. Record the result and any issue. Written sign-off is at the end.

Customer flows live in `apps/customer/.maestro`. Rider flows live in the separate ZK-Rider project under `.maestro`. The morning load script is `infra/load/morning.js`.

The code in each sign-in flow is the 6-digit SMS the API prints. It is not a fixed code. `PHONE` for a seeded customer is `+923001110001`. A seeded rider is `+923009990001`. `LAT` and `LNG` must sit inside DHA, Gulberg, or Model Town. `PIN` is the 4 to 6 digit PIN saved on that customer. `STOP` is the route button for one stop that is still out. `STOP_CODE` is the customer code for that stop. Use a second stop for the failed-delivery flow.

```sh
maestro test apps/customer/.maestro -e PHONE=+923001110001 -e CODE=000000 -e NAME="New Customer" -e NEW_PHONE=+923009990099 -e LAT=31.47 -e LNG=74.40 -e PIN=1234
# Rider flows: from the ZK-Rider folder, maestro test .maestro -e PHONE=+923009990001 -e CODE=000000 -e LAT=31.47 -e LNG=74.40 -e STOP="1. Customer" -e STOP_CODE=000000
```

The full morning run needs a customer token and a rider token from a signed-in session. It opens 5,000 customer home screens and keeps 100 riders syncing for 30 minutes. A 10-second check of the product list does not replace that run:

```sh
k6 run -e BASE_URL=http://localhost:3001 -e CUSTOMER_TOKEN=... -e RIDER_TOKEN=... infra/load/morning.js
k6 run -e SMOKE=1 -e BASE_URL=http://localhost:3001 infra/load/morning.js
```

| Deliverable | What to do | Expected result |
|---|---|---|
| Customer sign-in | Run the customer login flow with a phone that already has a subscription. | The home screen shows today's delivery and the balance. The same phone used on WhatsApp sees that subscription. |
| New subscription | Run the subscribe flow with a new phone and a point inside a zone. | Check area names the zone. Save returns to the sign-in screen. The customer appears on the customer list with an active subscription. A point outside the zones is refused. |
| Wallet top-up | Run the top-up flow for JazzCash, then repeat for Easypaisa and the card button. | Each one opens the hosted page. A confirmed sandbox payment credits the wallet once. The same callback does not credit it again. A bad hash does not credit it. |
| Bank receipt | On Wallet, enter an amount and a PIN, attach a receipt, and choose Bank transfer. | Staff can see the proof. The wallet is credited only after staff confirm it. |
| Add-on order | Run the add-on flow. | The order is charged to the wallet. The balance falls by the order total. A second tap does not charge it twice. |
| Track a delivery | Run the track flow on a day that has a delivery. | The stop shows the product, slot, and status. When the rider has sent a location, the rider name opens that point. Otherwise the screen says there is no location yet. |
| Rate a delivery | Run the rate flow after the stop is delivered. | The screen shows Rate 5. A score outside 1 to 5 is refused. |
| Subscription changes | On Subscriptions, pause, resume, skip a day, and set a vacation. | Later deliveries follow that change. The calendar shows the same days. |
| Addresses | Add a second address with a point inside a zone and delivery instructions. | The address is saved. A point outside the zones is refused. |
| Bills and support | Open Bills. Open Support and send a message. | The invoices match the dashboard. The message appears in the staff inbox. |
| Profile | Switch to Urdu and back. Add a family contact. Turn a notification channel off. Request deletion. | The layout follows the language. The contact is listed. The channel stays off. Deletion stays pending until a super admin approves it on Security. The ledger is still there after approval. |
| Offline customer reads | Open the home screen once, then turn the network off and open it again. | The saved home screen is shown, with the saved-data line. |
| Rider sign-in | Run the rider login flow. | An approved device reaches Start shift. A new device stays on Waiting for approval until staff approve it. |
| Shift and location | Run the shift flow. | The location explanation is shown before permission. Allowing it starts the shift. Refusing it does not start the shift. |
| Load-out | Run the load-out flow on a route that has products. | Save confirms the counts. A stop cannot be delivered before that confirmation. |
| Deliver with proof | Run the deliver flow. On the stop, also use Photo or Signature once. | The stop is delivered. The customer can see the proof. The wallet is charged for the delivered quantity. |
| Failed delivery | Run the fail flow on a different stop. | The stop is failed with Nobody home. Try again puts it back out and does not move the wallet. |
| Offline, then sync | Run the offline flow. | With the network off, Hand over cash shows the saved-on-this-phone line. After the network returns and the app opens again, the handover is sent. |
| Cash handover | Run the handover flow while online. | The handed-over amount on the rider home increases. The day is not closed by this step. |
| Cash and wallet top-up | On Cash collected, record cash and add the same amount to the customer wallet. | Cash is collected once. The wallet credit happens once. The customer gets a receipt. |
| Call the customer | On a stop, tap Call. | The dialler opens the masked number, not the customer's real number. |
| Rider report | On the rider home, write what happened and tap Report an issue, then Emergency. | Both appear on the rider's staff screen. They are not customer tickets. |
| Wallet console | As billing staff, request an adjustment. A different billing user approves it. | The requester cannot approve it. The ledger gains one line. Rejecting a second request does not move money. |
| Gateway file | Import a settlement file of confirmed gateway references. | Matching top-ups are marked settled. A mismatch stays flagged. |
| Promotions | Create a promo, apply it on a top-up, and review a shared-device reuse. | The promo credits the wallet once. The same code on a shared device does not credit a second customer. A third top-up in one hour is listed for review and the payment still stands. |
| Products, zones, and segments | Add an add-on product, sketch a zone, and save a segment. | The product appears in the app catalogue. The zone uses the sketched corners. The segment can be chosen for a campaign. |
| Live map and riders | Open the live map while a shift is on. Approve a rider device. | The rider's last point is shown. The device can sign in after approval. |
| Customer 360 | Open a customer. | The profile shows the subscription, wallet, and recent activity. The push token is not shown. |
| Notifications | Send a campaign to a segment, outside quiet hours, to a customer with one channel on. | One message is sent on that channel. A send during quiet hours waits. A customer who opted out is not sent that channel. |
| Reports | Open each report, including wallets, top-ups, credits, cohorts, demand, rider performance, products, and collections. Download PDF. | The figures match the screen. PDF downloads. Outstanding stays on the aging report. |
| Security | Open Security as a super admin. | Pending data requests and open sessions are listed. Approve, reject, and revoke are available. An operations manager can open the page and cannot approve or revoke. |
| Sessions | Revoke one staff session that is not the one you are using. | That session cannot be used again. |
| Backups | Follow the restore steps in the runbook on a copy, not on the live database. | A backup with a bad checksum is refused. A good backup loads. |
| Morning load | Run the k6 script for the full 30 minutes against staging. | 5,000 customer opens and 100 riders complete. Fewer than 1% of calls fail. |
| Devices | Walk the matrix below. | Each listed device completes sign-in, the home screen, and one delivery action. The web app does the same customer steps in a phone-width and a desktop-width window. |

## Device matrix

The rider app is walked on Android. The customer app is walked on every row, including the web column where it applies. Fill the result when that device has been used. This copy has not been walked.

| Device | System | Memory | Customer app | Rider app | Web |
|---|---|---|---|---|---|
| Low-end Android | Android 10 or newer | 2–3 GB | Not run | Not run | |
| Recent Android | Current Android | | Not run | Not run | |
| iPhone SE | Current iOS | | Not run | | Not run |
| Recent iPhone | Current iOS | | Not run | | Not run |
| iPad | Current iPadOS | | Not run | | Not run |

## Sign-off

The client walks this list and signs below. This copy has not been signed.

Name:

Date:

Result:
