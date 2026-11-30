# Auto-building conference trips from booking emails: research report (late 2026)

**Scope and caveats.** This was web research only. No code was written and no repository was touched. Several primary sites could not be opened from this session: postmarkapp.com, aws.amazon.com, developers.google.com, support.google.com, flightaware.com and aerodatabox.com. For those, the figures come from search-result extracts of the official pages, or from third-party pages where marked. Check prices on the live pages before budgeting.

---

## 1. How the leaders do it

| Product | Inputs | Grouping into trips | Known weaknesses |
|---|---|---|---|
| **TripIt** | Forward to plans@tripit.com, or Inbox Sync (Gmail, Google Workspace, Microsoft 365, Yahoo, Outlook.com). It finds emails using keywords, known vendors and templates. On sign-up it looks back 7 days. [1][2] | Puts items into an existing trip when the dates overlap. Users can move items or merge trips by hand. [3][4] | Only reads the main inbox (not folders or labels), scans a few times a day, and you can't trigger a scan yourself. [1] It can post *other people's* trips. [5] Cancellations go to "Needs Review". [6] Flight changes need re-forwarding. [7] One user reports odd grouping by PNR. [8] |
| **Google** | Gmail "smart features" read schema.org markup and Google's own extraction. | The Google Travel trip view was **removed in 2023**. Reservations now only appear in Calendar. [9] | No trip grouping any more. |
| **Apple** | Mail reads schema.org JSON-LD or microdata (FlightReservation, LodgingReservation…) and makes Siri "suggested events" in Calendar. Senders must apply to an allow-list. [10][11] | Single events only, no trip concept. | The detection rules aren't documented, and developers report it working only some of the time. [12] |
| **Kayak Trips** | Forward to trips@kayak.com, or connect Gmail/Outlook. Accepts plain text, HTML and attachments. [13] | Putting an existing trip's name in the forward's subject files it into that trip. [13] | The forward must come from the email address on the account. Emails sent straight from a provider are rejected. [13] |
| **Wanderlog** | Forwarding (a separate address per trip), or a Gmail scan (Pro plan, flights and hotels only). [14][15] | The per-trip address decides the trip. | The address is hard to find, and one email can't be filed to two trips. [14] |
| **Tripsy** | A personal forwarding address. Users are told to set up mail rules per airline sender. After import it tracks gate and time changes. [16] | – | Gmail's forwarding-verification code has to be passed on by Tripsy support. [16] |
| **Flighty** | Email forwarding, scanning calendar events, or a TripIt import. [17] | Flights only. | – |
| **Navan / TravelPerk (now Perk)** | I found no public help pages about forwarding outside bookings. **Unverified.** | – | – |

**What to copy:**
- A forwarding address per user (Hoggy already has this).
- A subject-line or alias hint for which trip an email belongs to (Kayak).
- Grouping by overlapping dates (TripIt).
- A "Needs review" queue for cancellations and items the system isn't sure about (TripIt).
- Checking that the sender is the account owner (Kayak).

## 2. schema.org markup in confirmation emails

- Gmail and Apple both read FlightReservation, LodgingReservation, EventReservation, RentalCarReservation and TrainReservation as JSON-LD or microdata. [18][10] Google's documentation for this was still maintained in 2026, and I found no evidence it has been retired. [19]
- **Forwarding loses it.** Google's testing guide says: *"Gmail removes all markup when forwarding an email."* [20] Separately, Google only honours markup from registered senders that pass DKIM/SPF with a From domain that matches. [20] A normal forward is a new message from the doctor, so even markup that survived wouldn't count as from the airline.
- **Forward-as-attachment** keeps the original message (.eml), including its headers and formatting. [21] So the original markup and DKIM signature should be recoverable that way. This follows from the MIME format; I didn't test it. Outlook desktop has a history of trimming headers when attaching messages. [22]
- **How common the markup is among AU/NZ senders (Qantas, Virgin Australia, Air NZ, Jetstar, Booking.com, Expedia, Airbnb, Marriott, Hilton, Accor):** I found no published evidence either way. Don't assume it's there. A cheap check: collect 20–30 real confirmations ("Show original" in Gmail) and search for `application/ld+json` or `FlightReservation`.
- Google's own extraction system for Gmail ("Juicer") is described in KDD 2018 and CIDR 2020 papers. It moved from hand-written rules to machine learning. That tells you markup alone was never enough, even for Google. [23][24]

**Conclusion:** treat markup as a bonus when it's present (mostly with attached .eml files or auto-forward filters). Don't build the design around it.

## 3. Reading the mailbox directly instead of forwarding

**Gmail**
- `gmail.readonly` is a **restricted** scope. Google says verification "can potentially take several weeks", and apps that handle the data on their own servers need an **annual** security assessment (CASA) by a Google-approved assessor. [25][26]
- CASA cost reports conflict:
  - TAC Security's FAQ: Tier 2 at **$540/app/year** (discounted), $1,800 Enterprise; Tier 3 at $4,500. [27]
  - A Nov-2024 comparison: Tier 2 at $3,000–$6,000 depending on how fast the assessment starts. [28]
  - A vendor claim of $15k–$75k all-in, which is self-interested. [29]
- One forum report says self-scanning is no longer accepted for restricted scopes. [29] This is unverified.
- Budget **US$0.5k–6k a year plus several weeks of work each year**, and confirm with an assessor.

**Microsoft Graph `Mail.Read`**
- By default a user *can* consent to an app reading their own mailbox, but each tenant can turn that off. When it's off, users see "Need admin approval" and get nowhere unless the admin consent workflow is enabled. [30][31][32]
- Microsoft's managed default policy (rolled out mid-2025) already blocks users from consenting to Files/Sites scopes. [33]
- I found **no published policy from an AU health service** on third-party consent. Expect hospital tenants to be locked down: Victorian Government and WA Health guidance on M365 controls exist, [34][35] but this is inference.
- Exchange Online's default outbound policy also **blocks automatic forwarding to external addresses** (bounce code 5.7.520). [36] So doctors can't set up auto-forward rules from a hospital mailbox to Hoggy. Manual forwarding still works.

**Privacy (Australia)**
- Scanning a whole mailbox brings in other people's information and possibly health information (patient emails). That is far more than you need, which matters under APP 3 (collect only what's reasonably necessary). Note that APP 3 and 5 themselves weren't covered in this research; the closest pointer is that OAIC's AI-training guidance tells developers to consider APPs 1, 3, 5, 6 and 10. [37]
- OAIC's 2024 guidance on commercial AI products recommends privacy by design and a Privacy Impact Assessment, and warns about putting sensitive information into AI tools. [38]
- Sending email content to an overseas LLM provider is likely a cross-border disclosure under APP 8 (guidelines v1.3, Oct 2025). [39] Anthropic's first-party API offers only global or US routing (`inference_geo: "us"`, priced at 1.1x). [40] Check separately whether Claude on Bedrock or Vertex can run in an AU region.
- A statutory tort for serious invasions of privacy has applied since 10 June 2025. [41]
- Privacy policies must describe substantially automated decisions; some of those provisions start on 10 Dec 2026. [42]

**Conclusion:** forwarding, where the doctor picks each email, is much easier to defend than reading the whole mailbox.

## 4. Using an LLM to extract the itinerary

**Accuracy evidence is thin.**
- I found **no published benchmark for extracting itineraries from booking emails with an LLM**.
- A pre-LLM CMU system reached F1 ≈ 70% on itinerary emails. [43]
- Invoice benchmarks show results depend on the model and the document, [44] and dates are a weak field (0.80 accuracy with an old model). [45]
- Vendor "99%" claims have no published method. [46]
- Plan to measure accuracy on your own labelled set of AU/NZ emails.

**Structured outputs.** Claude's `output_config.format` (JSON schema) is supported on Haiku 5.5 and Sonnet 5.5. It guarantees the JSON matches the schema, with some schema limits: no min/max, no `oneOf`, no recursion. [47] The schema guarantees the shape of the data, not that the values are true, so validation is still needed (below).

**Cost per email at Anthropic's current published prices** [40]:

| Model | Input $/MTok | Output $/MTok | Typical email (≈6k in / 600 out) | Email + 3-page PDF (≈12k in / 800 out) |
|---|---|---|---|---|
| Haiku 5.5 (prompts ≤100k) | $0.10 | $0.50 | ≈ **$0.0009** | ≈ $0.0016 |
| Sonnet 5.5 | $2 | $10 | ≈ **$0.018** | ≈ $0.032 |

- Token counts are my estimates. Claude 4.7+ models produce about 30% more tokens for the same text. [40]
- The Batch API halves these prices, and cached prompt reads cost 0.05–0.1x. [40]
- At 10,000 emails a month: about $9 with Haiku only, about $180 with Sonnet only.

**Validation**
- **Flight number + date:** check it against a flight-status API (section 6). The carrier, origin, destination and scheduled times must match, within the timezone rules in section 7.
- **Basic checks:** confirmation code format (airline PNRs are usually 6 letters and digits), check-in before check-out, the passenger surname matches the user, and the city fits the conference.
- **Disagreement:** run schema.org and .ics data (when present) alongside the LLM. If they disagree, send the item to review.
- **Escalation:** move Haiku to Sonnet when validation fails or confidence is low.
- **Prompt injection:** email content is untrusted. The extractor should have no tools and only return data that fits the schema.

## 5. Services for receiving forwarded email

| Service | Small-scale price | Size limit | Raw MIME? | Setup |
|---|---|---|---|---|
| **Postmark** | Inbound needs Pro ($16.50/mo) or Platform ($18/mo), each with 10k emails; Basic ($15) excludes inbound. One source disagrees. [48] | 35 MB total for attachments, measured after base64 encoding. [49] | Yes, if you tick **"Include raw email content in JSON payload"** (adds a `RawEmail` field). [50][51] | MX record to Postmark, or Postmark's own inbound address. |
| **SendGrid Inbound Parse** | Comes with SendGrid plans (price not checked). | 30 MB total. [52] | Yes, with the "send raw" option. [53] | MX record to mx.sendgrid.net. |
| **Mailgun Routes** | Free: 1 route; Basic (~$15): 5 routes; Foundation and up: full routing. Prices conflict between sources. [54] | Not found. | Yes: a URL ending in `mime`, or `store()` keeps messages 3 days and you fetch them as `message/rfc2822`. [55] | MX record to Mailgun. |
| **AWS SES receiving** | $0.10 per 1,000 emails plus $0.09 per 1,000 256 KB chunks, plus S3/Lambda costs. AWS announced pricing plans in Jul 2026 (not read). [56] | 40 MB to S3; only 150 KB via SNS. [57] | Yes, the full message is stored in S3. | MX record plus receipt rules. I couldn't confirm Sydney region receiving. [57] |
| **Cloudflare Email Routing + Email Workers** | Routing free; Workers free (100k requests/day) or $5/mo paid. [58][59] | 25 MiB. [60] | Yes: `message.raw` is a stream you can read once. [61] | Domain DNS on Cloudflare, MX set up automatically. |

**For Hoggy:** if you stay on Postmark, the key change is to **turn on RawEmail**. You need the raw message to unpack attached `.eml` / `message/rfc822` parts, `.ics`, `.pkpass` and PDFs, and to check SPF/DKIM. At tens of thousands of emails a month, SES or Cloudflare are the cheapest; Postmark is the simplest.

**Onboarding detail.** When a user sets up a Gmail auto-forward filter, Gmail sends a verification code *to the destination address* (Hoggy). [62][63] Hoggy has to spot that email and show the code or link to the user in the app. Tripsy and Docparser handle this. [16][63]

## 6. Other easy ways in

**Share sheet**
- Web Share Target works in **Chrome on Android (since v76) and ChromeOS**, and the app must be installed. [64]
- **iOS Safari does not support it** (WebKit bug 194593, no timeline), and every iOS browser uses WebKit. [65][66]
- iOS share-to-Hoggy therefore needs a native share extension. Otherwise use in-app upload or "email it to your address".

**.ics files.** Many airlines and OTAs attach them; this is common knowledge rather than a sourced count. They're deterministic to parse (RFC 5545, carries timezones). Parse them before calling the LLM.

**Apple Wallet .pkpass.** A ZIP containing `pass.json` (boarding passes use the `boardingPass` style with `transitType` PKTransitTypeAir, plus semantic tags), a `manifest.json` of SHA-1 hashes, and a PKCS#7 signature. [67][68] Easy to parse; you can verify the signature.

**PDF e-tickets and screenshots.** Claude accepts PDFs (up to 32 MB per request / 600 pages) and images directly. [47] Same pipeline as emails.

**Look up a booking by PNR + surname.** **No public API exists** for Qantas, Virgin Australia or Air NZ as far as I could find; "Manage booking" is a website for travellers. The nearest route, Amadeus self-service (which included flight orders), **was shut down on 17 Jul 2026**. Only Enterprise access remains. [69][70] Scraping airline sites would breach their terms and is fragile. Treat as not possible.

**Flight-status APIs** (fill in times and terminals from flight number + date):
- **FlightAware AeroAPI:** the Personal tier has a ~$5/mo free allowance and is rate-limited. Paid tiers charge per result set (e.g. $0.005) with monthly minimums reported at $100 or $1,000 by different pages. [71][72] Personal-tier commercial use is unverified.
- **AeroDataBox:** sold on RapidAPI and API.market; flight-status-by-number is a "Tier 2" endpoint. Prices not obtained. [73]
- **Cirium:** usage-based or quoted prices, 30-day free trial, platform moved to Cirium Sky. [74]
- Budget roughly $0–$100/mo at small scale; unverified. Call once per flight leg, cache, and refresh near departure.

## 7. Matching items to the right trip

**Key for each item.** Use (type, confirmation code or PNR, provider, passenger surname). Update in place, don't duplicate. A schema.org-style `reservationStatus` (Confirmed, Cancelled) plus the email's Date header decides which version wins. Changed bookings overwrite the old one. Cancellations mark the item cancelled and send it to review, as TripIt does. [6] Hotels re-send confirmations, and OTA and hotel emails for the same stay have *different* codes, so also deduplicate fuzzily on (property, check-in, check-out).

**Choosing the trip, in order of strength:**
1. An explicit hint from the user: a sub-address like `dr-xxxx+cardio26@` or the trip name in the subject (Kayak). [13]
2. A conference registration email, which names the event and its dates.
3. A date window: travel within [conference start − 3 days, end + 3 days] *and* the destination city or airport matches the venue city.
4. Overlap with an existing trip, as TripIt does. [3]

If none of these is decisive, put the item in a "Which trip?" prompt rather than guess.

**Multi-leg trips.** Group the segments of one PNR. Outbound and return legs often arrive as one email, sometimes with domestic connections; assign each leg on its own. Side trips (say Melbourne → Sydney mid-conference) attach to the trip whose window they fall in.

**Timezones.**
- Airline emails print **local** times without UTC offsets. Store each time as local time plus the airport's IANA timezone, computed from an airport database. Never use the server's timezone or the email Date header.
- Watch for overnight and date-line arrivals (NZ ↔ AU/US), and DST mismatches: QLD has no DST while NSW and VIC do, and NZ's DST runs on different dates. These are common knowledge, not fetched.
- Hotel check-in and check-out dates have no time: store them as dates, not timestamps.
- Use the flight-status API's UTC times to cross-check what the LLM extracted.

---

## Ranked recommendation (small team)

**1. Harden the forwarding pipeline you already have. Build first, about 3–5 dev-weeks.**
- Turn on raw MIME (Postmark RawEmail).
- Parse in layers: attached .eml, then .ics, .pkpass and schema.org markup, then Haiku 5.5 with structured outputs, falling back to Sonnet 5.5 when checks fail.
- Validate with a flight-status API.
- Deduplicate and handle status changes as in section 7, plus trip matching and a "Needs review" inbox.
- Security: only accept forwards from the doctor's registered address(es) with SPF/DKIM passing, as Kayak does. [13] Keep the LLM tool-free.
- Onboarding: plus-address aliases per trip, a guided Gmail auto-forward filter (show the verification code in the app), and a "forward as attachment" tip.
- **Running cost:** about $20–$300/mo at 1k–10k emails (inbound service ~$0–18, LLM ~$1–200, flight API ~$0–100).
- **Main risks:** accuracy on unusual AU/NZ templates (build a labelled set of 100–200 real emails first), and filing items to the wrong trip.

**2. Uploads and sharing. Second, about 1–3 weeks.**
- In-app upload of PDF, screenshot, .ics and .pkpass, all through the same pipeline.
- PWA share target for Android.
- An iOS native share extension, only if Hoggy ships or plans a native app (iOS PWAs can't receive shares). [65]
- Low cost. The risk is the extra iOS app work.

**3. Mailbox read access via OAuth. Third, only if forwarding adoption is clearly the bottleneck. Several weeks the first time plus yearly reassessment, ~US$0.5–6k/yr for CASA.**
- Gmail only at first; Microsoft is likely blocked in hospital tenants. [30][36]
- Needs a Privacy Impact Assessment, narrow search queries (e.g. known travel senders), and APP 8 disclosure for overseas LLM processing. [37][38][39]
- **Main risks:** reputational and privacy exposure from reading doctors' mail, Google review delays, and annual cost.

**Gaps to close next:**
- Sample real AU/NZ confirmations to see whether they carry markup.
- Confirm Postmark plan and inbound terms and AeroAPI/AeroDataBox prices on their live pages. These hosts were blocked in this session; they'd need to be allowed in the session's network settings.
- Check whether Claude can run in an AU region (Bedrock/Vertex) for APP 8.
- Run your own extraction-accuracy measurement.

---

### Sources
1. https://tripit.freshdesk.com/support/solutions/articles/103000063336
2. https://help.tripit.com/en/support/solutions/articles/103000063289-inbox-sync-supported-providers
3. https://www.flyertalk.com/forum/28923732-post14.html ; https://help.tripit.com/en/support/solutions/articles/103000063429-merge-trips
4. https://help.tripit.com/en/support/solutions/articles/103000063383-move-travel-plans
5. https://help.tripit.com/en/support/solutions/articles/103000063359-inbox-sync-posting-other-traveler-s-trips
6. https://help.tripit.com/en/support/solutions/articles/103000063408-handling-itinerary-cancellations
7. https://help.tripit.com/en/support/solutions/articles/103000063351-updating-flight-changes
8. https://www.flyertalk.com/forum/28923732-post17.html
9. https://skift.com/2023/05/11/google-travel-eliminated-trip-summary-feature
10. https://developer.apple.com/documentation/sirieventsuggestionsmarkup.md
11. https://support.apple.com/guide/calendar/iclc121e66ee/mac ; https://support.apple.com/guide/mail/mlhleed80167
12. https://developer.apple.com/forums/thread/9525
13. https://www.kayak.com.au/help/tripsfaqs ; https://www.kayak.com/help/tripsfaqs
14. https://community.ricksteves.com/travel-forum/general-europe/trial-of-wanderlog-and-tripit-inspired-by-trip-research-post
15. https://help.wanderlog.com/hc/en-us/categories/4450528751643-General ; https://www.techpp.com/2026/09/22/best-ai-travel-planners-that-sync-with-your-confirmation-emails/
16. https://tripsy.helpscoutdocs.com/article/37-pro-automate-your-email-workflow ; https://tripsy.helpscoutdocs.com/article/45-forwarding-emails-to-tripsy
17. https://flighty.com/help/email-forwarding ; https://flighty.com/help/calendar-import
18. https://developers.google.com/workspace/gmail/markup/reference/flight-reservation ; https://developers.google.com/gmail/actions/
19. https://developers.google.com/workspace/gmail/markup/reference/schema-org-proposals
20. https://developers.google.com/gmail/markup/testing-your-schema ; https://developers.google.com/workspace/gmail/markup/registering-with-google
21. https://www.ionos.co.uk/help/email/general-topics/forwarding-an-email-as-an-attachment/ ; https://proton.me/de/business/blog/how-to-attach-email-to-email
22. https://learn.microsoft.com/en-us/archive/blogs/eopfieldnotes/1986
23. https://research.google/pubs/anatomy-of-a-privacy-safe-large-scale-information-extraction-system-over-email/
24. https://www.vldb.org/cidrdb/papers/2020/p31-sheng-cidr20.pdf
25. https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification
26. https://support.google.com/cloud/answer/13465431 ; https://developer.nylas.com/docs/dev-guide/provider-guides/google/google-verification-security-assessment-guide
27. https://tacsecurity.com/?p=16935
28. https://www.switchlabs.dev/post/casa-tier-2-tier-3-security-review-providers-pricing-and-the-cheapest-option
29. https://truto.one/google/ ; https://groups.google.com/g/google-apps-script-community/c/XgsHT2Fr7u8
30. https://learn.microsoft.com/en-us/troubleshoot/entra/entra-id/app-integration/troubleshoot-consent-issues
31. https://learn.microsoft.com/en-us/entra/identity/enterprise-apps/admin-consent-workflow-overview
32. https://learn.microsoft.com/en-us/microsoft-365/admin/misc/user-consent
33. https://learn.microsoft.com/en-us/entra/identity/enterprise-apps/manage-app-consent-policies ; https://office365itpros.com/2025/06/19/app-consent-policy-user-app-consent/
34. https://www.vic.gov.au/sites/default/files/2022-08/VG-CISO-Guidance-V1.4-Office-365-Security.pdf
35. https://www.health.wa.gov.au/~/media/Corp/Policy-Frameworks/Digital-Health/Acceptable-Use-of-Information-and-Communications-Technology-Policy/Supporting/Microsoft-365-Acceptable-Use-Guidelines.pdf
36. https://learn.microsoft.com/en-us/defender-office-365/outbound-spam-policies-external-email-forwarding
37. https://www.oaic.gov.au/privacy/privacy-guidance-for-organisations-and-government-agencies/guidance-on-privacy-and-developing-and-training-generative-ai-models/_nocache
38. https://www.oaic.gov.au/privacy/privacy-guidance-for-organisations-and-government-agencies/guidance-on-privacy-and-the-use-of-commercially-available-ai-products/_nocache
39. https://www.oaic.gov.au/privacy/australian-privacy-principles-guidelines/chapter-8-app-8-cross-border-disclosure-of-personal-information/
40. https://platform.claude.com/docs/en/about-claude/pricing (fetched 30 Nov 2026)
41. https://www.oaic.gov.au/privacy/your-privacy-rights/more-privacy-rights/statutory-tort-for-serious-invasions-of-privacy
42. https://nortonrosefulbright.com/en/knowledge/publications/be98b0ff/australian-privacy-alert-parliament-passes-major-and-meaningful-privacy-law-reform
43. https://www.cs.cmu.edu/~dkaushik/assets/pubs/RANLP047.pdf
44. https://arxiv.org/html/2509.04469v1
45. https://arxiv.org/pdf/2507.11364
46. https://airparser.com/travel-parser/
47. https://platform.claude.com/docs/en/build-with-claude/structured-outputs
48. https://www.sequenzy.com/pricing/postmark ; https://smtpedia.com/platforms/postmark/pricing/ ; https://postmarkapp.com/blog/new-we-made-pro-and-platform-tier-features-accessible-to-lower-volume-email-plans
49. https://postmarkapp.com/support/article/1056-what-are-the-attachment-and-email-size-limits
50. https://edgeapi.rubyonrails.org/classes/ActionMailbox/Ingresses/Postmark/InboundEmailsController.html
51. https://meta.discourse.org/t/handle-mail-support-for-postmark-webhook/173316
52. https://www.twilio.com/docs/sendgrid/for-developers/parsing-email/inbound-email
53. https://www.twilio.com/docs/sendgrid/for-developers/parsing-email/setting-up-the-inbound-parse-webhook
54. https://www.usecarly.com/blog/mailgun-pricing/ ; https://mailgun.com/pricing
55. https://documentation.mailgun.com/docs/mailgun/user-manual/receive-forward-store/storing-and-retrieving-messages
56. https://aws.amazon.com/ses/pricing/ ; https://aws.amazon.com/about-aws/whats-new/2026/07/amazon-ses-pricing-plans/
57. https://docs.aws.amazon.com/ses/latest/dg/receiving-email-action-s3.html ; https://docs.aws.amazon.com/ses/latest/DeveloperGuide/receiving-email-concepts.html
58. https://developers.cloudflare.com/email-service/platform/pricing/
59. https://developers.cloudflare.com/workers/platform/pricing/
60. https://developers.cloudflare.com/email-routing/limits/
61. https://cdn.jsdelivr.net/npm/claude-code-skills@0.5.0/data/skills/cloudflare-deploy/references/email-workers/README.md
62. https://developers.google.com/gmail/api/guides/forwarding_settings
63. https://www.dropboxforum.com/t5/Integrations/How-can-I-forward-emails-with-attachments-from-Gmail-to-Dropbox/m-p/611837
64. https://developer.chrome.com/docs/capabilities/web-apis/web-share-target
65. https://tangled.org/zzstoatzz.io/plyr.fm/blob/main/docs/research/2025-12-19-web-share-target-ios-pwa.md
66. https://bugs.webkit.org/show_bug.cgi?id=194593
67. https://developer.apple.com/documentation/walletpasses/building-a-pass.md
68. https://developer.apple.com/tutorials/data/documentation/walletpasses/creating-an-airline-boarding-pass-using-semantic-tags.md
69. https://www.phocuswire.com/amadeus-shut-down-self-service-apis-portal-developers
70. https://ignav.com/docs/amadeus-self-service-shutdown ; https://amadeus.com/en/industry-messaging/statement-regarding-amadeus-for-developers-portal
71. https://www.flightaware.com/tr-TR/commercial/aeroapi/ ; https://flightaware.com/commercial/aeroapi/
72. https://geekflare.com/dev/flight-data-api/
73. https://pub.dev/documentation/aerodatabox/1.0.0 ; https://apis.io/providers/aerodatabox/
74. https://developer.flightstats.com/getting-started/pricing ; https://www.cirium.com/solutions/developer-studio/
