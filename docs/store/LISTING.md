# Store listing

Publish these pages on the client's site, then paste the URLs into App Store Connect and Google Play. The pages are not live until the client hosts them.

Suggested paths, once a site exists:

- Privacy: the page in `privacy.md`
- Support: the page in `support.md`

## Customer app

Name: ZK Premier

Subtitle: Daily milk delivery

Short description (English): Order, pause, and pay for daily milk delivery in Lahore.

Short description (Urdu): لاہور میں روزانہ دودھ کی ڈیلیوری آرڈر کریں، روکیں، اور ادائیگی کریں۔

Full description (English):

ZK Premier brings daily milk to your door. See today's delivery, your wallet balance, and your next date. Change the quantity or the morning or evening slot, skip a day, or pause while you are away. Order an extra pack for a chosen date. Top up the wallet with JazzCash, Easypaisa, card, or a bank receipt. Follow the rider on delivery day, open the delivery proof, and rate the stop. Write to support in the app. Switch between English and Urdu.

Full description (Urdu):

ZK Premier روزانہ دودھ آپ کے دروازے تک لاتا ہے۔ آج کی ڈیلیوری، والٹ بیلنس، اور اگلی تاریخ دیکھیں۔ مقدار یا صبح و شام کا وقت بدلیں، ایک دن چھوڑیں، یا غیر حاضری پر روک دیں۔ منتخب تاریخ کے لیے اضافی پیک آرڈر کریں۔ JazzCash، Easypaisa، کارڈ، یا بینک رسید سے والٹ میں رقم ڈالیں۔ ڈیلیوری کے دن رائیڈر کو دیکھیں، ثبوت کھولیں، اور درجہ دیں۔ ایپ میں سپورٹ کو لکھیں۔ انگریزی اور اردو کے درمیان بدل لیں۔

Screenshots (English and Urdu), taken in the browser preview. A physical phone was not available, so these are not store-sized device captures yet.

1. Sign-in: `screenshots/customer-en-signin.png`, `screenshots/customer-ur-signin.png`
2. Home, with today's delivery and the balance: `screenshots/customer-en-home.png`, `screenshots/customer-ur-home.png`
3. Subscription: `screenshots/customer-en-subscription.png`, `screenshots/customer-ur-subscription.png`
4. Wallet: `screenshots/customer-en-wallet.png`, `screenshots/customer-ur-wallet.png`
5. Calendar: `screenshots/customer-en-calendar.png`, `screenshots/customer-ur-calendar.png`
6. Support: `screenshots/customer-en-support.png`, `screenshots/customer-ur-support.png`

## Rider app

Name: ZK Premier Rider

Short description (English): Today's route, delivery proof, and cash for ZK Premier riders.

Short description (Urdu): ZK Premier رائیڈرز کے لیے آج کا راستہ، ڈیلیوری کا ثبوت، اور نقد۔

Full description (English):

For ZK Premier riders. See today's stops in order, confirm the load before you leave, and open a map link for each address. Record a photo, a signature, or the customer's code. Mark a stop that could not be completed and try it again. Collect cash and add cash to a customer's wallet. The app keeps working without a connection and sends the updates when you are back online. Location is used only during your shift.

Full description (Urdu):

ZK Premier رائیڈرز کے لیے۔ آج کے اسٹاپ ترتیب سے دیکھیں، نکلنے سے پہلے لوڈ کی تصدیق کریں، اور ہر پتے کا نقشہ کھولیں۔ تصویر، دستخط، یا گاہک کا کوڈ درج کریں۔ جو اسٹاپ مکمل نہ ہو اسے وجہ کے ساتھ درج کریں اور دوبارہ کوشش کریں۔ نقد وصول کریں اور گاہک کے والٹ میں نقد شامل کریں۔ کنکشن کے بغیر بھی ایپ کام کرتی ہے اور کنکشن آنے پر اپ ڈیٹ بھیجتی ہے۔ مقام صرف شفٹ کے دوران استعمال ہوتا ہے۔

Screenshots, taken in the browser preview in English:

1. Location explanation, before the permission: `screenshots/rider-en-location.png`
2. Today's route: `screenshots/rider-en-route.png`
3. Stop detail: `screenshots/rider-en-stop.png`
4. Cash: `screenshots/rider-en-cash.png`
5. Handover: `screenshots/rider-en-handover.png`

## Play Data safety

Collected: name, phone number, address, delivery instructions, wallet and payment references, support messages, and (rider app only) precise location during a shift.

Shared with: the payment page the customer opens for JazzCash, Easypaisa, or card. Card numbers are not entered in the app.

Sold: no.

Encrypted in transit: yes.

Users can request deletion in the customer app. Staff confirm the request.

Location (rider): collected while the shift is on, about every 45 seconds, for the route and for the customer to see the delivery. Not collected after the shift ends. The app shows this explanation before it asks for permission.

## Apple privacy labels

Customer app:

- Contact info: name, phone, address
- Purchases: wallet top-ups and orders
- User content: support messages, ratings, delivery instructions
- Identifiers: account id

Rider app:

- Location: precise, while the shift is on
- Contact info: rider name and phone
- Identifiers: rider id and device id

## Location justification (Play and App Store)

The rider app needs location to show the customer where the delivery is and to keep the route for the office. The explanation is shown before the permission. Location stops when the shift ends. The customer app does not track the customer. An address pin is a point the customer chooses.

## Demo login for reviewers

Use the seeded demo accounts. Do not put the review code in the app or in this file.

Customer: +92 300 1110001 (Customer 1). On the review server set `REVIEWER_CUSTOMER_PHONE` and `REVIEWER_CUSTOMER_CODE`. The code signs that number in without a text message.

Rider: +92 300 9990001 (Ali Raza). Set `REVIEWER_RIDER_PHONE` and `REVIEWER_RIDER_CODE`. That code also approves the reviewer's device.

Write both codes in the store review notes, then remove the server values after the review. A normal customer still needs the text message. The review code does not work for any other number.

Staff dashboard sign-in is not part of the store listing.
