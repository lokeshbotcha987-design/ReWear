# ReWear Connect development plan

29 Dec 2026 · @lokesh

## Scope of the first release

Build one complete loop first: an organization posts a need, a donor offers matching clothes, and the status is tracked until distribution. This plan assumes a team of four students, 12 weeks from 4 January 2027, a pilot in one district and free tools. Adjust the schedule if any of these differ.

| Area | Build in the 12 weeks | Leave for later |
| --- | --- | --- |
| Accounts | Donor, organization, volunteer and admin logins; organization verification | Social login, OTP by SMS |
| Donations | Multi-item listing with photos, drop-off, status timeline; photo category suggestion after week 7 | QR code per batch |
| Matching | Rule-based score between donations and needs | Demand prediction |
| Logistics | Collection point map, simple volunteer pickup | Route optimization, live tracking |
| Records | Inventory, distribution records, impact counts | Advanced analytics |
| Reach | Mobile-friendly website, in-app notifications, email if time allows | Mobile app, WhatsApp, Tamil interface |

Volunteer pickup is the first thing to cut if the team falls behind. Drop-off alone still completes the loop.

## Tech stack and structure

Use React, Node.js with Express, and PostgreSQL on Supabase, so the application code is all in one language.

| Layer | Choice | Note |
| --- | --- | --- |
| Frontend | React (Vite) with Bootstrap, hosted on Vercel | One app, with a separate dashboard per role |
| Backend | Node.js and Express REST API, hosted on Render | Modules: auth, organizations, needs, donations, pickups, admin |
| Database | PostgreSQL on Supabase | Keep schema changes as numbered SQL scripts in the repository |
| Maps | Leaflet with OpenStreetMap tiles | Show attribution; users drop a pin, so no address lookup service is needed |
| Login | Hashed passwords (bcrypt), token in an HTTP-only cookie | Role checked on the server for every request |
| Photos | Supabase Storage, uploaded through the API | Render’s free disk does not keep files |

Keep one repository with `client`, `server` and `database` folders.

## Data model and status workflow

Your table design needs changes before any code, mainly because one donation often holds several kinds of clothing.

| Gap in the current design | Change |
| --- | --- |
| A donation has only one category and size | Add `donation_items`: category, size, age group, gender, season, and counts listed, accepted, rejected and distributed |
| A donation is not linked to a receiver | Add `organization_id`, `need_id`, `point_id` and delivery method to `donations` |
| No history behind the timeline | Add `donation_status_history`: status, who changed it, when, note |
| An organization has no login or documents | Add `organization_members` and `organization_documents` |
| Volunteers have no profile | Add `volunteer_profiles` with service area and approval status |
| Notifications have no storage | Add `notifications` |
| Distribution covers whole donations only | Add `distribution_items` so part of a donation can be given out |
| Need and inventory totals could drift | Calculate them from item counts instead of typing them in |

![Diagram: Each donation moves through fixed stages, with three ways out (donation status workflow)](images/chart-3490e9017a22111f.png)

+ Listed · donor submits
+ Accepted · organization
+ Collected · volunteer (pickup)
+ Received · organization
+ Inspected · count per item
+ Sorted · into inventory
+ Distributed (highlighted) · record saved
+ Declined
+ Cancelled by donor
+ Unsuitable items
+ Listed → Accepted
+ Accepted → Collected
+ Collected → Received
+ Accepted → Received: drop-off: skips Collected
+ Received → Inspected
+ Inspected → Sorted
+ Sorted → Distributed
+ Listed → Declined
+ Accepted → Cancelled by donor
+ Inspected → Unsuitable items

The server should allow only these moves, and only by the right role. Admins review organizations and reported listings, not every donation, so donors are not kept waiting.

## Matching algorithm

Match in two steps: filter out what cannot work, then score what is left out of 100. It is simple to explain in a viva and easy to test.

**Filters:** same category and age group, open need, verified organization, within 25 km, and a condition the organization accepts.

| Factor | Points | How it is scored |
| --- | --- | --- |
| Size | 30 | 30 for an exact size, 15 for one size away, 0 otherwise |
| Distance | 30 | 30 × (1 − distance in km ÷ 25) |
| Quantity | 25 | 25 × (usable quantity ÷ quantity still needed), at most 25 |
| Waiting time | 15 | 15 × (days the need has been open ÷ 30), at most 15 |

Example: 15 size M items, offered against a need for 20 in M or L, 4 km away and open 15 days, score 30 + 25.2 + 18.75 + 7.5 = **81**. Show the top three matches scoring 50 or more, and let the donor choose. Calculate distance from the two map pins with the Haversine formula.

## Schedule and team roles

Finish the core loop by week 7 and use the remaining five weeks for extras, testing and the report. Week 2 includes Pongal, so plan only light work then.

![Chart: The core loop works five weeks before the project ends (12-week schedule)](images/chart-9ed124219473cd85.png)

+ 12-week build plan, 2027
+ Jan 4 · Jan 18 · Feb 1 · Feb 15 · Mar 1 · Mar 15 · Mar 29
+ Requirements and design · Jan 4 to Jan 17
+ Accounts and verification · Jan 18 to Jan 31
+ Donations, needs, matching · Feb 1 to Feb 14
+ Tracking and distribution · Feb 15 to Feb 21
+ Core loop demo · Feb 21
+ Map, inventory, impact · Feb 22 to Mar 7
+ Volunteer pickup · Mar 8 to Mar 14
+ Testing and fixes · Mar 15 to Mar 21
+ Deploy, report, demo · Mar 22 to Mar 28

| Stage | Done when |
| --- | --- |
| Requirements and design | Wireframes, database schema and API list are agreed |
| Accounts and verification | Admin can approve an organization and add its collection points |
| Donations, needs, matching | A donor lists several items and sees ranked matches |
| Tracking and distribution | One donation goes from Listed to Distributed on screen |
| Map, inventory, impact | Counts on the dashboard agree with the database |
| Volunteer pickup | An approved volunteer completes a pickup |
| Testing and fixes | All test cases below pass |
| Deploy, report, demo | The live site works with sample data |

| Role | Owns |
| --- | --- |
| Member 1 | Frontend layout, donor screens, map |
| Member 2 | Login, permissions, API, deployment |
| Member 3 | Database, matching, inventory, reports |
| Member 4 | Organization, admin and volunteer screens, testing, documentation |

Everyone writes code and reviews one another’s changes. Agree each week’s tasks on Monday and demo them on Saturday.

## Testing, security and risks

Test permissions and item counts hardest, because mistakes there expose personal data or give false impact numbers.

- [ ] A donation goes from Listed to Distributed, with each step in the history
- [ ] A donor cannot open another donor’s donation by changing the ID
- [ ] An unverified organization cannot post needs or see donations
- [ ] Accepted plus rejected items never exceed listed items
- [ ] Distributed items never exceed accepted items
- [ ] A volunteer sees a pickup address only after being assigned
- [ ] Uploads that are not images, or are too large, are refused
- [ ] Matching scores agree with hand-worked examples

Store no recipient names or photos; distribution records need only counts, date and program. Ask donors for photos of clothes only, without people.

| Risk | Response |
| --- | --- |
| No real organization joins in time | Contact two or three in week 1; demo with clearly labelled sample data if needed |
| Scope grows | Add nothing new before the week 7 demo |
| Unusable clothes arrive | Show the acceptance rules on the form and record rejected counts |
| Home pickup raises safety concerns | Approve volunteers by hand and offer drop-off by default |
| One member’s part blocks others | Agree the API list in week 2 and use sample data until it is ready |

## Deployment plan

Host the React site on Vercel, the API on Render, and the database and photos on Supabase, all on free plans. Put an empty working app online in week 2, so hosting problems show up early.

![Diagram: Only the API on Render touches the database (deployment layout)](images/chart-4794bccf4a4c920a.png)

+ ML service · also on Render, suggests category
+ /api requests passed on
+ Browser · phone or laptop, all four roles
+ Vercel · serves the React site
+ Render (highlighted) · Express API, checks roles
+ Supabase · PostgreSQL and photo storage
+ Browser → Vercel
+ Vercel → Render
+ Render → Supabase
+ Render → ML service
+ Supabase → Browser: photos, through short-lived signed links

Vercel forwards `/api` requests to Render. The browser sees one address, so the login cookie works without cross-site settings.

### First deployment

1. Create the GitHub repository under one member’s personal account, because Vercel’s free plan [cannot connect organization-owned repositories](https://docs.vercel.com/docs/limits).
2. In Supabase, create `rewear-dev` and `rewear-live` in Singapore. Run the SQL scripts and create a private `donation-photos` bucket.
3. Turn off Supabase’s Data API, which the app does not use, and [enable row level security](https://supabase.com/docs/guides/database/row-level-security) on every table.
4. In Render, create a web service in Singapore with root folder `server`, build command `npm ci` and start command `npm start`. Listen on the `PORT` variable and add `/api/health`.
5. In Vercel, import the repository with root folder `client` and add the `vercel.json` below.
6. Test login and a photo upload on a phone. Have a teammate merge a change and confirm it deploys.

```json
{
  "rewrites": [
    { "source": "/api/:path*", "destination": "https://YOUR-API.onrender.com/api/:path*" },
    { "source": "/(.*)", "destination": "/index.html" }
  ]
}
```

| Variable (set in Render only) | Value |
| --- | --- |
| `DATABASE_URL` | Supabase [session pooler string](https://supabase.com/docs/reference/postgres/connection-strings), port 5432; the direct one needs IPv6 |
| `SUPABASE_URL`, `SUPABASE_SECRET_KEY` | For uploading photos and creating signed links |
| `JWT_SECRET` | A long random string for login tokens |

Never put the secret key in React code or in Git.

### Free plan limits

Checked 29 Dec 2026.

| Service | Limit | What to do |
| --- | --- | --- |
| [Render](https://render.com/docs/free) | Sleeps after 15 idle minutes and takes about a minute to wake | Open the site a few minutes before a demo |
| [Render](https://render.com/docs/free) | Local files are lost; email (SMTP) ports are blocked | Store photos in Supabase; send email through a provider’s web API |
| [Supabase](https://supabase.com/pricing) | 500 MB database, 1 GB files, 2 active projects | Shrink photos before upload |
| [Supabase](https://supabase.com/pricing) | Pauses after a week of inactivity; [no automatic backups](https://supabase.com/blog/pricing) | Check it weekly and export the database with `pg_dump` |
| [Vercel](https://vercel.com/docs/limits/fair-use-guidelines) | Non-commercial personal use only | Fine for a college project; upgrade before any commercial use |

### Releasing changes

Merge reviewed work into `main`, which Render and Vercel deploy automatically. Run new SQL on `rewear-dev`, then on `rewear-live`, before merging code that needs it.

Vercel preview links use the live API with this setup, so test with sample accounts. A code rollback does not undo database changes; export the database first.

- [ ] Resume Supabase if paused and wake the Render service before the demo
- [ ] Export the live database
- [ ] Keep a copy running on one laptop in case the network fails

## ML photo classification on Render

The model suggests a clothing category from the donor’s photo, and the donor confirms or changes it. Run it as a second web service on Render, after the week 7 core demo.

| Part | Choice |
| --- | --- |
| Model | MobileNetV3-Small with transfer learning, trained in Google Colab |
| Format | ONNX, about 10 MB |
| Service | Python FastAPI with ONNX Runtime, in an `ml-service` folder |
| Start command | `uvicorn main:app --host 0.0.0.0 --port $PORT` |
| Access | Only the Express API calls it, sending a secret `ML_API_KEY` header |
| Express settings | `ML_SERVICE_URL` and `ML_API_KEY` |

Do not install TensorFlow or PyTorch on the server. Free services have [limited memory and sleep when idle](https://render.com/docs/free), and share the monthly free hours with the API.

Wake the service when the donation page opens. If it does not answer within a few seconds, the donor picks the category by hand and carries on.

- [ ] Choose 6 to 8 categories, including sarees and churidars
- [ ] Collect and label photos of clothes only, without people, from week 2
- [ ] Keep some photos aside and report accuracy on them
- [ ] Store the suggested and confirmed category in `donation_items`
- [ ] Check memory use on Render before connecting it to the form

## First week actions

- [ ] Confirm team size, deadline and the technologies your college allows
- [ ] Talk to two or three local organizations about what they accept and how they record it
- [ ] Write one page of donation acceptance rules
- [ ] Sketch the donor, organization and admin screens
- [ ] Draw the database diagram with the changes above
- [ ] Create the repository and run an empty React, Express and PostgreSQL app on every laptop
