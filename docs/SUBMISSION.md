# Submission form answers

**Project name:** StitchFlow: an AI operating system for tailoring shops

**Team name / members:** _fill in_

**Tracks:** Orders & Operations (primary), Customers, People & Teams, Growth

**Repository:** _GitHub link (make sure it is public)_

**Video:** _Google Drive / YouTube link, set to "anyone with the link"_

**Built during the hackathon:** Yes. No earlier code reused. All data is made up and labelled as demo data.

## Short description (≈150 words)

**Who it's for:** small tailoring shops in Pakistan. The owner runs everything over WhatsApp, a paper register and memory, with 3 to 5 tailors (karigars).

**The problem:** orders arrive as messy Roman Urdu chats with missing details. Measurements get lost, so repeat customers are re-measured. Work is handed out from memory, so the master tailor is overloaded while others sit idle and deadlines slip before Eid. The same alterations keep coming back, and good shops can't prove their quality online.

**What StitchFlow does:** an AI agent (Claude on Amazon Bedrock) turns WhatsApp messages in Roman Urdu, Urdu or English into job cards and asks only for what's missing. It reuses saved measurements ("purane naap use karein?"), suggests the right tailor by skill and workload, and warns about deadline risks with a one-click fix. It requires photo proof and a QC checklist before handover, then collects order-verified reviews. ComplaintRadar spots repeat problems (e.g. tight sleeves from one tailor), updates the QC checklist, and saves fit notes for the next order. The owner approves every message and change.

**AWS:** Amazon Bedrock, AWS Lambda, Amazon API Gateway, Amazon DynamoDB, Amazon S3, Amazon CloudFront.
