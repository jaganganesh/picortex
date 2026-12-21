import type { VaultMetadata, WrappedKeySlot } from '../types/vault';

const PBKDF2_ITERATIONS = 310_000;
const SALT_BYTES = 16;
const IV_BYTES = 12;
const MASTER_KEY_BYTES = 32;

const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function generateSaltBase64(): string {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  return bytesToBase64(salt);
}

export function generateRecoveryKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  const groups: string[] = ['PCTX'];
  for (let g = 0; g < 6; g++) {
    let chunk = '';
    for (let c = 0; c < 4; c++) {
      const idx = bytes[g * 4 + c] % RECOVERY_ALPHABET.length;
      chunk += RECOVERY_ALPHABET[idx];
    }
    groups.push(chunk);
  }
  return groups.join('-');
}

export function normalizeRecoveryKey(raw: string): string {
  const cleaned = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const withoutPrefix = cleaned.startsWith('PCTX') ? cleaned.slice(4) : cleaned;
  const chunks = withoutPrefix.match(/.{1,4}/g) ?? [];
  return ['PCTX', ...chunks].join('-');
}

export async function deriveAesKey(passphrase: string, saltBase64: string): Promise<CryptoKey> {
  if (!passphrase || passphrase.trim().length === 0) {
    throw new Error('Passphrase cannot be empty');
  }

  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(passphrase),
    { name: 'PBKDF2' },
    false,
    ['deriveKey'],
  );

  const saltBytes = base64ToBytes(saltBase64);

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBytes.buffer as ArrayBuffer,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function importMasterVaultKey(rawBytes: Uint8Array): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    rawBytes.buffer as ArrayBuffer,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

async function wrapRawMasterKey(
  rawMasterKey: Uint8Array,
  secret: string,
  slotLabel: string,
): Promise<WrappedKeySlot> {
  const salt = generateSaltBase64();
  const wrappingKey = await deriveAesKey(secret, salt);
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const encoder = new TextEncoder();

  const wrappedBuffer = await crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv: iv.buffer as ArrayBuffer,
      additionalData: encoder.encode(slotLabel).buffer as ArrayBuffer,
    },
    wrappingKey,
    rawMasterKey.buffer as ArrayBuffer,
  );

  return {
    salt,
    iv: bytesToBase64(iv),
    wrappedKey: bytesToBase64(new Uint8Array(wrappedBuffer)),
  };
}

async function unwrapRawMasterKey(
  slot: WrappedKeySlot,
  secret: string,
  slotLabel: string,
): Promise<Uint8Array> {
  const unwrappingKey = await deriveAesKey(secret, slot.salt);
  const iv = base64ToBytes(slot.iv);
  const wrappedBytes = base64ToBytes(slot.wrappedKey);
  const encoder = new TextEncoder();

  const rawBuffer = await crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: iv.buffer as ArrayBuffer,
      additionalData: encoder.encode(slotLabel).buffer as ArrayBuffer,
    },
    unwrappingKey,
    wrappedBytes.buffer as ArrayBuffer,
  );

  return new Uint8Array(rawBuffer);
}

export async function createDualSlotVault(passphrase: string): Promise<{
  metadata: VaultMetadata;
  masterKey: CryptoKey;
  recoveryKey: string;
}> {
  if (passphrase.trim().length < 8) {
    throw new Error('Passphrase must be at least 8 characters');
  }

  const rawMasterKey = crypto.getRandomValues(new Uint8Array(MASTER_KEY_BYTES));
  const recoveryKey = generateRecoveryKey();
  const now = new Date().toISOString();
  const vaultId = crypto.randomUUID();

  const [passphraseSlot, recoverySlot] = await Promise.all([
    wrapRawMasterKey(rawMasterKey, passphrase, `picortex:slot:passphrase:${vaultId}`),
    wrapRawMasterKey(rawMasterKey, recoveryKey, `picortex:slot:recovery:${vaultId}`),
  ]);

  const masterKey = await importMasterVaultKey(rawMasterKey);
  rawMasterKey.fill(0);

  return {
    metadata: {
      version: 1,
      vaultId,
      createdAt: now,
      updatedAt: now,
      passphraseSlot,
      recoverySlot,
    },
    masterKey,
    recoveryKey,
  };
}

export async function unlockVaultWithPassphrase(
  metadata: VaultMetadata,
  passphrase: string,
): Promise<CryptoKey> {
  const rawMasterKey = await unwrapRawMasterKey(
    metadata.passphraseSlot,
    passphrase,
    `picortex:slot:passphrase:${metadata.vaultId}`,
  );
  const masterKey = await importMasterVaultKey(rawMasterKey);
  rawMasterKey.fill(0);
  return masterKey;
}

export async function recoverVaultAndResetPassphrase(
  metadata: VaultMetadata,
  recoveryKeyInput: string,
  newPassphrase: string,
): Promise<{
  updatedMetadata: VaultMetadata;
  masterKey: CryptoKey;
}> {
  if (newPassphrase.trim().length < 8) {
    throw new Error('New passphrase must be at least 8 characters');
  }

  const normalizedRecovery = normalizeRecoveryKey(recoveryKeyInput);
  const rawMasterKey = await unwrapRawMasterKey(
    metadata.recoverySlot,
    normalizedRecovery,
    `picortex:slot:recovery:${metadata.vaultId}`,
  );

  const newPassphraseSlot = await wrapRawMasterKey(
    rawMasterKey,
    newPassphrase,
    `picortex:slot:passphrase:${metadata.vaultId}`,
  );

  const masterKey = await importMasterVaultKey(rawMasterKey);
  rawMasterKey.fill(0);

  return {
    updatedMetadata: {
      ...metadata,
      updatedAt: new Date().toISOString(),
      passphraseSlot: newPassphraseSlot,
    },
    masterKey,
  };
}

export async function encryptText(
  plaintext: string,
  key: CryptoKey,
  aad?: string,
): Promise<{ iv: string; ciphertext: string }> {
  const encoder = new TextEncoder();
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));

  const algorithm: AesGcmParams = {
    name: 'AES-GCM',
    iv: iv.buffer as ArrayBuffer,
  };

  if (aad) {
    algorithm.additionalData = encoder.encode(aad).buffer as ArrayBuffer;
  }

  const encryptedBuffer = await crypto.subtle.encrypt(
    algorithm,
    key,
    encoder.encode(plaintext).buffer as ArrayBuffer,
  );

  return {
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(encryptedBuffer)),
  };
}

export async function decryptText(
  ivBase64: string,
  ciphertextBase64: string,
  key: CryptoKey,
  aad?: string,
): Promise<string> {
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  const iv = base64ToBytes(ivBase64);
  const ciphertext = base64ToBytes(ciphertextBase64);

  const algorithm: AesGcmParams = {
    name: 'AES-GCM',
    iv: iv.buffer as ArrayBuffer,
  };

  if (aad) {
    algorithm.additionalData = encoder.encode(aad).buffer as ArrayBuffer;
  }

  const decryptedBuffer = await crypto.subtle.decrypt(
    algorithm,
    key,
    ciphertext.buffer as ArrayBuffer,
  );

  return decoder.decode(decryptedBuffer);
}
