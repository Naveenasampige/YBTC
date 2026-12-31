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
  const combined = Buffer.concat([enc, tag]);
  return {
    iv: iv.toString("base64"),
    ciphertext: combined.toString("base64"),
  };
}

function loadJsonDir(dirPath, bankTag) {
  if (!fs.existsSync(dirPath)) {
    throw new Error(`Missing directory: ${dirPath}`);
  }
  const files = fs
    .readdirSync(dirPath)
    .filter((f) => f.endsWith(".json"))
    .sort();
  const all = [];
  for (const file of files) {
    const items = readJson(path.join(dirPath, file));
    for (const q of items) {
      all.push({ ...q, bank: bankTag });
    }
  }
  return all;
}

function normalizePrompt(p) {
  return p.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function auditQuestionQuality(allQuestions, label) {
  const mc = allQuestions.filter((q) => q.type === "mc");
  const counts = [0, 0, 0, 0];
  let longestIsCorrect = 0;
  let totalRatio = 0;

  for (const q of mc) {
    counts[q.correctIndex]++;
    const lens = q.options.map((o) => o.trim().length);
    const correctLen = lens[q.correctIndex];
    const distractorAvg =
      (lens.reduce((a, b) => a + b, 0) - correctLen) / 3 || 1;
    totalRatio += correctLen / distractorAvg;
    const maxLen = Math.max(...lens);
    if (correctLen === maxLen && lens.filter((l) => l === maxLen).length === 1) {
      longestIsCorrect++;
    }
  }

  const totalMc = mc.length || 1;
  const pcts = counts.map((c) => ((c / totalMc) * 100).toFixed(1));
  const avgRatio = (totalRatio / totalMc).toFixed(2);
  const longestPct = ((longestIsCorrect / totalMc) * 100).toFixed(1);

  console.log(
    `   [${label} Quality Audit] MC: ${mc.length} | A:${pcts[0]}% B:${pcts[1]}% C:${pcts[2]}% D:${pcts[3]}% | Avg Correct/Distractor Len Ratio: ${avgRatio} | Strictly Longest=Correct: ${longestPct}%`
  );

  // Enforce option balance (no single letter > 32% or < 18%)
  for (let i = 0; i < 4; i++) {
    const pct = (counts[i] / totalMc) * 100;
    if (pct > 32 || pct < 18) {
      throw new Error(
        `[${label}] Unbalanced MC answer distribution: Option ${String.fromCharCode(65 + i)} is ${pct.toFixed(1)}% (target 20–30%).`
      );
    }
  }
  if (Number(avgRatio) > 1.25) {
    throw new Error(
      `[${label}] Length-bias detected: Correct options average ${avgRatio}x longer than distractors (max allowed 1.25x).`
    );
  }
}

function validateVaultContent(sections, sectionQuestions, mockQuestions, exams, accounts) {
  const sectionIds = new Set(sections.map((s) => s.id));
  const seenIds = new Set();
  const seenPrompts = new Set();

  // 1. Validate every section has rich High-Yield revision content & exactly 50 section questions
  const secCounts = {};
  for (const s of sections) {
    secCounts[s.id] = 0;
    if (!Array.isArray(s.coreDefinitions) || s.coreDefinitions.length < 5) {
      throw new Error(`Section ${s.id} needs rich coreDefinitions (>=5)`);
    }
    if (!Array.isArray(s.quickFacts) || s.quickFacts.length < 4) {
      throw new Error(`Section ${s.id} needs rich quickFacts (>=4)`);
    }
    if (!Array.isArray(s.examTraps) || s.examTraps.length < 3) {
      throw new Error(`Section ${s.id} needs rich examTraps (>=3)`);
    }
  }

  function checkQuestion(q) {
    if (seenIds.has(q.id)) {
      throw new Error(`Duplicate question ID: ${q.id}`);
    }
    seenIds.add(q.id);

    const np = normalizePrompt(q.prompt);
    if (seenPrompts.has(np)) {
      throw new Error(`Duplicate or overlapping question prompt detected for ${q.id}: "${q.prompt.slice(0, 80)}"`);
    }
    seenPrompts.add(np);

    if (!sectionIds.has(q.sectionId)) {
      throw new Error(`Question ${q.id} references unknown sectionId: ${q.sectionId}`);
    }
    if (!["easy", "medium", "hard"].includes(q.difficulty)) {
      throw new Error(`Question ${q.id} has invalid difficulty: ${q.difficulty}`);
    }
    if (q.type === "mc") {
      if (!Array.isArray(q.options) || q.options.length !== 4) {
        throw new Error(`MC Question ${q.id} must have exactly 4 options`);
      }
      if (typeof q.correctIndex !== "number" || q.correctIndex < 0 || q.correctIndex > 3) {
        throw new Error(`MC Question ${q.id} has invalid correctIndex: ${q.correctIndex}`);
      }
      const uniqueOpts = new Set(q.options.map((o) => o.trim().toLowerCase()));
      if (uniqueOpts.size !== 4) {
        throw new Error(`MC Question ${q.id} has duplicate options`);
      }
    } else if (q.type === "short") {
      if (!Array.isArray(q.acceptedAnswers) || q.acceptedAnswers.length === 0) {
        throw new Error(`Short-answer question ${q.id} must have acceptedAnswers`);
      }
    } else {
      throw new Error(`Question ${q.id} has invalid type: ${q.type}`);
    }
  }

  for (const q of sectionQuestions) {
    checkQuestion(q);
    secCounts[q.sectionId]++;
  }

  for (const s of sections) {
    if (secCounts[s.id] !== 50) {
      throw new Error(`Section ${s.id} (${s.title}) must have exactly 50 questions (found ${secCounts[s.id]})`);
    }
  }

  const sectionIdSet = new Set(sectionQuestions.map((q) => q.id));
  const mockIdSet = new Set();
  for (const q of mockQuestions) {
    checkQuestion(q);
    if (sectionIdSet.has(q.id)) {
      throw new Error(`Mock question ${q.id} collides with section question bank!`);
    }
    mockIdSet.add(q.id);
  }

  // 2. Validate exactly 10 completely separate Mock Exams (zero reuse across exams & zero reuse from section bank)
  if (exams.length !== 10) {
    throw new Error(`Must have exactly 10 Regional Mock Exams (found ${exams.length})`);
  }

  const usedInExams = new Set();
  for (const exam of exams) {
    if (!Array.isArray(exam.rounds) || exam.rounds.length !== 4) {
      throw new Error(`Exam ${exam.id} must have exactly 4 rounds`);
    }
    for (const r of exam.rounds) {
      if (r.questionIds.length !== 10) {
        throw new Error(`Exam ${exam.id} Round ${r.roundNumber} must have 10 questions (found ${r.questionIds.length})`);
      }
      for (const qid of r.questionIds) {
        if (!mockIdSet.has(qid)) {
          throw new Error(`Exam ${exam.id} references ${qid} which is NOT in the dedicated mock-questions bank!`);
        }
        if (usedInExams.has(qid)) {
          throw new Error(`Question ${qid} is reused across multiple mock exams!`);
        }
        usedInExams.add(qid);
      }
    }
    if (!Array.isArray(exam.tiebreakerQuestionIds) || exam.tiebreakerQuestionIds.length !== 5) {
      throw new Error(`Exam ${exam.id} must have 5 dedicated tiebreaker questions`);
    }
    for (const tid of exam.tiebreakerQuestionIds) {
      if (!mockIdSet.has(tid)) {
        throw new Error(`Exam ${exam.id} tiebreaker ${tid} is NOT in the dedicated mock-questions bank!`);
      }
      if (usedInExams.has(tid)) {
        throw new Error(`Tiebreaker ${tid} is reused!`);
      }
      usedInExams.add(tid);
    }
  }

  // 3. Validate accounts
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

  // 4. Quality & Anti-Bias Audits
  auditQuestionQuality(sectionQuestions, "Section Bank (550)");
  auditQuestionQuality(mockQuestions, "Mock Exams Bank (450)");
}

function buildVault() {
  const accounts = readJson(path.join(PRIVATE_DIR, "accounts.local.json"));
  const sections = readJson(path.join(PRIVATE_DIR, "sections.json"));
  const exams = readJson(path.join(PRIVATE_DIR, "exams.json"));
  const sectionQuestions = loadJsonDir(path.join(PRIVATE_DIR, "questions"), "section");
  const mockQuestions = loadJsonDir(path.join(PRIVATE_DIR, "mock-questions"), "mock");

  validateVaultContent(sections, sectionQuestions, mockQuestions, exams, accounts);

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
      videoTheme:
        "Using concepts from Force and Motion, design a sustainable solution to improve your community.",
      nationalDate: "June 9, 2027 — Houston, TX",
    },
    sections,
    questions: sectionQuestions,
    mockQuestions,
    exams,
    rosterSummary,
  };

  const masterKey = crypto.randomBytes(32);
  const siteSaltBuf = crypto.randomBytes(16);
  const siteSalt = siteSaltBuf.toString("base64");

  const payloadBuf = Buffer.from(JSON.stringify(payload), "utf8");
  const encryptedVault = aesGcmEncrypt(masterKey, payloadBuf);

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
    version: 2,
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

  console.log("✅ Encrypted vault generated:", OUTPUT_FILE);
  console.log(
    `   Sections: ${sections.length} | Section Bank: ${sectionQuestions.length} (50/sec) | Dedicated Mock Bank: ${mockQuestions.length} (10 Exams × 45) | Total Unique: ${sectionQuestions.length + mockQuestions.length}`
  );
  console.log(
    `   Authorized Accounts: ${slots.length} | Vault Size: ${(fs.statSync(OUTPUT_FILE).size / 1024).toFixed(1)} KB`
  );
}

buildVault();
