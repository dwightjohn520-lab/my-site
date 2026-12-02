# MCH-PMS – Magbenteh Community Hospital Pharmacy Management System
Front end (VS Code project) → Google Apps Script API (`backend/Code.gs`) → Google Sheets database.

```
mch-pms/
├─ index.html          app entry (project root)
├─ config.js           paste your Apps Script /exec URL here
├─ manifest.webmanifest, sw.js    installable app (PWA)
├─ css/style.css   js/api.js  js/app.js  js/pwa.js
├─ assets/backgrounds/   one supplied Magbenteh hospital photo and nine pharmacy/medicine photos
├─ assets/hospital-logo.png   supplied hospital logo
├─ assets/hospital-logo-transparent.png   transparent-background logo used on the landing page
├─ icons/              192 and 512 px app-icon sizes of the supplied logo
└─ backend/Code.gs     the only Apps Script file
```
## Setup
1. Open the Google Sheet you want to use as the database.
2. In that sheet, select Extensions > Apps Script. Replace the editor contents with `backend/Code.gs` and save. This must be a container-bound script opened from the target spreadsheet.
3. Run `setup` once and approve spreadsheet permissions. It creates the required database tabs and headers inside the currently open spreadsheet; it does not create another spreadsheet.
4. Run `authorizeEmailNotifications` once and approve permission to send registration email alerts.
5. Deploy > New deployment > Web app > Execute as **Me**, access **Anyone** > copy the `/exec` URL.
6. Paste the URL into `config.js`. Opening the URL in a browser should show `{"ok":true,...}`.
7. VS Code: install *Live Server*, right-click `index.html` > Open with Live Server. When the Users sheet is empty, the first person to register becomes Super Admin. Later registrations remain pending until an active Super Admin approves them.
8. Publish the folder on any HTTPS host (Netlify Drop, GitHub Pages, Firebase Hosting). Android/desktop: tap **Install app**. iOS: Share > Add to Home Screen.

After editing Code.gs: run `setup()` again to update sheet headers and install the daily recycle-bin cleanup trigger, then Deploy > Manage deployments > Edit > New version. Setup adds the Sales sheet and migrates existing Admin accounts to Pharmacist; Super Admin can then change active Pharmacist/Admin roles from Admin control.

The homepage and workspace cycle through exactly ten local photos every five seconds: the Magbenteh Community Hospital entrance photo supplied for this project, plus nine pharmacy and medicine photos. The Unsplash photos are provided under the [Unsplash License](https://unsplash.com/license); the app caches the full set for offline use. Workspace photo opacity is balanced to keep cards and text clear. Unsplash photo credits: [Bernd Dittrich](https://unsplash.com/photos/people-inside-a-well-stocked-pharmacy-with-glass-doors-FOSgYGDktlE), [Ángel Nava](https://unsplash.com/photos/pharmacy-interior-with-glass-bottles-QXlPa21okgQ), [Navy Medicine](https://unsplash.com/photos/a-man-in-a-pharmacy-examines-a-bottle-D08dZ8UvWiY), [David Trinks](https://unsplash.com/photos/a-shelf-filled-with-lots-of-different-types-of-medicine-FLntgQJNjD0), [freestocks](https://unsplash.com/photos/white-and-red-labeled-bottles-0-HAIyTj7Xw), [Christine Sandu](https://unsplash.com/photos/white-and-blue-medication-pill-blister-pack-jwWtZrm67VI), [Melany @ tuinfosalud](https://unsplash.com/photos/a-close-up-of-pills-and-tablets-on-a-table-cM2j0Ksn0VU), [Melany @ tuinfosalud](https://unsplash.com/photos/white-and-red-medication-pill-on-yellow-box-X9MgAxJX8eU), and [Chelms Varthoumlien](https://unsplash.com/photos/white-and-black-plastic-bottles-Y5N3uPzJayk).

## Workspace features
- Each pharmacy module opens as a searchable, filterable register with all module fields, calculated totals, pagination, and Add/View/Edit/Delete actions. Deleting a record moves it to the Recycle bin for 30 days; users with delete permission can restore it or permanently delete it sooner. Expired records and their linked system transactions are automatically purged daily. `setup()` migrates existing archived records into the bin. Consumables totals are calculated from quantity × unit cost. Consumables entry supports multiple item lines per submission, with a shared reference, ward, and date; the date defaults to the year selected in the top bar, and month/year follow any date change.
- Sales has a separate register for dated amounts classified as Inpatient or Outpatient. Filter by patient type, recorder, year, half-year, quarter, month, or day; Admin and Super Admin can view period totals, category breakdowns, bar charts, and print the filtered view. Sales entries are attributed to the creator's full name.
- The selected financial year is saved in the browser and restored on the next visit. Open registers, reports, and Sales refresh their data automatically while the app is open.
- If the app loses its connection to the server, it shows a persistent retryable dialog instead of a temporary toast. It detects browser offline/online events and times out stalled API requests.
- Reports can be filtered by year, month, quarter, or half-year. Bar, pie, and item-quantity histogram charts accompany totals and percentage rankings for departments, wards, items, MOU organizations, staff medical, and undertakings. Consumables reports show total units and amount by item, ward, and ward-item combination; organization and staff tables show both individual and all-group totals. Written analysis can be downloaded as a text report or printed. Department reports use `Wards.Department` and `Staff_Register.Department`; populate those fields to include linked records. `setup()` adds the Wards department column to existing sheets. MOU records are grouped by organization because they do not have a department field.
- Profile settings let each user update their name, email, username, password, and profile photo. Photos are resized in the browser, displayed as circular avatars, and stored in the Users tab; accepted image formats are JPEG, PNG, and WebP.
- Active Super Admins receive an email for each new pending registration and can approve, reject, change active Pharmacist/Admin roles, promote, or delete accounts in Admin control from a phone or computer. Registration email requires the one-time `authorizeEmailNotifications()` authorization.
- Pharmacists can add records and edit, delete, or restore only records they entered. They do not have Reports, print/PDF controls, aggregate financial summaries, or Admin control. Admin is read-only, with access to reports and print/PDF but no data entry, editing, deletion, Admin control, or Recycle bin. Super Admin has full access.
- Accounts are disabled and retained in the audit trail when deleted. Deleting the last active Super Admin requires transferring ownership to an active Admin or Pharmacist first; self-deletion also requires the current password. If multiple Super Admins exist, one may delete their own account while another remains active.
