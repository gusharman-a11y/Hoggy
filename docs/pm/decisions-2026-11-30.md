# Decisions, 30 Nov – 5 Dec 2026

Angus, 30 Nov 2026: "you make all decisions over the next 5 days and just keep looping" and "you have all permissions".
These are the calls made under that delegation, so the build and data loops do not wait. Each can be reversed.

| # | Question (spec ref) | Decision | Why |
|---|---|---|---|
| 1 | Forwarding address (5.10 row 1, Q1) | Hidden on the live site until mail round-trips (`HOGGY_MAIL_LIVE=1`). Shipped first, ahead of the rest of slice 0 | `hoggy.app` is not registered (DNS NXDOMAIN, Vercel says available, US$9.99 first year, $15/yr renewal). Anyone could buy it and receive doctors' forwarded mail |
| 2 | Buy `hoggy.app` | **Not bought.** Registration needs the registrant's name, phone and postal address, which Hoggy does not have and will not invent. Angus can buy it in Vercel (Domains, Buy) in two minutes | Only blocker that needs Angus |
| 3 | Inbound provider (Q1) | Postmark inbound with "include raw email" on, once the domain exists | Webhook already speaks Postmark's format; shortest path |
| 4 | Claude reading (D9, Q2) | Build it behind the key and the per-doctor opt-in. When a key exists: `claude-haiku-5-5` first, escalate to `claude-sonnet-5-5` when validation fails; score the first 200 readings before changing | Research: about US$0.001 an email on Haiku vs $0.02 on Sonnet; validation catches the misses |
| 5 | Real samples (Q3) | Build fixtures from vendors' public example layouts; every vendor template ships `verified: false` (fills, doctor confirms) until real samples arrive | No real email available; never claim accuracy we have not measured |
| 6 | Overseas processing (Q4) | Opt-in dialog line plus a `/privacy` section, marked draft pending legal review (B21) | As the PM recommended |
| 7 | Share defaults (Q6) | Hotel address on; booking references and surname off; link expires 14 days after the trip; revocable | As the PM recommended |
| 8 | Strangers' mail (Q7) | Accept, never auto-file: `New sender` in review with "add this address" | As the PM recommended |
| 9 | Flight status API (Q8) | Not now | Paid account; the trip page stands without it |
| 10 | MIME and zip parsing (Q9) | In-house, no new dependency | Project rule |
| 11 | Research-lab conferences (data) | Kept out of the shipped data (`docs/research/global-10-held-research-conferences.json`) | Hoggy is for doctors' clinical meetings |
| 12 | Online events (data) | Not counted (Angus, 29 Nov: "no online") | Owner decision |
| 13 | Shipping cadence | Each data round and each itinerary slice goes live once all tests pass and, for slices, the PM's review passes | Angus: "ship it", "keep looping" |
| 14 | First-visit weight with the offline worker (itinerary review r14b) | Worker traffic counts. Cap 600 KB on a first visit (old 500 + itinerary 40 + worker 15 + 45 data room); code 200 KB, worker 15 KB; first card under 4.0 s and second visit under 50 KB unchanged. **For Angus to confirm.** | Offline needs the worker; the cap keeps the site fast on a phone |
| 15 | Offline kill switches | `/sw-off` (one device) and `HOGGY_SW=off` (everyone, Vercel env var). Neither is set. See docs/pm/runbook.md | A bad worker can strand phones on an old version; this is the way out |
| 16 | Language filter default | English or not stated by default on Home and Discover, with "+N in other languages" and one tap to show all; AU/NZ and English-speaking countries never hidden | ~1,000 non-English titles cluttered results for AU/NZ doctors |
