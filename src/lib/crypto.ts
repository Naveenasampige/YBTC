import type {
  CoachOnlyData,
  DecryptedVaultData,
  EncryptedVaultFile,
  UserProfile,
} from "../types";

const SESSION_STORAGE_KEY = "cef_prep_tab_key_v3";

interface DecryptedSlotEnvelope {
  studentKeyB64: string;
  coachKeyB64: string | null;
  profile: UserProfile;
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

async function deriveUserKeyRaw(
  normUser: string,
  password: string,
  saltB64: string,
  iterations: number
): Promise<ArrayBuffer> {
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(`${normUser}\u0000${password}`),
    "PBKDF2",
    false,
    ["deriveBits"]
  );

  return crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: base64ToBytes(saltB64),
      iterations,
      hash: "SHA-256",
    },
    keyMaterial,
    256
  );
}

async function importAesKey(rawKey: ArrayBuffer | Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    rawKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["decrypt"]
  );
}

async function aesGcmDecrypt(
  key: CryptoKey,
  ivB64: string,
  ciphertextB64: string
): Promise<ArrayBuffer> {
  return crypto.subtle.decrypt(
    { name: "AES-GCM", iv: base64ToBytes(ivB64) },
    key,
    base64ToBytes(ciphertextB64)
  );
}

let cachedVaultFile: EncryptedVaultFile | null = null;

export async function fetchEncryptedVault(): Promise<EncryptedVaultFile> {
  if (cachedVaultFile) return cachedVaultFile;
  const res = await fetch("./vault.enc.json", { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`Unable to load encrypted team vault (HTTP ${res.status}).`);
  }
  cachedVaultFile = (await res.json()) as EncryptedVaultFile;
  return cachedVaultFile;
}

export interface UnlockedSession {
  profile: UserProfile;
  data: DecryptedVaultData;
  isCryptographicallyVerifiedCoach: boolean;
}

async function decryptVaultsFromEnvelope(
  vaultFile: EncryptedVaultFile,
  envelope: DecryptedSlotEnvelope
): Promise<UnlockedSession> {
  const studentKey = await importAesKey(base64ToBytes(envelope.studentKeyB64));
  const studentPlainRaw = await aesGcmDecrypt(
    studentKey,
    vaultFile.studentVault.iv,
    vaultFile.studentVault.ciphertext
  );
  const studentData = JSON.parse(new TextDecoder().decode(studentPlainRaw)) as Omit<
    DecryptedVaultData,
    "rosterSummary"
  >;

  let rosterSummary: CoachOnlyData["rosterSummary"] = [];
  let isCoachVerified = false;

  // Coach access requires cryptographically decrypting coachVault with coachKeyB64
  if (envelope.profile.role === "coach" && envelope.coachKeyB64) {
    const coachKey = await importAesKey(base64ToBytes(envelope.coachKeyB64));
    const coachPlainRaw = await aesGcmDecrypt(
      coachKey,
      vaultFile.coachVault.iv,
      vaultFile.coachVault.ciphertext
    );
    const coachData = JSON.parse(new TextDecoder().decode(coachPlainRaw)) as CoachOnlyData;
    rosterSummary = coachData.rosterSummary;
    isCoachVerified = Boolean(coachData.coachToken);
  }

  return {
    profile: {
      ...envelope.profile,
      // Enforce cryptographically verified role — impossible to spoof via DOM/storage edits
      role: isCoachVerified ? "coach" : "student",
    },
    data: {
      ...studentData,
      rosterSummary,
    },
    isCryptographicallyVerifiedCoach: isCoachVerified,
  };
}

/**
 * Constant-time, zero-userHash authentication:
 * Evaluates PBKDF2-HMAC-SHA256 (600,000 iterations) across ALL slots before deciding,
 * preventing both offline username enumeration and login timing side-channels.
 */
export async function unlockVaultWithCredentials(
  username: string,
  password: string,
  rememberInTab = false
): Promise<UnlockedSession> {
  const vaultFile = await fetchEncryptedVault();
  const normUser = username.trim().toLowerCase();
  if (!normUser || !password) {
    throw new Error("Please enter both your team username and password.");
  }

  let matched: {
    slotIndex: number;
    userKeyB64: string;
    envelope: DecryptedSlotEnvelope;
  } | null = null;

  // Always iterate every slot so execution time is constant whether user exists or not
  await Promise.all(
    vaultFile.slots.map(async (slot, slotIndex) => {
      try {
        const rawKey = await deriveUserKeyRaw(normUser, password, slot.salt, vaultFile.iterations);
        const aesKey = await importAesKey(rawKey);
        const envRaw = await aesGcmDecrypt(aesKey, slot.iv, slot.envelope);
        const envelope = JSON.parse(new TextDecoder().decode(envRaw)) as DecryptedSlotEnvelope;
        matched = {
          slotIndex,
          userKeyB64: bytesToBase64(new Uint8Array(rawKey)),
          envelope,
        };
      } catch {
        // Expected GCM authentication failure for non-matching slots
      }
    })
  );

  if (!matched) {
    throw new Error("Invalid username or password.");
  }

  const found = matched as {
    slotIndex: number;
    userKeyB64: string;
    envelope: DecryptedSlotEnvelope;
  };
  const session = await decryptVaultsFromEnvelope(vaultFile, found.envelope);

  if (rememberInTab) {
    // Store ONLY slotIndex + derived userKey; NO editable plaintext profile or role!
    // On restore, profile & role are re-decrypted and verified via AES-GCM tag.
    sessionStorage.setItem(
      SESSION_STORAGE_KEY,
      JSON.stringify({
        slotIndex: found.slotIndex,
        userKeyB64: found.userKeyB64,
      })
    );
  } else {
    sessionStorage.removeItem(SESSION_STORAGE_KEY);
  }

  return session;
}

export async function restoreTabSession(): Promise<UnlockedSession | null> {
  try {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { slotIndex: number; userKeyB64: string };
    const vaultFile = await fetchEncryptedVault();
    const slot = vaultFile.slots[parsed.slotIndex];
    if (!slot) throw new Error("Invalid slot");

    const aesKey = await importAesKey(base64ToBytes(parsed.userKeyB64));
    const envRaw = await aesGcmDecrypt(aesKey, slot.iv, slot.envelope);
    const envelope = JSON.parse(new TextDecoder().decode(envRaw)) as DecryptedSlotEnvelope;
    return await decryptVaultsFromEnvelope(vaultFile, envelope);
  } catch {
    sessionStorage.removeItem(SESSION_STORAGE_KEY);
    return null;
  }
}

export function clearTabSession(): void {
  sessionStorage.removeItem(SESSION_STORAGE_KEY);
}
