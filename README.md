# AWS Student Builder Club • SATI Vidisha

[Open the website](https://cyberakhil.github.io/aws-student-builder-club/) · [AWS architecture diagram](architecture.svg)

Task 1 is a responsive club website built with HTML, CSS and plain JavaScript. It has upcoming workshops, calendar downloads, a past event gallery, reviews, three recruitment domains and official AWS learning links. The sample chapter schedule, reviews and locations are illustrative.

## Run the site

Open `site/index.html` directly for a frontend preview. No build step or Python installation is required. GitHub Actions publishes the contents of `site/` on changes to main.

When `site/google.js` has no deployment URL, the site shows the sample schedule and recruitment requirements. It hides subscriptions and the admin link. To accept real data, connect the Google account that will own the club records.

## Connect Google Apps Script

1. Create a standalone project at [Apps Script](https://script.google.com/). Replace the starting code with [Code.gs](apps-script/Code.gs). Change WEBSITE only if the public site URL changes.
2. Save and run `setup` once. Review the permissions for Sheets, Drive, sending mail and the time trigger. The execution log gives the private Sheet URL. The script creates the private résumé folder separately and stores its ID and the admin key under Project Settings → Script Properties.
3. Choose Deploy → New deployment → Web app. Run as the owner, with access for Anyone if allowed by the college. This makes the form endpoint public. Keep the spreadsheet, script project and folder private.
4. Put only the deployed /exec URL in `scriptUrl` in [google.js](site/google.js). Publish the change to GitHub Pages. To release later script changes, edit the existing deployment and select a new version.
5. Use the footer’s Event admin link and the ADMIN_KEY from Script Properties. The key stays in memory until sign-out or reload. Never commit it.

## Data flow

- Applications require full name, enrollment number, email, phone, year 1–4, branch, domain and one PDF résumé up to 5 MB. Each application gets an ID and an IST timestamp. The Applications tab links to its private Drive file. Download an Excel copy from Google Sheets using File → Download → Microsoft Excel. PDF checks do not scan for malware.
- The first published event replaces the sample upcoming list. Event times are entered in IST. Visitors can download a calendar file. Past events appear after the scheduled end.
- Only confirmed subscribers get announcements. Recruitment does not subscribe anyone. A time trigger processes the Outbox every five minutes, subject to the sender's quota. Each message has an unsubscribe link. Accepted means handed to Google Mail. Use the admin panel to retry failed sends.
- A public deployment consumes the owner's storage and mail quota. Monitor usage and add abuse protection before wider distribution. The site does not import previous local records.

## Code map

- [index.html](site/index.html), [style.css](site/style.css) and [club.js](site/club.js) define the layout, navigation and dialogs.
- [content.js](site/content.js) holds sample content. [events.js](site/events.js) renders cards, galleries and calendar downloads.
- [recruitment.js](site/recruitment.js), [subscriptions.js](site/subscriptions.js) and [admin.js](site/admin.js) call the shared Google client.
- [Code.gs](apps-script/Code.gs) contains the server-side JavaScript for Sheets, Drive, MailApp and admin checks.

## Proposed AWS hosting

[hosting.yaml](hosting.yaml) defines a private S3 bucket and a CloudFront distribution. A maintainer would upload only the contents of site/ to S3. CloudFront would serve the files over HTTPS and sign origin requests using Origin Access Control. Apps Script would continue to handle form and event data. The AWS stack has not been deployed.

## Tests and credits

With Node.js, Microsoft Edge and Playwright installed, run `node check.cjs` and `node event-check.cjs`. These tests use [in-memory Google services](test-google.cjs) with the real script handlers. They cover six viewport widths, applications, PDF uploads, events, subscriptions and email logic. They do not prove live Google authorization or inbox delivery.

The hero uses the supplied poster. Event covers are illustrative [Unsplash photos](https://unsplash.com/license). Each filename in site/photos is the source ID at https://images.unsplash.com/photo-ID. Font and icon licenses are included in site/.
