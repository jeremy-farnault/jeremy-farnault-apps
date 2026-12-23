# AWS Setup for Voter

One-time setup required before photo uploads work in development or production.

---

## 1. Bucket

Uses the shared bucket: `jeremy-farnault-applications` (`eu-central-1`). Photos live under
`voter/<userId>/`.

---

## 2. Allow public read on `voter/` objects

> Photos are served directly from S3 via public URL, no signed GET URLs.

Open the bucket → **Permissions** → **Bucket policy** → **Edit**, and **add** this statement to
the existing `Statement` array (don't replace the other apps' statements):

```json
{
  "Sid": "PublicReadVoterObjects",
  "Effect": "Allow",
  "Principal": "*",
  "Action": "s3:GetObject",
  "Resource": "arn:aws:s3:::jeremy-farnault-applications/voter/*"
}
```

---

## 3. No CORS needed

Unlike the other apps, the browser never talks to S3: a photo goes to Voter's server, which
runs the safety check and only then stores it.

---

## 4. Create an IAM user with programmatic access

1. **IAM → Users → Create user**, name it `voter-uploader`, skip managed policies.
2. Open the user → **Security credentials** → **Create access key** → *Application running
   outside AWS*. Copy both keys: they are shown only once.

---

## 5. Attach a least-privilege inline policy

In the user → **Permissions** → **Add permissions → Create inline policy** → **JSON**:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "VoterS3Access",
      "Effect": "Allow",
      "Action": ["s3:PutObject", "s3:DeleteObject", "s3:GetObject"],
      "Resource": "arn:aws:s3:::jeremy-farnault-applications/voter/*"
    },
    {
      "Sid": "VoterSafetyCheck",
      "Effect": "Allow",
      "Action": "rekognition:DetectModerationLabels",
      "Resource": "*"
    }
  ]
}
```

Name it `voter-inline` → **Save**. The second statement is the nudity check (AWS Rekognition),
which can't be scoped to a resource. Cost: about $1 per 1,000 photos checked; the first 5,000 a
month are free for the first year.

---

## 6. Environment variables

In `apps/voter/.env` locally, and in the Vercel project for production:

```
AWS_ACCESS_KEY_ID="<access key id from step 4>"
AWS_SECRET_ACCESS_KEY="<secret access key from step 4>"
AWS_REGION="eu-central-1"
AWS_S3_BUCKET_NAME="jeremy-farnault-applications"
```

---

## 7. Before opening uploads to the public: CSAM scanning

Rekognition only catches nudity, violence and disturbing content. CSAM hash matching isn't in
the code: put Cloudflare's CSAM Scanning Tool in front of the bucket before anyone but the
admin can upload.
