import type { DecryptedVaultData, EncryptedVaultFile, UserProfile } from "../types";

const SESSION_STORAGE_KEY = "cef_prep_unlocked_session_v1";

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

async function sha256Base64(text: string): Promise<string> {
  const enc = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", enc);
  return bytesToBase64(new Uint8Array(digest));
}

async function deriveUserKey(
  normUser: string,
  password: string,
  saltB64: string,
  iterations: number
): Promise<CryptoKey> {
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(`${normUser}\u0000${password}`),
    "PBKDF2",
    false,
    ["deriveKey"]
  );

  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: base64ToBytes(saltB64),
      iterations,
      hash: "SHA-256",
    },
    keyMaterial,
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
}

export async function unlockVaultWithCredentials(
  username: string,
  password: string,
  rememberInTab = true
): Promise<UnlockedSession> {
  const vaultFile = await fetchEncryptedVault();
  const normUser = username.trim().toLowerCase();
  if (!normUser || !password) {
    throw new Error("Please enter both your team username and password.");
  }

  const userHash = await sha256Base64(`${normUser}:${vaultFile.siteSalt}`);
  const slot = vaultFile.slots.find((s) => s.userHash === userHash);

  if (!slot) {
    // Perform a dummy PBKDF2 derivation to keep timing uniform and prevent username enumeration
    await deriveUserKey(normUser, password, vaultFile.siteSalt, Math.min(vaultFile.iterations, 60000));
    throw new Error("Invalid username or password.");
  }

  try {
    const userKey = await deriveUserKey(normUser, password, slot.salt, vaultFile.iterations);
    const [masterKeyRaw, profileRaw] = await Promise.all([
      aesGcmDecrypt(userKey, slot.keyIv, slot.wrappedKey),
      aesGcmDecrypt(userKey, slot.profileIv, slot.profileCiphertext),
    ]);

    const profile = JSON.parse(new TextDecoder().decode(profileRaw)) as UserProfile;

    const masterKey = await crypto.subtle.importKey(
      "raw",
      masterKeyRaw,
      { name: "AES-GCM", length: 256 },
      false,
      ["decrypt"]
    );

    const vaultPlainRaw = await aesGcmDecrypt(
      masterKey,
      vaultFile.vault.iv,
      vaultFile.vault.ciphertext
    );
    const data = JSON.parse(new TextDecoder().decode(vaultPlainRaw)) as DecryptedVaultData;

    if (rememberInTab) {
      sessionStorage.setItem(
        SESSION_STORAGE_KEY,
        JSON.stringify({
          masterKeyB64: bytesToBase64(new Uint8Array(masterKeyRaw)),
          profile,
        })
      );
    }

    return { profile, data };
  } catch {
    throw new Error("Invalid username or password.");
  }
}

export async function restoreTabSession(): Promise<UnlockedSession | null> {
  try {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { masterKeyB64: string; profile: UserProfile };
    const vaultFile = await fetchEncryptedVault();
    const masterKey = await crypto.subtle.importKey(
      "raw",
      base64ToBytes(parsed.masterKeyB64),
      { name: "AES-GCM", length: 256 },
      false,
      ["decrypt"]
    );
    const vaultPlainRaw = await aesGcmDecrypt(
      masterKey,
      vaultFile.vault.iv,
      vaultFile.vault.ciphertext
    );
    const data = JSON.parse(new TextDecoder().decode(vaultPlainRaw)) as DecryptedVaultData;
    return { profile: parsed.profile, data };
  } catch {
    sessionStorage.removeItem(SESSION_STORAGE_KEY);
    return null;
  }
}

export function clearTabSession(): void {
  sessionStorage.removeItem(SESSION_STORAGE_KEY);
}
