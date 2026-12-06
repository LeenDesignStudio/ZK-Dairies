# Phase 1 acceptance checklist

Walk each row on the test WhatsApp number and the staff dashboard. Record the result and any issue. Written sign-off is at the end.

Staff sign in with the account for that role. Customers use WhatsApp.

| Deliverable | What to do | Expected result |
|---|---|---|
| WhatsApp registration | From a new number, open the registration form and submit name, address, product, quantity, slot, and start date. | The customer appears on the customer list with an active subscription. Staff do not retype the form. |
| Address outside the delivery area | Submit the same form with an address outside DHA, Gulberg, and Model Town. | The reply says the address is outside the delivery area. No subscription is created. |
| Zone and subscription | Register an address inside one of the three zones. | The subscription uses that zone, the chosen product, quantity, and slot, and the first delivery is on the start date. |
| Pause and resume | From a subscribed number, send `pause`, then `resume`. | Deliveries stop until resume. After resume, later deliveries are scheduled again. |
| Change quantity | Send a number from 1 to 10. | Later deliveries use that quantity. A number outside 1–10 is refused. |
| Change slot | Send `morning` or `evening`. | Later deliveries use that slot when the zone offers it. |
| Missed delivery | Send `missed`, then the delivery date. | That delivery is marked missed and a delivery ticket is opened. The bot stays in the chat. |
| Delivery alerts | Mark a stop delivered on the dispatch board. | The customer receives a delivery message when they have not opted out. |
| Weekly invoice | On Billing, run weekly billing for a Monday. | One invoice covers the previous Monday–Sunday. Only delivered milk is billed. The customer receives the invoice message. |
| Payment reminder | On Billing, run reminders for a customer with a balance due. | A reminder is sent on day 2, 5, and 7. A zero balance sends nothing. The same reminder is not sent twice. |
| Complaint and hand-off | Send `complaint` or `support`. | A complaint ticket opens, the chat is handed to a person, and the Inbox shows it. An agent can reply, add an internal note, and return the chat to the bot. |
| Dispatch | Open Dispatch, pick a date, and use Auto-assign, then Build routes. | Each zone shows its riders. A rider can print a manifest and mark a stop delivered or failed. |
| Cold-chain inventory | Open Inventory. Record a receipt, a load-out, a return, and a waste. | On-hand stock changes by those quantities. A temperature outside 0–4 is flagged. |
| Cash collection | On Billing, record a cash payment with a rider and a date. | The payment is confirmed, the oldest open invoice is reduced first, and that rider’s collection for the day increases. |
| Bank proof | Record a bank transfer and attach a photo or PDF, or send a photo on WhatsApp first. | The proof is stored and the payment shows as a bank transfer. |
| Daily reconciliation | Open Reconciliation for a date. Enter the cash handed over and close the day. | A matching day closes with no note. A difference asks for a reason and a note. A closed day cannot be closed again. Only an operations manager can correct it. |
| Reports | Open Reports and pick a date range. Export CSV and Excel. | Deliveries, subscribers, revenue, aging, reconciliation, stock, and tickets match the figures on screen. |
| Audit log | As a super admin, change a user, then open Audit log. | The change is listed with who did it and when. |
| Role access | Sign in as dispatcher, billing, support, and viewer. | Each person sees only their own menu. A dispatcher does not see Billing. Billing does not see Dispatch. Support does not see Dispatch. A viewer cannot change records. |
| Hosting | Open the staging site over HTTPS. | The site loads, and a damaged backup file is refused on restore. |

## Sign-off

The client walks this list on the test WhatsApp number and signs below. This copy has not been signed.

Name:

Date:

Result:
