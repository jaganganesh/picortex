import { describe, expect, it } from 'vitest';
import type { CalendarEvent, JournalEntry, NoteItem, TaskItem } from '../../types/vault';
import {
  createDualSlotVault,
  deriveAesKey,
  generateSaltBase64,
  recoverVaultAndResetPassphrase,
  unlockVaultWithPassphrase,
} from '../crypto';
import { getAtomicItemPath } from '../markdownCodec';
import { buildRecoveryKitPdfBytes } from '../recoveryPdf';
import { createSeedVaultItems } from '../seedVault';
import { sealVaultItem, unsealVaultItem } from '../storage';

describe('Picortex Atomic Vault & AES-256-GCM Codec', () => {
  it('generates deterministic atomic file paths per item kind', () => {
    expect(getAtomicItemPath({ id: 'j1', kind: 'journal', date: '2026-12-08' })).toBe(
      'journal/2026-12-08.md.enc.json',
    );
    expect(getAtomicItemPath({ id: 'abc123', kind: 'note' })).toBe('notes/note_abc123.md.enc.json');
    expect(getAtomicItemPath({ id: 't99', kind: 'task' })).toBe('tasks/task_t99.md.enc.json');
    expect(getAtomicItemPath({ id: 'ev42', kind: 'event' })).toBe('events/event_ev42.md.enc.json');
  });

  it('seals and unseals a Note item losslessly', async () => {
    const salt = generateSaltBase64();
    const key = await deriveAesKey('correct-horse-battery-staple', salt);

    const note: NoteItem = {
      id: 'n001',
      kind: 'note',
      title: 'Atomic Architecture',
      notebook: 'Engineering/Picortex',
      tags: ['e2ee', 'git-sync'],
      pinned: true,
      createdAt: '2026-12-08T06:00:00.000Z',
      updatedAt: '2026-12-08T06:15:00.000Z',
      content: '# Atomic Vault\n\nEach note lives in its own encrypted Markdown file.',
    };

    const envelope = await sealVaultItem(note, key);
    expect(envelope.path).toBe('notes/note_n001.md.enc.json');
    expect(envelope.ciphertext).not.toContain('Atomic Vault');

    const restored = await unsealVaultItem(envelope, key);
    expect(restored).toEqual(note);
  });

  it('seals and unseals Morning Pages, Tasks with subtasks, and Calendar Events', async () => {
    const salt = generateSaltBase64();
    const key = await deriveAesKey('picortex-secret-passphrase', salt);

    const journal: JournalEntry = {
      id: '2026-12-08',
      kind: 'journal',
      date: '2026-12-08',
      title: 'Morning Pages — 2026-12-08',
      tags: ['morning-pages'],
      wordCount: 6,
      createdAt: '2026-12-08T07:00:00.000Z',
      updatedAt: '2026-12-08T07:10:00.000Z',
      content: 'Clear mind before writing code today.',
    };

    const task: TaskItem = {
      id: 't001',
      kind: 'task',
      title: 'Ship atomic vault crypto engine',
      completed: false,
      priority: 'p1',
      project: 'Picortex',
      dueDate: '2026-12-08',
      dueTime: '18:00',
      tags: ['security'],
      createdAt: '2026-12-08T08:00:00.000Z',
      updatedAt: '2026-12-08T08:05:00.000Z',
      notes: 'Verify PBKDF2 and GCM authentication tags.',
      subtasks: [
        { id: 's1', title: 'Write markdownCodec.ts', completed: true },
        { id: 's2', title: 'Run Vitest suite', completed: false },
      ],
    };

    const event: CalendarEvent = {
      id: 'e001',
      kind: 'event',
      title: 'Deep Work: Knowledge Graph',
      date: '2026-12-08',
      startTime: '10:00',
      endTime: '11:30',
      allDay: false,
      tags: ['focus'],
      createdAt: '2026-12-08T08:30:00.000Z',
      updatedAt: '2026-12-08T08:30:00.000Z',
      notes: 'Force-directed graph layout.',
    };

    expect(await unsealVaultItem(await sealVaultItem(journal, key), key)).toEqual(journal);
    expect(await unsealVaultItem(await sealVaultItem(task, key), key)).toEqual(task);
    expect(await unsealVaultItem(await sealVaultItem(event, key), key)).toEqual(event);
  });

  it('seals and unseals seed vault items cleanly', async () => {
    const salt = generateSaltBase64();
    const key = await deriveAesKey('starter-vault-key', salt);
    const items = createSeedVaultItems(new Date('2026-12-08T09:00:00.000Z'));

    for (const item of items) {
      const envelope = await sealVaultItem(item, key);
      const restored = await unsealVaultItem(envelope, key);
      expect(restored).toEqual(item);
    }
  });

  it('rejects decryption with a wrong passphrase or tampered file path', async () => {
    const salt = generateSaltBase64();
    const rightKey = await deriveAesKey('right-passphrase', salt);
    const wrongKey = await deriveAesKey('wrong-passphrase', salt);

    const note: NoteItem = {
      id: 'n002',
      kind: 'note',
      title: 'Secret Note',
      notebook: 'Personal',
      tags: [],
      pinned: false,
      createdAt: '2026-12-08T09:00:00.000Z',
      updatedAt: '2026-12-08T09:00:00.000Z',
      content: 'Top secret text',
    };

    const envelope = await sealVaultItem(note, rightKey);

    await expect(unsealVaultItem(envelope, wrongKey)).rejects.toThrow();
    await expect(
      unsealVaultItem({ ...envelope, path: 'notes/note_tampered.md.enc.json' }, rightKey),
    ).rejects.toThrow();
  });

  it('supports dual-slot vault creation, passphrase unlock, and recovery key reset', async () => {
    const { metadata, masterKey, recoveryKey } = await createDualSlotVault('initial-passphrase-99');

    const note: NoteItem = {
      id: 'rec_note',
      kind: 'note',
      title: 'Recovery Test',
      notebook: 'Personal',
      tags: [],
      pinned: false,
      createdAt: '2026-12-10T06:00:00.000Z',
      updatedAt: '2026-12-10T06:00:00.000Z',
      content: 'Survives passphrase reset without re-encryption.',
    };

    const envelope = await sealVaultItem(note, masterKey);

    const unlockedKey = await unlockVaultWithPassphrase(metadata, 'initial-passphrase-99');
    expect(await unsealVaultItem(envelope, unlockedKey)).toEqual(note);

    const { updatedMetadata, masterKey: recoveredKey } = await recoverVaultAndResetPassphrase(
      metadata,
      recoveryKey,
      'brand-new-passphrase-42',
    );
    expect(await unsealVaultItem(envelope, recoveredKey)).toEqual(note);

    await expect(
      unlockVaultWithPassphrase(updatedMetadata, 'initial-passphrase-99'),
    ).rejects.toThrow();
    const reUnlocked = await unlockVaultWithPassphrase(updatedMetadata, 'brand-new-passphrase-42');
    expect(await unsealVaultItem(envelope, reUnlocked)).toEqual(note);
  });

  it('generates a valid offline PDF recovery kit containing the recovery key', () => {
    const pdfBytes = buildRecoveryKitPdfBytes({
      vaultId: '12345678-abcd-ef00-1234-567890abcdef',
      createdAt: '2026-12-10T06:00:00.000Z',
      recoveryKey: 'PCTX-ABCD-EFGH-JKLM-NPQR-STUV-WXYZ',
    });
    const text = new TextDecoder().decode(pdfBytes);
    expect(text.startsWith('%PDF-1.4')).toBe(true);
    expect(text).toContain('PCTX-ABCD-EFGH-JKLM-NPQR-STUV-WXYZ');
    expect(text.trim().endsWith('%%EOF')).toBe(true);
  });
});
