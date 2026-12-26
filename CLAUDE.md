# Vehicle Management System (VMS), client DCM Shree Ram

Talk to the user in Hinglish, short and simple. The UI text of the app stays in English.

## What exists

Static app, plain HTML, CSS and JavaScript, no build step. Hosted on GitHub Pages.

- `index.html`, `css/style.css`: page and design. Keep this look (white, grey, navy). Do not redesign.
- `js/config.js`: roles, priority names, `ID_DOMAIN`, User ID rule. No sample data and no client list: the admin adds parking, units, gates, products, customers and users by hand in the portal.
- `js/store.js`: all reading and writing of data, only from Supabase (database functions, Storage, Realtime). Nothing about trucks is kept in the browser; only the screen state of the tab (open tab, search, half-filled entry form) stays in sessionStorage.
- `tests/`: local test with a fake Supabase in headless Chrome (`node tests/run.mjs`; parts `flow`, `setup`, `customers` and `layout` run at the same time, one part: `node tests/run.mjs setup`; screenshots at 360, 768 and 1440 px: `SHOTS=/some/folder node tests/run.mjs layout`, only some users: `WHO=guard1,mkt1`). It never touches the real project. `tests/fake-supabase.js` copies the rules of the SQL functions; keep it in step when the SQL changes.
- `js/app.js`: all screens and actions. Setup has 4 tabs: Parking, Units, Gates, Rules. The order is the same everywhere: Parking, Units, Gates, Products, Customers, Users. Show a parking name in text with `parkName()`, so "Birla Parking" does not become "Birla Parking parking".

## Goal now

Replace localStorage with Supabase, so users on different phones work on the same live data. The database starts completely blank. Only one login exists at first: the admin. No sample data and no seed data.

## Business rules (do not change without asking)

1. The guard makes the truck entry step by step: Type (outward or inward), Unit, Product, Customer (outward only), Truck and driver, Photo, Review. The next step stays closed until the current one is complete.
2. Products are filtered by unit and type. The gate comes from the product; the guard never selects it. A truck can have more than one product, for now only of the same gate.
3. Guard, GPS and Safety users belong to one parking and see only its trucks. A Call to Gate user belongs to one gate. Both are fixed when the admin creates the user.
4. After the entry, teams work in any order, none waits for another:
   - GPS (outward only): Yes or No.
   - Safety: OK or Reject. Safety can send the truck to QAD first, and cannot mark OK until QAD is done.
   - QAD: sees only trucks sent by Safety, marks them done.
   - Sales (outward only): OK or Reject. Sales can also set priority.
   - Marketing: sets priority only.
5. A truck is ready for its gate when: outward = GPS Yes + Safety OK + Sales OK; inward = Safety OK. Otherwise the gate must not see it.
6. Priority is Normal, High or Urgent. Sales and Marketing can change each other's priority, until the truck is called. Priority never calls a truck by itself.
7. A ready High or Urgent truck opens a popup at its gate, with "Call to gate" and "Later". If High becomes Urgent, the popup opens again.
8. Call to Gate calls the truck. The guard of that truck's parking sees which unit and gate called it. The gate then saves the gate entry and the record is closed.
9. A team can change its answer until the truck is called.
10. Sales and Marketing see the status of all trucks. Every other role sees only what its own work needs.
11. One truck number can have only one open record at a time.
12. Photos: Guard, GPS and Safety can add photos by camera or file. The admin decides in Setup for which of them it is mandatory.
13. One unit belongs to one parking only; a parking can have many units. The admin selects the parking when adding a unit, and can change it later in the Units table of Setup. The guard sees only the units of the own parking; the database refuses a truck for a unit that is not assigned to the guard's parking.
14. Customers: the admin adds and deletes them. The guard can add a name that is not in the list during an outward entry (`add_customer`; `customers.added_by` keeps the guard's name; an existing name is used again). The guard selects one customer for an outward truck; it may stay empty unless `settings.need_customer` is on (Setup > Rules). Inward trucks have no customer. The name is saved on the truck (`customer_name`).
15. Priority rules: only Marketing sets a priority (High or Urgent) for a customer and product together (`customer_priorities`, 1 = High, 2 = Urgent; no row = Normal). `create_entry` gives a new truck the highest priority of its customer and products. Rules apply to new entries only. Sales and Marketing can still change the priority of the truck (rule 6).

Not decided yet by the client, so keep today's behaviour and do not invent rules: what happens after a reject (today: on hold), products of two gates in one truck, QAD for inward trucks, gates and products of Unit-03 and Unit-05.

## Login

- Supabase Auth with password. Public sign-up is switched off.
- The first admin is created by hand in the Supabase dashboard. Its row in `profiles` has role `admin` and `must_change_password = true`.
- Login screen: User ID or email, password, a show-password button. Remove the "choose a user" list completely. Show one general message for a wrong login.
- If `must_change_password` is true, show only the "Set a new password" screen: new password twice, minimum 8 characters, different from the old one. No other screen or data opens before that. Enforce this in the database too, not only on the screen.
- Password change goes through a server function (Edge Function) that sets the password and clears the flag together. Until the flag is cleared the database shows a user only the own profile row.
- A "Change password" option is always available to the signed-in user.
- The admin adds users in the portal: name, User ID, role, parking or gate, temporary password. Every new user must change the password at first login. The admin can reset a password and disable a user. Nobody can remove or disable the last admin.
- Guards may have no email, so a User ID must be enough. Map it to an internal email address inside the app and the server function.
- Internal email = `<user id>@vms.tavishinfotech.com` (our own company domain; never use a domain that someone else could own). It is set in two places that must always be the same: `ID_DOMAIN` in `js/config.js` and in `supabase/functions/admin-users/index.ts`. The User ID rule (3 to 40 characters, a-z, 0-9, dot, _ and -; capitals become small) is checked in the app, the function and the database. Input with `@` is used as an email as it is. The first admin signs in with the email `vmsadmin@gmail.com`.
- Users: Edge Function `supabase/functions/admin-users` (create, reset, disable or enable; "Verify JWT" off). The caller must be an active admin with `must_change_password = false`. The admin cannot reset or disable the own user. Temporary passwords are never saved or logged.
- Password change: Edge Function `supabase/functions/change-password` (deployed with "Verify JWT" off; it checks the caller itself). It checks old passwords with a test sign-in, never by reading `auth.users`, and signs out the user's other devices. In Supabase Auth, "Require current password when changing password" is on, so nobody can skip the current-password check by calling Supabase directly.

## Security

- The browser gets only the project URL and the publishable key (`sb_publishable_...`), in `js/supabase-config.js`.
- The secret key (`sb_secret_...`) and the database password never go in this folder, in Git, or in chat. Creating users and resetting passwords needs the secret key, so do it in Supabase Edge Functions that first check that the caller is an active admin.
- Row Level Security on every table. No access without login.
- Truck changes go through database functions, one per action (create entry, set GPS, set safety, send to QAD, QAD done, set sales, set priority, call to gate, gate entry). Each function checks the role, the parking or gate, and the current state of the truck. The browser cannot update the trucks table directly.
- Photos go in a private storage bucket and open with short-lived signed links.

## Database

Tables: `profiles`, `parkings`, `parking_units`, `units`, `gates`, `products`, `trucks`, `truck_products`, `truck_photos`, `truck_log`, `settings`, `popup_seen`, `customers`, `customer_priorities`. Use ids for links between tables, not names. Save product and gate names on the truck as well, so old records stay correct after a rename. Write every action to `truck_log` with user and time. Keep all SQL in `supabase/migrations/`.

Use Supabase Realtime so another user's change appears without a refresh. After a lost connection, load again. Keep the tone and the "new truck" message working.

## How to work

- One step at a time, in the order below. After each step say what to test, then wait for the user's OK.
- Check the current Supabase docs before writing Auth, key, Storage, Realtime or Edge Function code.
- The user is a UI developer, not a database person. For anything done in the Supabase dashboard, give exact clicks.
- Ask before running anything that deletes data or changes the live project.
- Commit after each working step. Check that no secret is in the commit.

Steps:
1. DONE on 23 Dec 2026: Supabase project `vms-app` (Mumbai, free plan), public sign-up off, `supabase/migrations/20261223100000_vms_start.sql` already run in the SQL Editor, URL and publishable key in `js/supabase-config.js`. Do not run this file again. It was run by hand, so before the first `supabase db push` mark it as applied with `supabase migration repair --status applied 20261223100000`. Read the file first: the app must call its functions (`create_entry`, `set_gps`, `set_safety`, `send_to_qad`, `qad_done`, `set_sales`, `set_priority`, `call_to_gate`, `gate_entry`, `popup_later`). New database changes go in a new migration file. The first admin exists too: email vmsadmin@gmail.com, User ID `admin`, `must_change_password` true. A User ID login must also work for this user, although the email is a real one.
   Also run by hand already, kept only as a record: `supabase/migrations/20261223173000_parking_units.sql` (units of each parking). Do not run it again; before the first `supabase db push` mark it applied too: `supabase migration repair --status applied 20261223173000`. 
   Also run by hand already, kept only as a record: `supabase/migrations/20261225114500_unit_one_parking.sql` (one unit, one parking: `unique (unit_id)`, and the admin may update `parking_units`). Do not run it again; before the first `supabase db push`: `supabase migration repair --status applied 20261225114500`. The app saves the parking of a unit with an upsert, `onConflict: 'unit_id'`.
   Also run by hand already, kept only as a record: `supabase/migrations/20261226112000_customers.sql` (customers, priority rules, `p_customer` in `create_entry`, `settings.need_customer`). Do not run it again; before the first `supabase db push`: `supabase migration repair --status applied 20261226112000`. `create_entry` saves `priority_by = 'customer and product rule'` when a rule was used. Deleting a customer also deletes its rules; old trucks keep `customer_name`.
2. DONE: Login, first password change, sign out, change password.
3. Admin portal: parking, units, gates, products, rules, users. (Branch `step-3`.)
4. Truck flow for all roles on live data, with Realtime, popup and tone. (Built together with step 5 on branch `final`, waiting for the user's test on the real project.)
5. Photos in Supabase Storage. (Branch `final`.)
6. Full test with one user per role, outward and inward, on phone and desktop. Also test that a role cannot do another role's work. Then update `README.md`.

The app is always light (navy, white, grey), also on a device in dark mode: do not add a dark theme. When a file in css/ or js/ changes, raise the number after ?v= in index.html, so that phones do not keep the old file.
