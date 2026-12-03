import { useState, useCallback } from 'react';
import {
  getAllItems,
  importBackupItems,
  type BackupImportMode,
} from '../db/operations';
import type { ColumnKey } from '../db/types';
import type { DiscogsCredentials } from '../services/discogsApi';
import {
  BackupParseError,
  createBackupPayload,
  downloadBackupFile,
  parseBackupJson,
  type BackupErrorCode,
  type CollectionBackup,
} from '../utils/collectionBackup';

export type BackupStatus =
  | { type: 'exportSuccess'; count: number; includedCredentials: boolean }
  | {
      type: 'importSuccess';
      added: number;
      updated: number;
      skipped: number;
      importedCredentials: boolean;
    };

export type BackupError =
  | { code: BackupErrorCode }
  | { code: 'generic'; message: string };

export interface ConfirmBackupImportOptions {
  mode: BackupImportMode;
  includeCredentials: boolean;
}

interface UseCollectionBackupOptions {
  totalCount: number;
  visibleColumns: ColumnKey[];
  credentials: DiscogsCredentials | null;
  onImportComplete: () => void | Promise<void>;
  onImportCredentials: (consumerKey: string, consumerSecret: string) => void;
  onImportVisibleColumns: (columns: ColumnKey[]) => void;
}

export function useCollectionBackup({
  totalCount,
  visibleColumns,
  credentials,
  onImportComplete,
  onImportCredentials,
  onImportVisibleColumns,
}: UseCollectionBackupOptions) {
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [pendingImport, setPendingImport] = useState<CollectionBackup | null>(
    null,
  );
  const [isProcessing, setIsProcessing] = useState(false);
  const [status, setStatus] = useState<BackupStatus | null>(null);
  const [error, setError] = useState<BackupError | null>(null);

  const openExportModal = useCallback(() => {
    setStatus(null);
    setError(null);
    setIsExportModalOpen(true);
  }, []);

  const closeExportModal = useCallback(() => {
    setIsExportModalOpen(false);
  }, []);

  const exportCollection = useCallback(
    async (includeCredentials: boolean) => {
      setIsProcessing(true);
      setStatus(null);
      setError(null);

      try {
        const items = await getAllItems();
        const backup = createBackupPayload({
          items,
          visibleColumns,
          credentials,
          includeCredentials,
        });
        downloadBackupFile(backup);
        setStatus({
          type: 'exportSuccess',
          count: backup.items.length,
          includedCredentials: Boolean(backup.credentials),
        });
        setIsExportModalOpen(false);
      } catch (err) {
        setError({
          code: 'generic',
          message: err instanceof Error ? err.message : 'Unknown error',
        });
      } finally {
        setIsProcessing(false);
      }
    },
    [visibleColumns, credentials],
  );

  const executeImport = useCallback(
    async (
      backup: CollectionBackup,
      mode: BackupImportMode,
      includeCredentials: boolean,
    ) => {
      setIsProcessing(true);
      setStatus(null);
      setError(null);

      try {
        const stats =
          backup.items.length > 0 || mode === 'overwrite'
            ? await importBackupItems(backup.items, mode)
            : { added: 0, updated: 0, skipped: 0 };

        let importedCredentials = false;
        if (includeCredentials && backup.credentials) {
          onImportCredentials(
            backup.credentials.consumerKey,
            backup.credentials.consumerSecret,
          );
          importedCredentials = true;
        }

        if (
          backup.visibleColumns &&
          backup.visibleColumns.length > 0 &&
          (mode === 'overwrite' || totalCount === 0)
        ) {
          onImportVisibleColumns(backup.visibleColumns);
        }

        await onImportComplete();
        setPendingImport(null);
        setStatus({
          type: 'importSuccess',
          added: stats.added,
          updated: stats.updated,
          skipped: stats.skipped,
          importedCredentials,
        });
      } catch (err) {
        setError({
          code: 'generic',
          message: err instanceof Error ? err.message : 'Unknown error',
        });
      } finally {
        setIsProcessing(false);
      }
    },
    [totalCount, onImportComplete, onImportCredentials, onImportVisibleColumns],
  );

  const selectImportFile = useCallback(
    async (file: File) => {
      setStatus(null);
      setError(null);

      try {
        const text = await file.text();
        const backup = parseBackupJson(text);

        if (totalCount === 0 && !backup.credentials) {
          await executeImport(backup, 'merge', false);
          return;
        }

        setPendingImport(backup);
      } catch (err) {
        if (err instanceof BackupParseError) {
          setError({ code: err.code });
        } else {
          setError({
            code: 'generic',
            message: err instanceof Error ? err.message : 'Unknown error',
          });
        }
      }
    },
    [totalCount, executeImport],
  );

  const confirmImport = useCallback(
    async ({ mode, includeCredentials }: ConfirmBackupImportOptions) => {
      if (!pendingImport) return;
      await executeImport(pendingImport, mode, includeCredentials);
    },
    [pendingImport, executeImport],
  );

  const cancelImport = useCallback(() => {
    setPendingImport(null);
  }, []);

  const clearStatus = useCallback(() => {
    setStatus(null);
    setError(null);
  }, []);

  return {
    isExportModalOpen,
    pendingImport,
    isProcessing,
    status,
    error,
    openExportModal,
    closeExportModal,
    exportCollection,
    selectImportFile,
    confirmImport,
    cancelImport,
    clearStatus,
  };
}
