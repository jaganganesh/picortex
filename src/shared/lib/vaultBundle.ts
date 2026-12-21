import type { VaultItem } from '../types/vault';
import { decryptText, deriveAesKey, encryptText, generateSaltBase64 } from './crypto';

const BUNDLE_FORMAT = 'picortex-bundle';
const BUNDLE_VERSION = 1;
const BUNDLE_AAD = 'picortex-bundle:v1';

export interface PlaintextVaultBundle {
  format: typeof BUNDLE_FORMAT;
  version: typeof BUNDLE_VERSION;
  encrypted: false;
  exportedAt: string;
  itemCount: number;
  items: VaultItem[];
}

export interface EncryptedVaultBundle {
  format: typeof BUNDLE_FORMAT;
  version: typeof BUNDLE_VERSION;
  encrypted: true;
  algorithm: 'AES-256-GCM';
  kdf: 'PBKDF2-SHA256';
  salt: string;
  iv: string;
  ciphertext: string;
  exportedAt: string;
  itemCount: number;
}

export type VaultBundle = PlaintextVaultBundle | EncryptedVaultBundle;

export function createPlaintextBundle(items: VaultItem[]): PlaintextVaultBundle {
  return {
    format: BUNDLE_FORMAT,
    version: BUNDLE_VERSION,
    encrypted: false,
    exportedAt: new Date().toISOString(),
    itemCount: items.length,
    items,
  };
}

export async function createEncryptedBundle(
  items: VaultItem[],
  passphrase: string,
): Promise<EncryptedVaultBundle> {
  const salt = generateSaltBase64();
  const key = await deriveAesKey(passphrase, salt);
  const payload = JSON.stringify({ items });
  const { iv, ciphertext } = await encryptText(payload, key, BUNDLE_AAD);

  return {
    format: BUNDLE_FORMAT,
    version: BUNDLE_VERSION,
    encrypted: true,
    algorithm: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA256',
    salt,
    iv,
    ciphertext,
    exportedAt: new Date().toISOString(),
    itemCount: items.length,
  };
}

export function parseVaultBundleHeader(rawJson: string): VaultBundle {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Selected file is not valid JSON.');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Invalid Picortex bundle structure.');
  }

  const candidate = parsed as Record<string, unknown>;
  if (candidate.format !== BUNDLE_FORMAT || candidate.version !== BUNDLE_VERSION) {
    throw new Error('Unsupported file format. Expected a Picortex v1 JSON bundle.');
  }

  if (candidate.encrypted === false) {
    if (!Array.isArray(candidate.items)) {
      throw new Error('Plaintext bundle is missing items array.');
    }
    return candidate as unknown as PlaintextVaultBundle;
  }

  if (
    candidate.encrypted === true &&
    typeof candidate.salt === 'string' &&
    typeof candidate.iv === 'string' &&
    typeof candidate.ciphertext === 'string'
  ) {
    return candidate as unknown as EncryptedVaultBundle;
  }

  throw new Error('Encrypted bundle is missing required cryptographic fields.');
}

function isValidVaultItem(item: unknown): item is VaultItem {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
  const rec = item as Record<string, unknown>;
  return (
    typeof rec.id === 'string' &&
    rec.id.length > 0 &&
    (rec.kind === 'note' || rec.kind === 'journal' || rec.kind === 'task' || rec.kind === 'event')
  );
}

export async function extractItemsFromBundle(
  bundle: VaultBundle,
  passphrase?: string,
): Promise<VaultItem[]> {
  let rawItems: unknown[];

  if (!bundle.encrypted) {
    rawItems = bundle.items;
  } else {
    if (!passphrase || passphrase.trim().length === 0) {
      throw new Error('Passphrase is required to decrypt this bundle.');
    }
    const key = await deriveAesKey(passphrase, bundle.salt);
    const plaintext = await decryptText(bundle.iv, bundle.ciphertext, key, BUNDLE_AAD);
    const decoded = JSON.parse(plaintext) as { items?: unknown };
    if (!Array.isArray(decoded.items)) {
      throw new Error('Decrypted bundle payload is malformed.');
    }
    rawItems = decoded.items;
  }

  const validItems = rawItems.filter(isValidVaultItem);
  if (validItems.length !== rawItems.length) {
    throw new Error('Bundle contains one or more malformed vault items.');
  }

  return validItems;
}

export function downloadJsonFile(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
