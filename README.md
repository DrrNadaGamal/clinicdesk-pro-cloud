# ClinicDesk Pro Cloud

The server version of [ClinicDesk Pro](https://github.com/DrrNadaGamal/clinicdesk-pro). Same app, but the data lives in one shared database instead of one browser, so reception, the doctor, the patient's phone and the waiting-room screen all see the same queue.

Live demo (synthetic data only): https://clinicdesk-cloud.vercel.app

## What changes compared with the browser-only version

- **Shared database**: Supabase Postgres. Tables are prefixed `cdp_`, row level security is on with no public policies, and only the server function (service role key) reads or writes them. See `cloud/schema.sql`.
- **Real accounts**: email and password per person (scrypt hashes, 30-day sessions, login throttled per IP). Roles are enforced on the server for every write, not only hidden in the screen. Signing out wipes the local copy on that device.
- **Live sync**: every signed-in device pulls changes every few seconds and pushes edits right away (revision-based, last write wins by timestamp).
- **Patient pages without a login**: `/#/book`, `/#/checkin`, `/#/queue` use public API routes that expose no phone numbers and shorten names. Check-in needs the booking reference plus the last digits of the phone used to book.
- **Queue numbers come from the server**, one per doctor per day, under a database lock, so two phones can never get the same number.
- **Patient files on the server**: photos, X-rays and lab PDFs go to a private Supabase Storage bucket (`cdp-files`) through the API, so another device opens them too. Files up to 4 MB; bigger ones stay on the device that added them.
- **Patient portal on the server**: a patient signs in on their own phone with their phone number, the code the clinic gave them and their date of birth. The check runs on the server, not in the browser, and returns only that patient's records with a 30-minute token. Five wrong tries lock the code for 15 minutes and the clinic has to issue a new one. It is not national-ID verification and the screen says so.
- **The patient's own files in the portal**: X-rays, photos and reports the clinic attached to the record, opened from the phone with the portal token and nothing else. The record is also kept on the phone, so it still opens with no connection (with a clear banner saying it is the saved copy). The portal can be added to the home screen like an app.
- **Screen lock**: the app locks itself after 15 minutes without input and asks for the password again (also a "Lock" button in the top bar). It is a habit for shared clinic computers, not a security guarantee.

## Run / deploy

```bash
npm install
VITE_CDP_SERVER=1 npm run build            # server-mode front end
# Vercel: api/index.js is the API. Environment variables:
#   SUPABASE_URL, SUPABASE_SERVICE_KEY   (server only)
#   CDP_PUBLIC_CLINIC                    (clinic id the public pages show)
#   CDP_ALLOW_SIGNUP=1                   (only while creating a clinic, then remove)
# Run cloud/schema.sql once on the Supabase project.
```

Local API against a Supabase project: `node cloud/dev.mjs`.

## Honest limits

- Demo data only. Do not put real patient records in it yet: there are no backups, no audit of the host, and no review against Egyptian patient-data rules.
- Free tiers: Supabase Free pauses a project after a week without activity. A real clinic needs the paid plan.
- Attachments over 4 MB stay on the device that added them (the serverless function takes 4.5 MB per request). The free Supabase plan gives 1 GB of file storage.
- The screen lock asks for the password again but does not end the session or re-check the role.
- No WhatsApp bot. Messages open WhatsApp with the text ready for the receptionist to send.
- Check-in uses the Cairo date. Conflicts are last-write-wins, not field-level merges.
- The public sign-up route is closed on the live server.

---

# ClinicDesk Pro

An offline-first, bilingual (English and Arabic, right to left) clinic management app. It is the second generation of [ClinicDesk](https://github.com/DrrNadaGamal/clinicdesk) and folds in the patient self-booking idea from [NG Clinic Studio](https://github.com/DrrNadaGamal/ng-clinic-studio).

**Live demo:** https://clinicdesk-pro.vercel.app  (pick a team member to sign in, no password; data is synthetic and stays in your browser)

![Dashboard](docs/dashboard.png)

## What it does

| Area | What you get |
|---|---|
| **Patient self-booking** | A public mobile-first page (`#/book`): pick a doctor, service, day and a free slot, enter name and phone, get a reference number. The request lands in the clinic's "Online booking requests"; staff confirm or decline. Booked slots disappear for everyone. Patients can check their booking status with reference and phone. |
| **Appointments** | Day board per doctor, status flow (scheduled, waiting, with doctor, completed, no-show, cancelled), queue numbers, conflict-proof slots. |
| **Waiting-room screen** | `#/queue`: a TV view with "now serving" and the waiting numbers per doctor, updating live across tabs. Names are shortened. From v3.13 a newly called number gets a chime and is read out loud (tap the sound toggle once; browsers block audio before a tap), the waiting list shows the average wait, and the footer carries a QR to the self check-in page. |
| **Self check-in (v3.13)** | The QR on a booking now opens `#/checkin?ref=...` on the patient's own phone: it shows the visit, and one button ("I am here") puts them in the queue and gives the queue number, with how many are waiting before them. Reception keeps the typed/scanned reference box for walk-ins and for anyone without a phone. |
| **Messages** | Confirmation, reminder and "could not confirm" texts in Arabic or English. One click opens WhatsApp, SMS or copy with the text filled in. A log keeps what was prepared. |
| **Patient file** | Visit timeline with diagnosis and notes, weight and height growth charts, allergies with a drug-allergy warning when prescribing. |
| **Examination card (v2.9)** | Every visit carries a structured examination, not only free text: vitals as a set (blood pressure, pulse, temperature, SpO₂, respiratory rate, and GCS on the neurological template) plus a template of findings marked normal or abnormal. Six templates (general, neurological, vascular, skin, paediatric, oral); the visit form picks one from the doctor's specialty and you can switch it for that visit. Vitals are written into the same measurement names the Trends charts already use, so blood pressure, pulse, temperature and saturation get a trend line without retyping. The visit card shows the vitals and the abnormal findings as chips, and the printed sheet carries the vitals, the findings and the examination note. |
| **Charges (v3.0)** | A reception screen that closes the money loop in one action: pick the patient, pick what you are charging for (a clinic service, a lab test or a procedure, each with a price), add the doctor's fee, take the payment by cash, card or wallet, and record it. That creates the invoice in Accounts, records the payment, opens a lab order when the charge is a test, and prints a receipt. Every charge is tagged, so the screen shows what was collected today and the profit report counts it without any extra step. |
| **Reception (v3.1)** | The patient record carries the national ID, searchable and shown in the list, and a new patient can be registered and booked in one save: name, phone, ID, how they arrived (walk-in, referral, online, insurance), then doctor, service, date and a real free time, and the appointment lands on the board. The patient list also has a one-tap WhatsApp button on every row. |
| **Pediatrics (v2.3)** | Inside a child's file: a vaccination card built from the date of birth (Egypt's national programme, 0–18 months plus school-entry doses, optional doses switchable) with given / due / overdue status, dose records with batch and date, and a WhatsApp reminder for the guardians; WHO growth charts for weight, length, head circumference and BMI with P3–P97 bands, percentile and z-score from the LMS tables (0–60 months); a weight-based dose calculator (mg/kg per dose or per day, concentration → ml per dose and per day, with the usual daily maximum). |
| **WhatsApp booking agent (v2.5)** | The booking chat at `#/wa` reads what the patient types in Egyptian Arabic or English: "عايزة أحجز مع دكتورة سلمى بكرة 5 العصر" books the 17:00 slot. It shows only free times, refuses a time taken while the chat was open, offers the reminder with confirm / cancel / move buttons that really update the appointment, keeps a follow-up list of people who asked and did not book, and gives the clinic a booking link per doctor for a bio or an ad. The daily morning summary and end-of-day message are written for WhatsApp. A bot answering on the clinic's own number still needs the WhatsApp Business API and a server. |
| **WhatsApp booking chat (v2.4)** | A WhatsApp-shaped booking assistant at `#/wa`: the patient picks a doctor, service, day and a free time in the chat, types a name and phone, and a real booking request lands in the clinic's "Online booking requests" tagged WhatsApp. At the end it hands over a real `wa.me` link so the patient can send the same request to the clinic's number. The conversation runs in the page; a bot answering on the clinic's own WhatsApp number needs the WhatsApp Business API and a server. |
| **Booking by turn (v2.3)** | A doctor can work by turn number instead of fixed slots: the patient picks a day, gets the next turn and an approximate time, and the clinic can cap the cases per day. Both modes live on the same booking page. |
| **Diagnosis groups** | Patients are grouped automatically by the diagnosis written on each visit (spelling- and case-insensitive). Open a group to see its patients with phone, visit count and last visit; patient search also matches diagnoses. |
| **Measurement trends** | Any numeric measurement recorded on a visit (blood pressure, blood sugar, visual acuity…) becomes a trend chart in the patient's Trends tab, with latest and first values. Weight and height are included. |
| **Vascular & cath** | Inside the same patient file: an interactive arterial map (15 segments, click a vessel to mark normal, mild/severe stenosis, occlusion, bypass or stent, with a note and change history), a procedures list (type, date, vessel, side, access site, contrast volume, anticoagulation, outcome), and vascular visit fields (doppler ABI right/left, creatinine, eGFR) whose values also flow into the Trends charts. Additive to the dental record, same design. |
| **Photos and X-rays** | Upload images or PDFs to a patient's file (resized, stored locally). Viewer with brightness, contrast, invert and zoom. |
| **Dental chart** | Interactive 32-tooth chart (FDI numbering): healthy, cavity, filling, crown, root canal, implant, missing, a note per tooth and a change history. |
| **Branded prescription** | Clinic letterhead, doctor, patient, allergy line, medicines, advice, signature box. Print or save as PDF, in Arabic or English. |
| **Accounts** | Invoices with 14% VAT, partial payments, **installment plans** with due dates and overdue tracking, expenses by category, **profit report** (3/6/12 months), payments by method, CSV export. |
| **Roles and permissions** | Owner, doctor, receptionist, accountant. An editable permission matrix; the receptionist cannot open medical notes, the accountant cannot see patient medical data. |
| **Recycle bin and activity log** | Deletes are soft (patients, visits, invoices, expenses, files, appointments) and can be restored. Every action is logged with who and when. |
| **Offline** | A service worker caches the whole app. After the first load it opens and works with no connection; data is saved on the device. It can be installed from the browser menu. |

| Arterial map | Dental chart | Photos and X-rays | Profit report |
|---|---|---|---|
| ![Vascular](docs/vascular.png) | ![Dental](docs/dental.png) | ![Files](docs/xrays.png) | ![Profit](docs/profit.png) |

| Prescription | Arabic (RTL) | Phone booking |
|---|---|---|
| ![Rx](docs/prescription.png) | ![Arabic](docs/dashboard-ar.png) | ![Booking](docs/booking-mobile.png) |

| Self check-in (v3.13) | Check-in in Arabic | Waiting-room screen | The QR at reception |
|---|---|---|---|
| ![Check-in](docs/checkin.png) | ![Check-in Arabic](docs/checkin-ar.png) | ![Queue](docs/queue.png) | ![Self check-in card](docs/selfcheckin.png) |

More captures are in [`docs/`](docs): appointments board, installments, team permissions, waiting-room screen, X-ray viewer, offline mode.

## How it is built

React 18 + Vite, no UI library, hand-written SVG charts and dental chart. All data lives in the browser's IndexedDB behind a tiny store with a permission check on writes; a `BroadcastChannel` keeps other open tabs in sync (this is how the waiting-room screen updates). A service worker with a build-time precache manifest provides offline use. The interface is translated through a plain dictionary with `dir="rtl"` switching.

```bash
npm install
npm run dev        # http://localhost:5173
npm run build && npm run preview
npm test           # 110 unit tests: invoice maths, installments, slot rules, messages, diagnosis groups, trends, lab flags, staff pay, WhatsApp parsing, examination card, self check-in rules and queue numbering
```

Verified in a real browser (headless Chrome): online booking blocks the taken slot, staff confirm opens a prefilled WhatsApp link, installment payment, file upload and viewer, soft delete and restore, role restrictions, and creating an expense with the network switched off.

## Honest limits (read before calling it a product)

- **The examination card is a record, not a decision.** The normal/abnormal colouring uses general adult cut-offs (for example 90–140 systolic) and is only a cue; it does not diagnose, and it does not replace a specialty work-up. The six templates are a fixed list, and a clinic with a different documentation habit needs its own fields.

- **Single browser, not a shared system.** Data lives in the browser it was entered in. The patient booking page and the clinic app only meet when opened in the same browser. A real clinic needs a server and database so a patient's phone and the reception PC share data. This demo cannot do that.
- **Permissions are not security.** Roles are enforced inside the app. Anyone who can open the browser tools can bypass them. Real sign-in and server-side checks are required before real patient data goes in. The demo has no passwords.
- **Messages are semi-automatic.** The app prepares the text and opens WhatsApp or SMS for a person to press send. Sending by itself (reminders the night before) needs a WhatsApp Business API or SMS gateway account and a server.
- **No real patient data.** Everything is synthetic, including the X-ray images, which are drawn by code. No security or privacy audit has been done.
- Built after this list was first written, so read the version sections below: multi-branch support and insurance claims (v3.7), patient login through the portal (v3.6), a WhatsApp Business API send path (v3.4), cloud sync with a server and real accounts (v3.3). Still not built: recurring appointments, e-prescription integration, a lab analyzer connection, online payment, DICOM X-ray files.
- Offline caveat: the first visit needs internet to download the app.

## What v2.3 adds (pediatrics)

The pediatric clinic ads (Baseer / kashfyapp.com) led on four things this build did not have: a vaccination schedule, WHO growth percentiles, a weight-based dose calculator, and online booking by turn number. All four are now in, additively; nothing about the dental chart, the vascular module or the existing design changed.

- **Vaccination schedule** (`src/vax.js`): Egypt's national immunisation programme as published by the Egyptian Health Authority (birth doses, 2/4/6 months, 9/12/18 months, school entry), plus a switchable optional list (PCV, rotavirus, chickenpox, hepatitis A, flu). Due dates are computed from the date of birth; a dose is *due* inside 14 days of its date and *overdue* after it. The doctor can record a dose with date and batch, or edit or remove one. The paper card from the health office stays the official record.
- **WHO growth charts** (`src/growth.js`, `src/who-data.js`): the WHO Child Growth Standards tables (weight-for-age, length/height-for-age, head-circumference-for-age, BMI-for-age) for boys and girls, 0–60 months, with the LMS parameters. Percentiles and z-scores are computed with the LMS method and the normal CDF, so any measurement gets a percentile, not only the tabulated ones. Source: who.int child growth standards, downloaded 2026-11-29.
- **Dose calculator**: mg/kg per dose or per day, drug concentration in mg/ml, doses per day → ml per dose, ml per day and mg/kg/day, with a warning when a preset's usual daily maximum is exceeded. The five presets are typical pediatric starting points and are editable; they are not a validated formulary.
- **Turn booking**: a doctor with `bookingMode: 'turn'` shows a turn number and an approximate time on the public booking page instead of slots, with an optional daily cap.
- **Dashboard**: a "Vaccinations due" card lists the children whose card has a due or overdue dose.

Tests: `npm test` covers the invoice maths, scheduling and messages as before, plus z-score/percentile maths against WHO medians, month arithmetic, and vaccination status transitions (19 tests).

## What v2.5 adds (the WhatsApp agent, honestly)

The Boostrify pro ad sells an AI agent that answers patients on WhatsApp, Instagram, Facebook and the clinic's website, understands voice notes and pictures, shows only free slots, books by name and number, reminds with two buttons, reopens a cancelled slot, lets the patient reschedule from the chat, sends the owner a morning summary and a closing message, and keeps a file on everyone who asked but did not book. Split honestly:

Built here, working: the conversation reads free text in Egyptian Arabic or English (days, times, doctor names, specialties, phone numbers, "بكام", "ألغي", "أأجل") with a small rule-based reader and no external AI; it offers only real free slots from the same schedule; if a slot is taken while the chat is open it says so and lists what is still free; after booking it shows the reminder the patient would get, with three buttons that update the real appointment (confirm, cancel, move) and a cancelled time goes back to the free list; the clinic gets a booking link per doctor for an Instagram bio or an ad; a morning summary and an end-of-day message are built from the real schedule and invoices, ready to send on WhatsApp; and anyone who gave a phone number and left before booking lands in a follow-up list with a ready message.

Not built, because it needs a server: answering on the clinic's own WhatsApp number (WhatsApp Business API, a webhook and a server), Instagram and Facebook messaging, understanding voice notes and pictures (needs a speech and vision model), automatic sending of the reminder and the reports, and separate schedules per branch. The app says all of this on the page instead of pretending.

## What v2.4 adds (WhatsApp booking)

Roznama's ad sells one idea: the patient books inside WhatsApp and the booking appears in the clinic's schedule by itself. The part this app can honestly do without a backend is the conversation and the booking: `#/wa` is a chat-shaped assistant that reads the clinic's real free slots from the same store and writes a real request, then offers a `wa.me` deep link with the booking text so a person can send it from WhatsApp. The part it cannot do is being a WhatsApp bot on the clinic's number; that needs a WhatsApp Business API account, a webhook and a server, and the page says so at the bottom.

## Compared with the ads that inspired it

Baseer (kashfyapp.com, formerly كشفي) is a hosted Egyptian clinic system at 599–2,399 EGP/month with a server, a real WhatsApp number, an AI assistant, voice clinic notes, lab-result reading, inventory, consent forms, a patient portal and multi-branch support. This demo matches its pediatric tools and its booking model, and beats it on dental, vascular, imaging and offline use; it does not match the hosted parts, and it is not a product to run a real clinic on (see the limits above).

ClinicDesk Pro covers the headline features of ClinicFlow Hub (patient self-booking), Ayadty (child file with visits, branded prescription, queue) and Molarix (teeth chart, photos and X-rays, expenses, installments, profit, permissions, recycle bin, activity log, offline). Version 2.1 adds two ideas seen in Tabib Record's public materials: automatic patient groups by diagnosis and per-visit measurement trend charts (their AI paper-record scanning is not built; entry here is manual). Those are commercial products with accounts, hosting, support and real notifications; this is a demonstration build.

## License

MIT

## What v2.6 adds (gaps found against a commercial clinic-suite ad)

- **QR on booking confirmation.** A real QR code (qrcode-generator) carrying the booking reference, shown after booking and in "Check my booking". The dashboard has a "Check in by booking reference" box: type the reference or scan it with a scanner that types into the field. It only checks in a confirmed booking for today.
- **Booking page:** specialty filter chips and a "free times today / not available today" tag per doctor. No ratings: the app has no real patient reviews, so none are shown.
- **Dashboard:** average wait today (from check-in to being called in, measured from real timestamps now stored on each appointment), longest current wait, change vs yesterday, and a per-doctor "load today" bar (booked vs capacity).
- **Reminder queue** on the Messages page: progress for the chosen day and a "Remind next" button that opens the next unsent WhatsApp reminder. Still one tap per patient; no automatic sending.
- Demo seed data now carries synthetic check-in times so the average wait has numbers on a fresh load.

## What v2.7 adds (lab and pharmacy-lite)

- **Lab** (`#/lab`): order tests for a patient from a catalog of 10 common tests, mark the sample collected, type the results in. Each result is flagged low / normal / high against typical **adult** reference ranges (sex-specific where they differ); children get no automatic flag. Resulted orders can be sent to the patient on WhatsApp (prefilled, one tap). Orders live in the permission-checked store (`clinical.edit` to order or enter results).
- **Pharmacy** (`#/pharmacy`): clinic stock with reorder levels and expiry dates, dispense (optionally to a patient; blocked when the item is expired or the quantity exceeds stock), receive stock, add/edit items, movement log, low-stock and expiring-soon counts, and a reorder-list CSV.
- Limits: results are typed by staff, nothing connects to an analyzer or outside lab; the reference ranges are demo values a doctor must confirm; stock has one expiry per item (no batches), no suppliers or purchase prices, and dispensing does not add to an invoice. All names, orders and quantities are synthetic.

## What v2.8 adds (staff schedule, time off, commission report)

- **Staff & commission** (`#/staff`, owner only): weekly schedule per doctor (working days and hours, editable), time off by date range, and a monthly pay report per doctor: completed visits, no-shows, money collected, commission, optional fixed pay, total payable, CSV export and print.
- Schedule changes are real: working days, hours and time off feed the patient booking page and the WhatsApp booking chat, so a doctor on leave cannot be booked. Existing appointments are never moved or cancelled; the app warns how many fall outside a new schedule or leave.
- Commission base: money actually collected in the month on invoices that belong to the doctor's appointments, with VAT taken out in proportion. Invoices made without an appointment are shown separately and not shared out. Commission rates (35 to 45 percent) are demo values to be replaced per doctor.
- Limits: not payroll (no tax, insurance, advances or deductions), one rate per doctor, no per-service rates, no staff shifts other than doctors. Receptionist and accountant schedules are not modelled.

## What v3.7 adds (insurance claims and branches)

- **Insurance payers** in Settings: name, coverage percentage and a note, for the insurers the clinic deals with. The percentage is a default; each invoice can use it or not.
- **Split invoices:** pick a payer on an invoice and the totals show what the insurer covers and what the patient pays. VAT is calculated once on the whole invoice, then split.
- **Claims** (`#/claims`): one claim per invoice, with status (not sent yet, sent, approved, rejected, paid by the insurer), the insurer's reference, the approved amount and a rejection reason. The claim sheet prints on A4 with the clinic's details and can be saved as PDF.
- **Branches** in Settings: name, address and phone per location, a switcher in the top bar, and the branch recorded on new appointments and invoices. The switcher filters the appointments list, the invoice list and the claims list. The Accounts page shows a totals table per branch that is not affected by the switcher.
- Limits: nothing is transmitted to any insurer and no payer API is connected. A claim is a record the clinic keeps and sends by hand. Coverage is one percentage per payer (no per-service or per-patient limits, no co-pay tables, no approvals workflow). Branch filtering covers appointments, invoices and claims; the dashboard figures stay clinic-wide, and records made before a branch existed only appear under "All branches".

## What v3.8 adds (light HR)

- **HR** (`#/hr`, owner only): staff records for everyone who works here (name, role, phone, hire date, monthly salary, working here or left, note), leave requests with a type, date range and note, an approval step (approve or reject), and a monthly pay sheet per month.
- **Pay sheet:** monthly salary, unpaid leave days approved inside that month, the deduction at one thirtieth of the salary per day, and the net. CSV export.
- Limits: this is not payroll. No tax, no social insurance, no bank transfer files, no advances or bonuses, no attendance clock, no document storage. Leave is approved by the owner in the app and is not linked to the doctors' schedule or to bookings. Salary figures are typed by the clinic.

## What v3.13 adds (self check-in and a smarter waiting room)

Built after a commercial clinic-system ad (patient files, appointments, prescriptions, voice notes, online booking, WhatsApp reminders with a queue number, a smart queue display, a finance dashboard, any device) was sent for comparison. Most of that ad was already here; the one flow it showed that this app did not have was the patient checking themselves in from their own phone.

- **The booking QR is now a link, not text.** It used to encode `CLINICDESK:CD-XXXXX`, which a phone camera can only show as characters. It now encodes the check-in page with the reference in it (`#/checkin?ref=CD-XXXXX`), so scanning it opens the page.
- **Self check-in page** (`#/checkin`): the patient sees their visit (name, day, time, doctor, room, service) and taps "I am here". The appointment moves to waiting, gets the next queue number for that doctor that day, and the waiting-room screen updates. The page then shows the queue number, how many people are ahead, and a link to the waiting-room screen.
- **What it refuses, on purpose:** a booking for another day, a request the clinic has not confirmed yet, a cancelled or declined booking, and a visit that is already finished. Each one gets its own message instead of a queue number.
- **Typing the reference by hand needs the phone too.** When the page is opened from the QR the reference is enough. When someone types a reference into the page, the last four digits of the phone used to book must match.
- **Messages carry the same link.** The confirmation and reminder texts add one line with the check-in link, in Arabic or English, so a patient who never scans the QR can still check in from the message.
- **Reception still works the old way.** The "Check in by booking reference" box accepts a typed reference, the old `CLINICDESK:` text, or the full check-in URL, so a USB barcode scanner that types into the box keeps working. The dashboard also has a "Patient self check-in" card with the QR to print and put at the entrance, and a link to open the page.
- Limits, honestly: the check-in page and the clinic app share data only when they are open in the same browser, unless cloud sync (v3.3) is connected to a server. There is no SMS fallback if the patient has no smartphone, and a QR photographed from someone else's message can check that booking in (the reference is the only secret). Nothing here verifies who is holding the phone.
