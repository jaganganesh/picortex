export type VaultItemKind = 'journal' | 'note' | 'task' | 'event';

export type TaskPriority = 'p1' | 'p2' | 'p3' | 'p4';

export interface SubtaskItem {
  id: string;
  title: string;
  completed: boolean;
}

export interface BaseVaultItem {
  id: string;
  kind: VaultItemKind;
  title: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface JournalEntry extends BaseVaultItem {
  kind: 'journal';
  /** ISO calendar date YYYY-MM-DD (also acts as deterministic filename) */
  date: string;
  mood?: string;
  content: string;
  wordCount: number;
}

export interface NoteItem extends BaseVaultItem {
  kind: 'note';
  notebook: string;
  content: string;
  pinned?: boolean;
}

export interface TaskItem extends BaseVaultItem {
  kind: 'task';
  completed: boolean;
  priority: TaskPriority;
  project: string;
  dueDate?: string;
  dueTime?: string;
  recurrence?: string;
  subtasks: SubtaskItem[];
  notes: string;
}

export interface CalendarEvent extends BaseVaultItem {
  kind: 'event';
  /** YYYY-MM-DD */
  date: string;
  /** HH:mm (24h) */
  startTime?: string;
  /** HH:mm (24h) */
  endTime?: string;
  allDay: boolean;
  location?: string;
  color?: string;
  notes: string;
}

export type VaultItem = JournalEntry | NoteItem | TaskItem | CalendarEvent;

export interface EncryptedEnvelope {
  version: 1;
  algorithm: 'AES-256-GCM';
  kdf: 'PBKDF2-SHA256';
  id: string;
  kind: VaultItemKind;
  /** Deterministic relative vault path, e.g. "notes/note_abc123.md.enc.json" */
  path: string;
  updatedAt: string;
  /** Base64 12-byte random IV */
  iv: string;
  /** Base64 ciphertext + GCM auth tag */
  ciphertext: string;
}

export interface DecryptedVaultState {
  journals: JournalEntry[];
  notes: NoteItem[];
  tasks: TaskItem[];
  events: CalendarEvent[];
}

export interface WrappedKeySlot {
  salt: string;
  iv: string;
  wrappedKey: string;
}

export interface VaultMetadata {
  version: 1;
  vaultId: string;
  createdAt: string;
  updatedAt: string;
  /** Slot 1: Master Vault Key wrapped with user's passphrase */
  passphraseSlot: WrappedKeySlot;
  /** Slot 2: Master Vault Key wrapped with the offline Recovery Key */
  recoverySlot: WrappedKeySlot;
}
