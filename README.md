# ✂ StitchFlow: an AI operating system for tailoring shops

**GIKI AWSome Build Hackathon 1.0 · Theme: Karobar, Redefined**
Tracks: **Orders & Operations · Customers · People & Teams · Growth**

StitchFlow runs a tailoring shop's whole order cycle, from the customer's WhatsApp message to a verified review. It also learns from complaints, so each new suit comes out better than the last.

> All names, phone numbers, orders and reviews in this project are **made-up demo data** and labelled as such in the app.

---

## The problem

A typical Pakistani tailoring shop (darzi) runs on WhatsApp, a paper register and the owner's memory:

- **Orders arrive as messy chats** in Roman Urdu, Urdu and English: "2 suit wash n wear, ban collar, jumma tak". Details go missing, and someone has to ask again.
- **Measurements live in registers** that get lost. Repeat customers have to come back to the shop just to be measured again.
- **Work is handed out from memory.** The master tailor ends up overloaded while another tailor sits idle, and three orders land on the same day before Eid.
- **Deadlines slip silently.** The owner finds out when the customer calls.
- **Alterations repeat.** "Sleeves too tight" keeps coming back, but nobody notices it's always the same kind of job.
- **Good shops can't prove they're good.** Anyone can post a fake review; real customers' praise stays in WhatsApp.

## What StitchFlow does

| Step | Feature | What happens |
|---|---|---|
| 1 | **KaamCard: WhatsApp → job card** | AI reads the chat (Roman Urdu / Urdu / English), fills a job card (garment, quantity, fabric, design, delivery date) and drafts a reply asking only for what's missing. |
| 2 | **Naap Profile** | Recognises a repeat customer by phone number: *"Ali bhai, aapke purane naap use karein?"* The customer says "haan" or "kameez 1 inch lambi", and only that one measurement changes. Family profiles (Abbu, Bhai…) on one number. |
| 3 | **Capacity check** | Before confirming, StitchFlow checks if the workshop can actually make the date, and proposes a realistic one if not. |
| 4 | **Production intelligence** | Suggests the best tailor using recorded skill, live workload, the deadline, verified ratings and alteration history, and explains why. |
| 5 | **Deadline-risk alerts** | Simulates each tailor's queue. When a tailor is overbooked, it finds the single move that clears the most risk: *"Move SF-1090 (standard stitching) to Bilal. Keep Ustad Rafiq on the embroidery jobs because of their recorded skill."* |
| 6 | **Photo proof + QC** | An order can't be marked Ready without a quality checklist and a photo of the finished piece, which is sent to the customer. |
| 7 | **AsliReview (verified reviews)** | After delivery, the customer gets a one-time review link tied to the real order. Reviews show a "Verified order" badge and the real photo. |
| 8 | **ComplaintRadar** | Groups alterations and negative reviews into patterns (*"Sleeves tight on 5 shalwar kameez orders, 4 by Naveed"*), recommends a fix, and on approval adds a QC step. It also writes fit notes to the customer's profile so the next suit is stitched right the first time. |
| 9 | **Public trust page** | Verified rating, on-time %, tailor ratings and real finished-suit photos, with no phone numbers or full names shown. |
| 10 | **AI morning briefing** | The owner sees today's 3 to 5 most important actions. |

### Responsible design: a human approves every risky action
- **No message reaches a customer without the owner's approval.** Every AI reply is a draft the owner can edit, approve or discard. (An "auto-send" switch exists for demos only, off by default.)
- Tailor assignments, deadline fixes and QC changes are **suggestions with reasons**. The owner clicks *Approve*.
- Prices are labelled *estimate, owner will confirm*.
- The public pages never show phone numbers or full names, and review links work once and only for delivered orders.
- If the AI is unavailable, a **rules engine** takes over, so the shop never stops.

---

## AWS architecture

```mermaid
flowchart LR
  C[Customer on WhatsApp<br/>simulated phone in demo] -->|message| CF
  O[Owner dashboard] --> CF[Amazon CloudFront]
  CF -->|/ static app| S3W[(Amazon S3<br/>web app)]
  CF -->|/api/*| APIGW[Amazon API Gateway<br/>HTTP API]
  APIGW --> L[AWS Lambda<br/>Node.js 22]
  L --> DDB[(Amazon DynamoDB<br/>orders, profiles, reviews)]
  L --> S3P[(Amazon S3<br/>finished-suit photos)]
  L --> BR[Amazon Bedrock<br/>Claude]
```

| AWS service | Real job in StitchFlow |
|---|---|
| **Amazon Bedrock (Claude)** | Understands Roman Urdu/Urdu/English order messages into structured job-card fields, writes Urdu-script replies, classifies reviews, and writes the owner's morning briefing. |
| **AWS Lambda** | The whole API: intake agent, assignment engine, deadline simulator, ComplaintRadar. |
| **Amazon API Gateway (HTTP API)** | Public HTTPS API for the web app and (in production) the WhatsApp Business webhook. |
| **Amazon DynamoDB** | Customers + Naap Profiles, orders/job cards, messages, drafts, complaints, reviews (single-table design). |
| **Amazon S3** | Finished-piece photos (photo proof) and the static web app. |
| **Amazon CloudFront** | One HTTPS URL that serves the app and routes `/api/*` to API Gateway. |

Costs are pay-per-request, which keeps them low for a small shop: Lambda, DynamoDB on-demand and Bedrock tokens only when a message arrives.

---

## Run it locally (no AWS needed)

Requires Node.js 20+.

```bash
npm run setup     # installs backend + frontend
npm start         # builds the web app and serves everything on http://localhost:8787
```

Open http://localhost:8787. Demo data is seeded automatically. Use **Reset demo** (top right) to start fresh; deadlines are always relative to "now".

- Without AWS credentials, the AI runs in **offline rules mode** (the badge says "AI: offline rules").
- With AWS credentials for an account that has Claude enabled in Bedrock, it switches to **Claude on Amazon Bedrock** automatically:
  ```bash
  export AWS_PROFILE=your-profile        # or AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY, or AWS_BEARER_TOKEN_BEDROCK
  export BEDROCK_REGION=us-east-1
  npm start
  ```
  Optional: `BEDROCK_MODEL_ID` (default `anthropic.claude-opus-5-5`; `anthropic.claude-haiku-5-5` is cheaper and faster), `AI_MODE=offline|bedrock`.

Dev mode with hot reload: `npm run dev:api` and `npm run dev:web` (Vite on :5173 proxies `/api`).

Tests: `npm test` (message understanding, Naap Profile reuse, approval gate, rebalancing, photo/QC gate, one-time review links).

## Deploy to AWS

Requires [AWS CLI v2](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html) (run `aws configure`), [AWS SAM CLI](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/install-sam-cli.html) and Node.js 20+.

1. In the AWS console, open **Amazon Bedrock → Model access** (region `us-east-1`) and make sure Anthropic Claude models are enabled for your account.
2. Deploy:
   ```bash
   bash scripts/deploy.sh            # macOS / Linux / Git Bash
   # or on Windows PowerShell:
   powershell -ExecutionPolicy Bypass -File scripts/deploy.ps1
   ```
3. The script prints `StitchFlow is live at: https://xxxx.cloudfront.net`. The first deploy takes 5 to 10 minutes because of CloudFront.

The stack (`infra/template.yaml`) creates the DynamoDB table, two private S3 buckets, the Lambda + HTTP API, and the CloudFront distribution. The Lambda role gets the AWS-managed `AmazonBedrockMantleInferenceAccess` policy for Claude. To remove everything: `sam delete --stack-name stitchflow`.

## Demo script (2 minutes)

1. **Today:** the AI briefing says Ustad Rafiq is overbooked. Click **Approve fix** to move the standard shalwar kameez order to Bilal and keep Rafiq on embroidery. The risks disappear.
2. **Customer phone (right side), Ali Raza:** send *"2 shalwar kameez wash n wear, ban collar, agle jumma tak"*. In **WhatsApp inbox**, the job card fills itself and the AI asks to reuse the saved measurements (with the fit note from a past alteration). Click **Approve & send**.
3. Reply *"haan, bas kameez 1 inch lambi"*. Only the length changes (41 → 42, highlighted). Approve, reply *"haan"*, and the order is confirmed.
4. Open the job card: the AI recommends a tailor and explains why. Click **Approve**.
5. Move it through the stages. **Ready** is blocked until the QC checklist is done and a photo is added. Then **Delivered** drafts a verified review link. Approve it and open the link from the phone.
6. Leave a 3★ review saying *"bazu tang hain"*. **Insights** now shows the sleeve pattern grow. Click **Approve fix** and a new QC step appears. The customer's profile gets a fit note.
7. Open the **Public trust page**.

Try your own messages too, in Roman Urdu, Urdu script or English. Nothing is scripted.

## Project layout

```
backend/   Node.js API (runs locally and on Lambda)
  src/ai/        Bedrock (Claude) client + offline Roman Urdu/Urdu/English rules engine
  src/domain/    intake agent, planner (assignment + deadline risk), ComplaintRadar, catalog
  src/seed.js    made-up demo data
  test/          node:test suite
frontend/  React + Vite web app (owner dashboard, simulated WhatsApp, review + trust pages)
infra/     AWS SAM template
scripts/   one-command deploy
docs/      submission text and pitch script
```

## Roadmap after the hackathon
- Connect the real **WhatsApp Business Cloud API** webhook to `/api/whatsapp/inbound` (the simulated phone uses the same endpoint).
- Urdu voice notes via Amazon Transcribe.
- Extend to embroidery units, uniform makers, printers and furniture workshops: any business that makes custom products to order.

## Built during the hackathon
All code was written during GIKI AWSome Build Hackathon 1.0 (11–12 Dec 2026). No earlier code was reused.
