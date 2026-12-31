import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const ACCOUNTS_PATH = path.join(process.cwd(), "private-content", "accounts.local.json");

function loadAccounts() {
  if (!fs.existsSync(ACCOUNTS_PATH)) {
    console.error("Missing private-content/accounts.local.json");
    process.exit(1);
  }
  return JSON.parse(fs.readFileSync(ACCOUNTS_PATH, "utf8"));
}

function saveAndRebuild(data) {
  fs.writeFileSync(ACCOUNTS_PATH, JSON.stringify(data, null, 2) + "\n", "utf8");
  console.log("Updated private-content/accounts.local.json. Re-encrypting vault...");
  execSync("node scripts/build-vault.mjs", { stdio: "inherit" });
}

const [, , cmd, ...args] = process.argv;

if (!cmd || cmd === "list") {
  const data = loadAccounts();
  console.log(`\nTeam: ${data.teamName}`);
  console.log("Configured accounts (passwords hidden):");
  for (const u of data.users) {
    console.log(`  - ${u.username.padEnd(16)} | ${u.role.padEnd(8)} | ${u.displayName} (${u.grade || "Coordinator"})`);
  }
  console.log("\nCommands:");
  console.log("  npm run vault:accounts -- list");
  console.log("  npm run vault:accounts -- add <username> <password> <role:student|coach> \"<Display Name>\" [\"<Grade>\"]");
  console.log("  npm run vault:accounts -- passwd <username> <newPassword>");
  console.log("  npm run vault:accounts -- remove <username>\n");
} else if (cmd === "add") {
  const [username, password, role, displayName, grade] = args;
  if (!username || !password || !role || !displayName) {
    console.error('Usage: npm run vault:accounts -- add <username> <password> <student|coach> "<Display Name>" ["<Grade>"]');
    process.exit(1);
  }
  const data = loadAccounts();
  const norm = username.trim().toLowerCase();
  if (data.users.some((u) => u.username.toLowerCase() === norm)) {
    console.error(`User "${norm}" already exists. Use "passwd" to change password.`);
    process.exit(1);
  }
  data.users.push({
    userId: `usr-${norm.replace(/[^a-z0-9]/g, "")}-${Date.now().toString(36)}`,
    username: norm,
    password,
    role: role === "coach" ? "coach" : "student",
    displayName,
    grade: grade || (role === "coach" ? "Team Coordinator" : "Grades 5–8"),
  });
  saveAndRebuild(data);
} else if (cmd === "passwd") {
  const [username, newPassword] = args;
  if (!username || !newPassword || newPassword.length < 12) {
    console.error("Usage: npm run vault:accounts -- passwd <username> <newPassword (min 12 chars)>");
    process.exit(1);
  }
  const data = loadAccounts();
  const user = data.users.find((u) => u.username.toLowerCase() === username.trim().toLowerCase());
  if (!user) {
    console.error(`User "${username}" not found.`);
    process.exit(1);
  }
  user.password = newPassword;
  saveAndRebuild(data);
} else if (cmd === "remove") {
  const [username] = args;
  const data = loadAccounts();
  const before = data.users.length;
  data.users = data.users.filter((u) => u.username.toLowerCase() !== (username || "").trim().toLowerCase());
  if (data.users.length === before) {
    console.error(`User "${username}" not found.`);
    process.exit(1);
  }
  saveAndRebuild(data);
} else {
  console.error(`Unknown command: ${cmd}. Use list | add | passwd | remove.`);
  process.exit(1);
}
