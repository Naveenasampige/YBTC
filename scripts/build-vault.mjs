import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const PRIVATE_DIR = path.join(ROOT, "private-content");
const OUTPUT_FILE = path.join(ROOT, "public", "vault.enc.json");
const ITERATIONS = 310000;

function readJson(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Missing required file: ${filePath}`);
  }
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function aesGcmEncrypt(keyBuf, plaintextBuf) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", keyBuf, iv);
  const enc = Buffer.concat([cipher.update(plaintextBuf), cipher.final()]);
  const tag = cipher.getAuthTag();
  // Web Crypto API expects ciphertext || authTag (16 bytes) concatenated
  const combined = Buffer.concat([enc, tag]);
  return {
    iv: iv.toString("base64"),
    ciphertext: combined.toString("base64"),
  };
}

function loadAllQuestions() {
  const qDir = path.join(PRIVATE_DIR, "questions");
  if (!fs.existsSync(qDir)) {
    throw new Error(`Missing questions directory: ${qDir}`);
  }
  const files = fs
    .readdirSync(qDir)
    .filter((f) => f.endsWith(".json"))
    .sort();
  const all = [];
  const seenIds = new Set();
  for (const file of files) {
    const items = readJson(path.join(qDir, file));
    for (const q of items) {
      if (seenIds.has(q.id)) {
        throw new Error(`Duplicate question ID found: ${q.id} in ${file}`);
      }
      seenIds.add(q.id);
      all.push(q);
    }
  }
  return all;
}

function validateVaultContent(sections, questions, exams, accounts) {
  const sectionIds = new Set(sections.map((s) => s.id));
  const questionIds = new Set(questions.map((q) => q.id));

  for (const q of questions) {
    if (!sectionIds.has(q.sectionId)) {
      throw new Error(`Question ${q.id} references unknown sectionId: ${q.sectionId}`);
    }
    if (q.type === "mc") {
      if (!Array.isArray(q.options) || q.options.length !== 4) {
        throw new Error(`MC Question ${q.id} must have exactly 4 options`);
      }
      if (typeof q.correctIndex !== "number" || q.correctIndex < 0 || q.correctIndex > 3) {
        throw new Error(`MC Question ${q.id} has invalid correctIndex: ${q.correctIndex}`);
      }
    } else if (q.type === "short") {
      if (!Array.isArray(q.acceptedAnswers) || q.acceptedAnswers.length === 0) {
        throw new Error(`Short-answer question ${q.id} must have acceptedAnswers`);
      }
    } else {
      throw new Error(`Question ${q.id} has invalid type: ${q.type}`);
    }
  }

  for (const exam of exams) {
    if (!Array.isArray(exam.rounds) || exam.rounds.length !== 4) {
      throw new Error(`Exam ${exam.id} must have exactly 4 rounds`);
    }
    for (const r of exam.rounds) {
      if (r.questionIds.length !== 10) {
        throw new Error(`Exam ${exam.id} Round ${r.roundNumber} must have 10 questions (found ${r.questionIds.length})`);
      }
      for (const qid of r.questionIds) {
        if (!questionIds.has(qid)) {
          throw new Error(`Exam ${exam.id} references missing question ID: ${qid}`);
        }
      }
    }
    for (const tid of exam.tiebreakerQuestionIds || []) {
      if (!questionIds.has(tid)) {
        throw new Error(`Exam ${exam.id} tiebreaker references missing question ID: ${tid}`);
      }
    }
  }

  if (!Array.isArray(accounts.users) || accounts.users.length === 0) {
    throw new Error("accounts.local.json must contain at least one user");
  }
  const seenUsers = new Set();
  for (const u of accounts.users) {
    const norm = u.username.trim().toLowerCase();
    if (!norm || !u.password || u.password.length < 6) {
      throw new Error(`Account "${u.username}" must have a username and password of at least 6 characters`);
    }
    if (seenUsers.has(norm)) {
      throw new Error(`Duplicate username in accounts.local.json: ${norm}`);
    }
    seenUsers.add(norm);
  }
}

function buildVault() {
  const accounts = readJson(path.join(PRIVATE_DIR, "accounts.local.json"));
  const sections = readJson(path.join(PRIVATE_DIR, "sections.json"));
  const exams = readJson(path.join(PRIVATE_DIR, "exams.json"));
  const questions = loadAllQuestions();

  validateVaultContent(sections, questions, exams, accounts);

  const rosterSummary = accounts.users.map((u) => ({
    userId: u.userId,
    username: u.username.trim().toLowerCase(),
    displayName: u.displayName,
    role: u.role,
    grade: u.grade,
  }));

  const payload = {
    season: "2026–2027",
    eventInfo: {
      name: "Puget Sound Regional Challenge (Seattle — Inaugural In-Person Event)",
      dateISO: "2027-03-13T09:30:00-08:00",
      dateDisplay: "Saturday, March 13, 2027",
      timeDisplay: "9:30 AM – 12:00 PM PT",
      location: "Bellevue College, Building C, Cafeteria",
      address: "3000 Landerholm Cir SE, Bellevue, WA 98007",
      presenter: "CargoCheck",
      organizer: "Kathy Green (kathy@cargocheck.com)",
      videoDueDate: "March 26, 2027 @ 11:59 PM EST",
      videoTheme: "Using concepts from Force and Motion, design a sustainable solution to improve your community.",
      nationalDate: "June 9, 2027 — Houston, TX",
    },
    sections,
    questions,
    exams,
    rosterSummary,
  };

  // 1. Generate random 256-bit master vault key & random site salt
  const masterKey = crypto.randomBytes(32);
  const siteSaltBuf = crypto.randomBytes(16);
  const siteSalt = siteSaltBuf.toString("base64");

  // 2. Encrypt entire quiz & exam payload with masterKey (AES-256-GCM)
  const payloadBuf = Buffer.from(JSON.stringify(payload), "utf8");
  const encryptedVault = aesGcmEncrypt(masterKey, payloadBuf);

  // 3. Create one cryptographically wrapped key slot per account
  const slots = accounts.users.map((u) => {
    const normUser = u.username.trim().toLowerCase();
    const userHash = crypto
      .createHash("sha256")
      .update(`${normUser}:${siteSalt}`)
      .digest("base64");

    const saltBuf = crypto.randomBytes(16);
    const derivedKey = crypto.pbkdf2Sync(
      `${normUser}\u0000${u.password}`,
      saltBuf,
      ITERATIONS,
      32,
      "sha256"
    );

    const wrapped = aesGcmEncrypt(derivedKey, masterKey);
    const profileObj = {
      userId: u.userId,
      username: normUser,
      displayName: u.displayName,
      role: u.role,
      grade: u.grade,
      teamName: accounts.teamName || "Puget Sound CEF Team",
    };
    const encryptedProfile = aesGcmEncrypt(
      derivedKey,
      Buffer.from(JSON.stringify(profileObj), "utf8")
    );

    return {
      userHash,
      salt: saltBuf.toString("base64"),
      keyIv: wrapped.iv,
      wrappedKey: wrapped.ciphertext,
      profileIv: encryptedProfile.iv,
      profileCiphertext: encryptedProfile.ciphertext,
    };
  });

  const out = {
    version: 1,
    generatedAt: new Date().toISOString(),
    siteSalt,
    iterations: ITERATIONS,
    meta: {
      teamName: accounts.teamName || "Puget Sound CEF Team",
      season: "2026–2027",
      accountCount: slots.length,
    },
    slots,
    vault: encryptedVault,
  };

  fs.mkdirSync(path.dirname(OUTPUT_FILE), { recursive: true });
  fs.writeFileSync(OUTPUT_FILE, JSON.stringify(out), "utf8");

  const statsByDiff = { easy: 0, medium: 0, hard: 0 };
  const statsByType = { mc: 0, short: 0 };
  for (const q of questions) {
    statsByDiff[q.difficulty]++;
    statsByType[q.type]++;
  }

  console.log("✅ Encrypted vault generated:", OUTPUT_FILE);
  console.log(
    `   Sections: ${sections.length} | Questions: ${questions.length} (Easy: ${statsByDiff.easy}, Medium: ${statsByDiff.medium}, Hard: ${statsByDiff.hard}) | Types: ${statsByType.mc} MC, ${statsByType.short} Written Short-Answer`
  );
  console.log(
    `   Regional Mock Exams: ${exams.length} | Authorized Accounts: ${slots.length} | Size: ${(fs.statSync(OUTPUT_FILE).size / 1024).toFixed(1)} KB`
  );
}

buildVault();
