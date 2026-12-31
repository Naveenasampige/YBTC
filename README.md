# Puget Sound CEF You Be The Solution Challenge™ — Private Team Prep Portal

A standalone, **AES-256-GCM encrypted** static web application built for **GitHub Pages** to prepare grades 5–8 student teams for the **2026–2027 CEF You Be The Solution Challenge™** — specifically tailored for the inaugural **Seattle / Puget Sound In-Person Regional Challenge** (March 13, 2027, Bellevue College).

## Key Features

- **Real Cryptographic Login Protection (Not a Toy Password Prompt):**
  - Every study section, question, answer key, regional mock exam, and user profile is encrypted at build time with **AES-256-GCM** into `public/vault.enc.json`.
  - Each Coach and Student account gets its own **PBKDF2-HMAC-SHA256 (310,000 iterations)** wrapped key slot.
  - Plaintext credentials and source questions live only in `private-content/` (strictly `.gitignore`d) and **never** appear in GitHub or the browser bundle.
  - Search engines are blocked via `public/robots.txt` (`Disallow: /`) and `<meta name="robots" content="noindex, nofollow, noarchive">`.
- **All 11 Official 2026–2027 CEF Study Guide Sections (Easy → Medium → Hard):**
  - **185 verified competition-grade questions** (55 Easy, 60 Medium, 70 Hard; 131 Multiple Choice + 54 Written Short-Answer) with official Study Guide page citations, Quick Facts, and step-by-step explanations.
  - Per-student progress tracking (namespaced by user ID) with Easy/Medium/Hard Gold Star mastery badges, streak tracking, and an automatic **Missed Questions Recovery Drill**.
- **Official-Format Seattle In-Person Regional Written Exam Simulator:**
  - Exact 2026–2027 CEF Official Rules structure: **4 Rounds × 10 Questions (40 total, cumulative scoring)** + **Round 4 Tiebreaker tracking** + optional **5-Question Sudden-Death Index-Card Tiebreaker**.
  - **2 curated 40-question Mock Exams** plus an **unlimited fresh 40-question balanced generator**.
  - **Official Competition Pace** (countdown timer, Moderator "Read Aloud Once" voice option, Competition Periodic Table & blank Digital Scrap Paper only) and **Team Coaching Pace** (untimed for 3–4 teammates conferring together).
- **Interactive 118-Element Periodic Table:**
  - Toggle between **Competition Mode** (strictly mirrors the official CEF Competition Periodic Table allowed in-person) and **Study Mode** (families & room-temperature states).
- **Coach / Team Coordinator Suite (`coach` role only):**
  - Full searchable Master Question Bank & Answer Key.
  - **In-Person Printable Paper Pack Generator:** Print 4-Round Student Question Packets, Blank Official-Style 4-Round Team Answer Sheets, and Judge Scoring Keys for live table practice.
  - **Team Progress Matrix:** Import exported student `.json` snapshots to compare all teammates side-by-side across Sections I–XI.

---

## Local Development

```bash
npm install
npm run dev
```

Open the local URL printed by Vite and sign in with any account configured in `private-content/accounts.local.json`.

---

## Managing Team Usernames & Passwords

All accounts live locally in `private-content/accounts.local.json` (ignored by Git). Use the built-in CLI to manage accounts and automatically re-encrypt `public/vault.enc.json`:

```bash
# List all configured accounts (passwords hidden)
npm run vault:accounts -- list

# Change an existing password
npm run vault:accounts -- passwd student1 "NewStrongPassword!27"

# Add a new student or coach account
npm run vault:accounts -- add aanya "ChemStar!2027" student "Aanya S." "Grade 7"

# Remove an account
npm run vault:accounts -- remove student4
```

After updating accounts or editing questions in `private-content/questions/*.json`, commit **only** the re-encrypted vault (`public/vault.enc.json`) and push:

```bash
git add public/vault.enc.json
git commit -m "Update encrypted team vault"
git push
```

---

## Deploy to GitHub Pages (Standalone Repo)

1. Create a **new GitHub repository** (e.g., `cef-seattle-prep` — private repo recommended if you have GitHub Pro, or public repo since all sensitive content is AES-256-GCM encrypted in `public/vault.enc.json` and `private-content/` is excluded from git).
2. Connect this folder to your new repository and push:
   ```bash
   git remote add origin https://github.com/<your-username>/cef-seattle-prep.git
   git push -u origin main
   ```
3. In your GitHub repository, go to **Settings → Pages → Build and deployment → Source** and select **GitHub Actions**.
4. The included workflow (`.github/workflows/deploy.yml`) automatically builds and publishes the encrypted site to `https://<your-username>.github.io/cef-seattle-prep/`.
5. Share the link and each person's individual username & password privately with your team!
