import type { EncryptedEnvelope, VaultItem } from '../types/vault';
import { decryptText, encryptText } from './crypto';
import {
  getAtomicItemPath,
  parseMarkdownToVaultItem,
  serializeVaultItemToMarkdown,
} from './markdownCodec';

export async function sealVaultItem(item: VaultItem, key: CryptoKey): Promise<EncryptedEnvelope> {
  const path = getAtomicItemPath(item);
  const markdown = serializeVaultItemToMarkdown(item);
  const { iv, ciphertext } = await encryptText(markdown, key, path);

  return {
    version: 1,
    algorithm: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA256',
    id: item.id,
    kind: item.kind,
    path,
    updatedAt: item.updatedAt,
    iv,
    ciphertext,
  };
}

export async function unsealVaultItem(
  envelope: EncryptedEnvelope,
  key: CryptoKey,
): Promise<VaultItem> {
  const markdown = await decryptText(envelope.iv, envelope.ciphertext, key, envelope.path);
  return parseMarkdownToVaultItem(markdown);
}
