# Admin

Sign in with the email and password you were given. The left menu shows every area you are allowed to open.

[Screenshot placeholder: sign-in page]

## People and access

Open Users to add a staff account or turn one off. Open Roles to choose what each role can see and change. A person only sees the menu items their role allows.

[Screenshot placeholder: users page]

Open Audit log after a change. It lists who did it and when.

[Screenshot placeholder: audit log]

## Customers

Open Customers. Use the search and the zone, status, and slot filters to find a household.

To bring in an existing list, use Import customers. The file is a spreadsheet saved as CSV. The first row is the column names:

`name, phone, address, lat, lng, product, qty, slot, startDate`

`product` is the pack, such as `1L` or `0.5L`. `qty` is 1 to 10. `slot` is `MORNING` or `EVENING`. `startDate` is `YYYY-MM-DD`. `lat` and `lng` are the address pin. The zone is chosen from that pin.

Optional columns: `language` (`EN` or `UR`), `label`, `instructions`, `whatsapp` (`yes` or `no`).

Click Check file first. Each problem is listed with its row number. Nothing is saved. Click Import to save the rows that passed. Rows with a problem are left out. A phone that is already a customer is reported and is not replaced.

[Screenshot placeholder: customer import]

## Reports

Open Reports, pick the start and end dates, and choose the report. Export downloads the same figures as CSV or Excel.

[Screenshot placeholder: reports]
