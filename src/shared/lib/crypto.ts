const PBKDF2_ITERATIONS = 310_000;
const SALT_BYTES = 16;
const IV_BYTES = 12;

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
