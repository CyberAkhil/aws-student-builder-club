# AWS Student Builder Club | SATI Vidisha

A responsive student club website built with HTML, CSS, JavaScript and SVG. The club name and institute come from the brief and supplied poster. Club activities, dates, venues and reviews are illustrative. This prototype does not announce official events. The three learning links lead to official AWS sites.

## Live website

[Open the GitHub Pages website](https://cyberakhil.github.io/aws-student-builder-club/)

The Pages workflow publishes the frontend from `site/` on changes to main. It includes sample events, galleries, calendar downloads, learning resources and recruitment requirements. Run the Python server for application uploads, Excel reports, admin access and subscriptions.

## Run locally

On Windows with Python 3.11 or newer, extract the project and double-click **Start-Club.cmd**. It installs missing packages and opens http://127.0.0.1:8765/. Keep the server running. Press Ctrl+C in its terminal to stop it.

Alternatively run the following from the project directory.

```powershell
python -m pip install -r requirements.txt
python server.py
```

Use http://127.0.0.1:8765/ on this computer. Opening index.html directly or using static hosting alone cannot handle applications.

## Event admin and subscriptions

Open http://127.0.0.1:8765/admin and paste the private key from **%LOCALAPPDATA%\SATI-Cloud-Club\Admin-Key.txt**. A key is created on first launch. Keep it out of the project and sign out after use. Restarting the service ends current sessions.

Enter an event title, future date and time in IST, duration, location, category and description. **Save & notify subscribers** publishes the event, replacing the sample upcoming schedule. Edit an existing entry to change its details. Unchanged saves do not trigger emails. Expired events move to Past. Event covers are illustrative. Event data, subscriptions and the mail queue use the local SQLite database.

Visitors select **Subscribe** under Events. Confirmation is required before future event mail is queued. Applications do not subscribe anyone. Each message goes to one recipient and includes an unsubscribe link. The admin panel shows confirmation and delivery counts. SMTP acceptance does not prove inbox delivery.

### Enable email

Local use requires no credentials. Without SMTP, confirmation messages remain queued. To reach external subscribers, first deploy the Python service behind a public HTTPS URL, including the website and API. The URL must reach the same event database. Localhost links only work on the server computer.

On the server run `python setup_mail.py`. Enter the SMTP host, port 465 or 587, username, sender address, public HTTPS URL and dedicated SMTP credential. The script writes a plaintext smtp.json in the private application data directory. Restrict access to it. Never commit or share it. Typing ENABLE lets the running worker process pending messages. Remove the configuration from the data directory to pause delivery. The worker checks for updates every five seconds, retries transient failures and exposes a retry action after five failed attempts. Run one server instance per database.

## Recruitment records

The server validates the full name, enrollment number, email, year of study, branch, club domain and required phone number, records an ID and IST timestamp in SQLite and regenerates Excel. Confirmation follows the database commit. Retrying from the same form reuses the submission ID.

Select 1st, 2nd, 3rd or 4th year. A resume is required. Attach one PDF of up to 5 MB. The server checks the file extension, size and PDF markers. This is not a malware scan. The Resume column links to the uploaded file in the private Resumes folder alongside the workbook. Keep that folder with the workbook when moving or backing it up.

Open **%LOCALAPPDATA%\SATI-Cloud-Club\Applications.xlsx** in Explorer. If Excel locks the workbook, close it. The server retries every five seconds and on startup. Reopen it to see updates. Save manual edits in a separate copy because the report is regenerated. Back up applications.sqlite3 in the same directory. Both files contain personal information. Keep them private. Neither file is served by the website or included in the ZIP.

## Using the website

1. Open **Events**. The **Upcoming** tab opens by default. Select **View all events** to expand the list from three to six.
2. Open a card and select **Add to calendar** to download a sample .ics file. All events run from 2 to 3:30 pm India Standard Time. Importing the file is optional.
3. Switch to the **Past** tab in **Events** and choose any recap. Browse three illustrative photos and two fictional reviews per event. The About section introduces the club and three domains — Technical, Social Media and Content Writer.
4. Follow **Learning resources** for AWS Educate, Skill Builder and tutorials. These external sites require internet access.
5. Choose **Apply Now**, complete the required fields and submit to receive a reference number. This creates a real record.

## Project files

- [index.html](site/index.html) contains the navigation, introduction, resources and recruitment sections.
- [style.css](site/style.css) controls layout and responsive behavior. Montserrat ([license](site/Heading-License.txt)) and Plus Jakarta Sans are bundled under the [SIL Open Font License](site/Font-License.txt).
- [content.js](site/content.js) holds the sample events, recaps and domain descriptions. [events.js](site/events.js) renders the calendar, galleries and reviews and converts IST to UTC for calendar downloads.
- [club.js](site/club.js) manages navigation and dialogs. [recruitment.js](site/recruitment.js) submits applications. [subscriptions.js](site/subscriptions.js) handles email preferences.
- [server.py](server.py) serves the site and saves applications. [workbook.py](workbook.py) builds the Excel report. [settings.py](settings.py) defines local paths and upload limits.
- [admin.js](site/admin.js) runs the event editor. [club_events.py](club_events.py) handles admin access, calendar changes, subscriptions and queued email.
- The hero uses the supplied [recruitment poster](site/poster.png). [Lucide icons](https://lucide.dev/) are bundled with their [license](site/Icons-License.txt).
- Event covers and galleries use [Unsplash](https://unsplash.com/license) stock photography. They do not depict verified SATI events. Each filename in site/photos is the source ID at https://images.unsplash.com/photo-ID. Replace these images and the sampleRecaps entries in content.js with approved content before publication.
- [verify.py](verify.py) runs [check.cjs](check.cjs) and [event-check.cjs](event-check.cjs) with an isolated server and temporary workbook. With Node.js and Microsoft Edge installed, run `npm install --no-save playwright` and then `python verify.py` from the project root.

## Proposed AWS integration

![Proposed hosting architecture](architecture.svg)

The local website runs independently of AWS. [hosting.yaml](hosting.yaml) describes a proposed CloudFormation stack. It has been parsed locally but has not been deployed or tested on AWS.

A maintainer uploads only the contents of site/ to a private Amazon S3 bucket. Students visit the Amazon CloudFront HTTPS address. CloudFront redirects HTTP, serves index.html at the root and caches the static assets. On a cache miss, CloudFront signs the S3 request using Origin Access Control (OAC). The bucket policy grants object reads to the specified distribution and public access is blocked. Calendar creation stays in the browser.

**The template hosts only the frontend.** Route /admin and /api/* to the Python service for the complete site. Forward session cookies, disable caching for these paths, restrict admin access and configure the sender separately. Public recruitment would need an additional CloudFront origin for /api/* with POST enabled and caching disabled. The proposed EC2 service would store its SQLite database and Excel report on a private persistent EBS volume. Configure HTTPS, trusted host and proxy settings, origin checks, backups and abuse controls before launch. This extension is not deployed.

This design uses S3 and CloudFront directly. AWS Amplify Hosting is an alternative for teams that want managed Git deployments. A separate Amplify app is unnecessary for this setup.

## Optional static frontend deployment

AWS usage may incur charges. Use an authorized AWS account with AWS CLI credentials, a configured region and permissions for CloudFormation, S3 and CloudFront. Review the template before deploying. Run these PowerShell commands from the extracted project directory, stopping if any command fails.

```powershell
aws cloudformation deploy --template-file hosting.yaml --stack-name cloud-club
$outputs = (aws cloudformation describe-stacks --stack-name cloud-club --query "Stacks[0].Outputs" --output json | ConvertFrom-Json)
$bucket = ($outputs | Where-Object OutputKey -eq Bucket).OutputValue
$distribution = ($outputs | Where-Object OutputKey -eq Distribution).OutputValue
$address = ($outputs | Where-Object OutputKey -eq Address).OutputValue
aws s3 sync ./site "s3://$bucket/"
Write-Output $address
```

Open the printed HTTPS address. Verify that the page loads, the calendar downloads and an anonymous request to the S3 object URL is denied. After edits, repeat the sync and run `aws cloudfront create-invalidation --distribution-id $distribution --paths "/*"` to refresh cached files.

For cleanup, confirm the generated bucket contains only disposable demo files. Empty that bucket in the S3 console and delete the cloud-club stack in CloudFormation. Confirm stack deletion completes.

See [AWS guidance on CloudFront origin access](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-restricting-access-to-s3.html) and [managed cache policies](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/using-managed-cache-policies.html).

## Verification

The Edge test passed at 320, 390, 810, 951, 1024 and 1366 CSS pixels. It checks horizontal overflow, navigation, event tab switching by mouse and keyboard, expanded events, gallery cycling, review counts, resource and domain counts, calendar download and start time, empty form rejection and confirmed submissions. The Python test checks Excel rows, validation, restart, retry handling and recovery from a simulated file lock. The isolated tests also exercise admin publishing, location edits, confirmation, unsubscribe and separate email delivery using mocked SMTP. Live email delivery, physical devices, calendar imports and a live AWS deployment remain unverified.
