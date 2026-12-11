# 3-minute pitch + demo script

**Before you start:** open the app, click **Reset demo**, keep the customer phone visible. Have the trust page open in a second tab. If Wi-Fi is weak, run it locally (`npm start`); it works offline with the rules engine.

---

### 0:00 to 0:25 · The problem (talk, no clicks)
> "Every mohalla has a darzi. Ustad Rafiq's shop has four tailors, two hundred customers, and runs entirely on WhatsApp and a register. Orders come in as *'2 suit wash n wear, ban collar, jumma tak'*. Measurements are in a notebook that gets lost. Before Eid, the master tailor has ten jobs while another tailor sits free, and the owner finds out an order is late when the customer calls. And the same alteration, *bazu tang hain*, keeps coming back."

### 0:25 to 0:40 · What it is
> "StitchFlow is an AI operating system for a tailoring shop. It takes an order from the WhatsApp message all the way to a verified review, and learns from complaints so the next suit is better. It's built on AWS: Claude on Amazon Bedrock for the language, with Lambda, API Gateway, DynamoDB, S3 and CloudFront."

### 0:40 to 1:30 · Live: order from WhatsApp (Ali Raza on the phone)
1. On the phone, send: **"Assalam o alaikum bhai, 2 shalwar kameez silwane hain wash n wear, ban collar, agle jumma tak"**
   > "That's real Roman Urdu. The AI built a job card: 2 shalwar kameez, wash and wear, ban collar, Friday. Ali is a repeat customer, so it recognised his number and is offering his saved measurements. It even remembers that last time his sleeves came out tight."
2. Point at the draft: > "Nothing goes to the customer until the owner approves." Click **Approve & send**.
3. Phone: **"haan purane naap theek hain, bas kameez 1 inch lambi kar dein"**
   > "Only one measurement changed, 41 to 42. No shop visit, no register." Approve. Phone: **"haan"**. Approve.

### 1:30 to 2:10 · Production intelligence
4. Open the job card: > "It recommends Bilal: free capacity, 4.7 stars on shalwar kameez from verified reviews, and finishes well before the deadline. It also says to keep Shazia free for the embroidery job." Click **Approve**.
5. Go to **Today**: > "Here's the real headache. Ustad Rafiq has three orders due on the same day and two will be late. StitchFlow simulated every tailor's queue and found one move: give the standard shalwar kameez to Bilal and keep Rafiq on the embroidery he's best at." Click **Approve fix**. The red alerts disappear.

### 2:10 to 2:45 · Quality loop + trust
6. **Insights**: > "ComplaintRadar read every alteration and review: tight sleeves on five orders, four from one tailor. One click adds a sleeve check to the QC checklist, and no order can be marked ready without it plus a photo of the finished suit."
7. Switch to the **trust page** tab: > "After delivery, the customer gets a one-time review link tied to the real order. So this page shows only verified reviews, with the actual suit photos. That's how a small shop proves it's good."

### 2:45 to 3:00 · Close
> "The owner gets their evenings back: no lost measurements, fewer late orders, fewer alterations, and proof of quality. We started with tailors, but this works for any shop that makes custom products to order, like embroidery units, uniform makers and furniture workshops. Thank you."

---

## Likely judge questions

**Is the AI real or scripted?** Real. Type anything in Roman Urdu, Urdu script or English. With AWS credentials it uses Claude on Amazon Bedrock. If Bedrock is down or there are no credentials, a rules engine that handles Roman Urdu takes over, so the shop never stops (the badge at the top shows which one is running).

**How does it connect to real WhatsApp?** The phone in the demo calls the same endpoint (`/api/whatsapp/inbound`) that a WhatsApp Business Cloud API webhook would call. Connecting it is configuration, not new logic.

**What stops the AI from doing something wrong?** Every customer message is a draft the owner approves. Assignments, deadline fixes and QC changes are suggestions with reasons. Prices are marked as estimates. This follows the hackathon rule to check with a person before messaging a customer.

**How does assignment work?** It scores each tailor on recorded skill, hours of work already queued (simulated in deadline order), whether they can finish before the deadline, verified rating on that garment, and alteration rate. It also keeps specialists free for upcoming specialist jobs. Every suggestion lists its reasons.

**Why are reviews trustworthy?** A review link is created only when an order is marked delivered, works once, and is tied to that order and its photo. Phone numbers and full names are never public.

**Cost for a shop?** Everything is pay-per-use: Lambda, DynamoDB on-demand and S3 cost very little at a small shop's volume. Bedrock is charged per message, and a cheaper model such as Claude Haiku can be set with one parameter.

**Data privacy?** All demo data is made up. In production each shop's data stays in its own DynamoDB table and private S3 bucket.

**What's next?** Real WhatsApp, Urdu voice notes (Amazon Transcribe), and other made-to-order businesses.
