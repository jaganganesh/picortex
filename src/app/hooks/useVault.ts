import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getAtomicItemPath } from '../../shared/lib/markdownCodec';
import { sealVaultItem, unsealVaultItem } from '../../shared/lib/storage';
import type {
  CalendarEvent,
  DecryptedVaultState,
  EncryptedEnvelope,
  JournalEntry,
  NoteItem,
  TaskItem,
  VaultItem,
} from '../../shared/types/vault';

export type VaultSaveStatus = 'idle' | 'saving' | 'saved' | 'error';

export interface UseVaultReturn {
  vault: DecryptedVaultState;
  envelopesByPath: Record<string, EncryptedEnvelope>;
  saveStatus: VaultSaveStatus;
  lastSavedAt: string | null;
  upsertItem: (item: VaultItem) => void;
  deleteItem: (item: Pick<VaultItem, 'id' | 'kind'> & { date?: string }) => Promise<void>;
  flushPendingWrites: () => Promise<void>;
}

const DEBOUNCE_MS = 320;

export function useVault(params: {
  masterKey: CryptoKey;
  initialEnvelopes: EncryptedEnvelope[];
}): UseVaultReturn {
  const { masterKey, initialEnvelopes } = params;

  const [vault, setVault] = useState<DecryptedVaultState>({
    journals: [],
    notes: [],
    tasks: [],
    events: [],
  });
  const [envelopesByPath, setEnvelopesByPath] = useState<Record<string, EncryptedEnvelope>>(() => {
    const map: Record<string, EncryptedEnvelope> = {};
    for (const env of initialEnvelopes) {
      map[env.path] = env;
    }
    return map;
  });
  const [saveStatus, setSaveStatus] = useState<VaultSaveStatus>('idle');
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);

  const pendingItemsRef = useRef(new Map<string, VaultItem>());
  const timersRef = useRef(new Map<string, number>());

  useEffect(() => {
    let active = true;
    (async () => {
      const settled = await Promise.allSettled(
        initialEnvelopes.map((env) => unsealVaultItem(env, masterKey)),
      );
      if (!active) return;

      const items: VaultItem[] = [];
      for (const result of settled) {
        if (result.status === 'fulfilled') {
          items.push(result.value);
        } else {
          console.warn(
            'Skipped envelope that could not be decrypted with current key:',
            result.reason,
          );
        }
      }

      setVault({
        journals: items
          .filter((i): i is JournalEntry => i.kind === 'journal')
          .sort((a, b) => b.date.localeCompare(a.date)),
        notes: items
          .filter((i): i is NoteItem => i.kind === 'note')
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
        tasks: items
          .filter((i): i is TaskItem => i.kind === 'task')
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
        events: items
          .filter((i): i is CalendarEvent => i.kind === 'event')
          .sort((a, b) => a.date.localeCompare(b.date)),
      });
    })();
    return () => {
      active = false;
    };
  }, [initialEnvelopes, masterKey]);

  const persistItemNow = useCallback(
    async (item: VaultItem) => {
      try {
        setSaveStatus('saving');
        const envelope = await sealVaultItem(item, masterKey);
        if (window.picortex) {
          await window.picortex.saveEnvelope(envelope);
        }
        setEnvelopesByPath((prev) => ({ ...prev, [envelope.path]: envelope }));
        setSaveStatus('saved');
        setLastSavedAt(new Date().toISOString());
      } catch {
        setSaveStatus('error');
      }
    },
    [masterKey],
  );

  const upsertItem = useCallback(
    (item: VaultItem) => {
      const stamped: VaultItem = {
        ...item,
        updatedAt: new Date().toISOString(),
      };

      setVault((prev) => {
        if (stamped.kind === 'journal') {
          const rest = prev.journals.filter((j) => j.id !== stamped.id);
          return {
            ...prev,
            journals: [stamped, ...rest].sort((a, b) => b.date.localeCompare(a.date)),
          };
        }
        if (stamped.kind === 'note') {
          const rest = prev.notes.filter((n) => n.id !== stamped.id);
          return {
            ...prev,
            notes: [stamped, ...rest].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
          };
        }
        if (stamped.kind === 'task') {
          const rest = prev.tasks.filter((t) => t.id !== stamped.id);
          return {
            ...prev,
            tasks: [stamped, ...rest].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
          };
        }
        const rest = prev.events.filter((e) => e.id !== stamped.id);
        return {
          ...prev,
          events: [stamped, ...rest].sort((a, b) => a.date.localeCompare(b.date)),
        };
      });

      const atomicPath = getAtomicItemPath(stamped);
      pendingItemsRef.current.set(atomicPath, stamped);

      const existingTimer = timersRef.current.get(atomicPath);
      if (existingTimer !== undefined) {
        window.clearTimeout(existingTimer);
      }

      const timerId = window.setTimeout(() => {
        timersRef.current.delete(atomicPath);
        const latest = pendingItemsRef.current.get(atomicPath);
        if (latest) {
          pendingItemsRef.current.delete(atomicPath);
          void persistItemNow(latest);
        }
      }, DEBOUNCE_MS);

      timersRef.current.set(atomicPath, timerId);
    },
    [persistItemNow],
  );

  const deleteItem = useCallback(
    async (item: Pick<VaultItem, 'id' | 'kind'> & { date?: string }) => {
      const atomicPath = getAtomicItemPath(item);

      const existingTimer = timersRef.current.get(atomicPath);
      if (existingTimer !== undefined) {
        window.clearTimeout(existingTimer);
        timersRef.current.delete(atomicPath);
      }
      pendingItemsRef.current.delete(atomicPath);

      setVault((prev) => ({
        journals:
          item.kind === 'journal' ? prev.journals.filter((j) => j.id !== item.id) : prev.journals,
        notes: item.kind === 'note' ? prev.notes.filter((n) => n.id !== item.id) : prev.notes,
        tasks: item.kind === 'task' ? prev.tasks.filter((t) => t.id !== item.id) : prev.tasks,
        events: item.kind === 'event' ? prev.events.filter((e) => e.id !== item.id) : prev.events,
      }));

      setEnvelopesByPath((prev) => {
        const next = { ...prev };
        delete next[atomicPath];
        return next;
      });

      if (window.picortex) {
        await window.picortex.deleteEnvelope(atomicPath);
      }
      setSaveStatus('saved');
      setLastSavedAt(new Date().toISOString());
    },
    [],
  );

  const flushPendingWrites = useCallback(async () => {
    for (const timerId of timersRef.current.values()) {
      window.clearTimeout(timerId);
    }
    timersRef.current.clear();

    const entries = Array.from(pendingItemsRef.current.values());
    pendingItemsRef.current.clear();

    if (entries.length > 0) {
      await Promise.all(entries.map((entry) => persistItemNow(entry)));
    }
  }, [persistItemNow]);

  useEffect(() => {
    return () => {
      for (const timerId of timersRef.current.values()) {
        window.clearTimeout(timerId);
      }
    };
  }, []);

  return useMemo(
    () => ({
      vault,
      envelopesByPath,
      saveStatus,
      lastSavedAt,
      upsertItem,
      deleteItem,
      flushPendingWrites,
    }),
    [vault, envelopesByPath, saveStatus, lastSavedAt, upsertItem, deleteItem, flushPendingWrites],
  );
}
