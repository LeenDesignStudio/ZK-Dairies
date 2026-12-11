# Design check

There is no Figma file in this repository, so these notes compare the built screens with the frames described in the build plan and with the green palette (`#00803A`, `#0A4026`, `#EAF5EE`, `#0E2218`, `#4A5A52`, `#E2E9E5`, `#F6F8F7`). A pixel check against a Figma file needs that file.

## Staff dashboard

| Screen | What it does now | Difference from the earlier frames |
|---|---|---|
| Sign in | Green button, dark green panel, light page | The early frame used a navy panel and a blue button |
| Home | Greeting, counts, morning zones, needs attention | The customer-changes table is still empty. There is no feed for it |
| Dispatch | Date, morning and evening, pouch totals, rider columns | Same structure as the dispatch frame |
| Deliveries | Seven day cards, filters, table | Same structure as the schedule frame |
| Live map | Street tiles and riders who are on shift, with delivered, failed, and still-out counts | Was a list of map links. Google tiles need a maps key |
| Riders | Devices, shifts, cash, per-delivery rate, period statement | The rate and the paid statement were not on the early frame |
| Zones | Corners clicked on a street map. An existing zone loads its corners back onto the map, then saves the new shape | Was a blank sketch, not streets. Google tiles need a maps key |
| Customers and profile | Search, subscriptions, thread, wallet | Same job as the CRM frame |
| Segments, campaigns | Audience and a queued send | No 500-person cap on the screen |
| Support | Waiting list, chat, tickets | Same layout as the inbox frame |
| Billing | Weekly run, payments, billing mode, wallet statements | Mode switch is new |
| Wallet, promotions, reconciliation | Ledger approval, promos, day close | Same jobs as the operations frames |
| Inventory, products | Stock, price, add-ons | Same jobs |
| Reports | Date range, CSV, Excel, PDF | Same job |
| Templates, users, security, roles, audit | Staff tools | Roles now also lists people by team and branch |
| Design | Component demo | Not a product screen |

WhatsApp chat pictures in the design notes are not dashboard screens.

## Customer app

Sign in, code, new account, home, addresses, subscriptions, calendar, shop, wallet, invoices, support, profile, and the delivery screen.

The delivery screen shows the rider on street tiles and an ETA, and reads the position again every 45 seconds. The ETA is a straight line until a maps key is set. English and Urdu are both available. Urdu is right to left. Buttons and the page use the green palette.

## Rider app

Sign in, code, pending device, home, route, stop, load, cash, and the location explanation.

English and Urdu, right to left for Urdu, and the same green palette. The location screen explains tracking before the phone asks permission.
