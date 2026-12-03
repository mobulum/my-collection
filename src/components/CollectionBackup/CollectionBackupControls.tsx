import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { ColumnKey } from '../../db/types';
import {
  useCollectionBackup,
  type BackupError,
  type BackupStatus,
} from '../../hooks/useCollectionBackup';
import type { DiscogsCredentials } from '../../services/discogsApi';
import { ExportBackupModal } from './ExportBackupModal';
import { ImportBackupModal } from './ImportBackupModal';

interface CollectionBackupControlsProps {
  totalCount: number;
  visibleColumns: ColumnKey[];
  credentials: DiscogsCredentials | null;
  onImportComplete: () => void | Promise<void>;
  onImportCredentials: (consumerKey: string, consumerSecret: string) => void;
  onImportVisibleColumns: (columns: ColumnKey[]) => void;
}

export function CollectionBackupControls({
  totalCount,
  visibleColumns,
  credentials,
  onImportComplete,
  onImportCredentials,
  onImportVisibleColumns,
}: CollectionBackupControlsProps) {
  const { t } = useTranslation();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const {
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
  } = useCollectionBackup({
    totalCount,
    visibleColumns,
    credentials,
    onImportComplete,
    onImportCredentials,
    onImportVisibleColumns,
  });

  const hasCredentials = Boolean(credentials);

  const handleImportClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await selectImportFile(file);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const formatStatusMessage = (currentStatus: BackupStatus): string => {
    if (currentStatus.type === 'exportSuccess') {
      return currentStatus.includedCredentials
        ? t('backup.exportSuccessWithCredentials', {
            count: currentStatus.count,
          })
        : t('backup.exportSuccess', { count: currentStatus.count });
    }
    return currentStatus.importedCredentials
      ? t('backup.importSuccessWithCredentials', {
          added: currentStatus.added,
          updated: currentStatus.updated,
          skipped: currentStatus.skipped,
        })
      : t('backup.importSuccess', {
          added: currentStatus.added,
          updated: currentStatus.updated,
          skipped: currentStatus.skipped,
        });
  };

  const formatErrorMessage = (currentError: BackupError): string => {
    switch (currentError.code) {
      case 'invalidJson':
        return t('backup.errorInvalidJson');
      case 'invalidFormat':
        return t('backup.errorInvalidFormat');
      case 'unsupportedVersion':
        return t('backup.errorUnsupportedVersion');
      case 'noData':
        return t('backup.errorNoData');
      case 'generic':
        return t('backup.errorGeneric', { message: currentError.message });
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        onChange={handleFileChange}
        className="hidden"
        data-testid="backup-file-input"
      />

      <button
        type="button"
        onClick={openExportModal}
        disabled={isProcessing || (totalCount === 0 && !hasCredentials)}
        data-testid="export-backup-button"
        className="px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
      >
        {t('backup.exportButton')}
      </button>

      <button
        type="button"
        onClick={handleImportClick}
        disabled={isProcessing}
        data-testid="import-backup-button"
        className="px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
      >
        {t('backup.importButton')}
      </button>

      {status && (
        <span
          className="text-sm text-green-600 dark:text-green-400 cursor-pointer"
          onClick={clearStatus}
          role="status"
        >
          {formatStatusMessage(status)}
        </span>
      )}

      {error && (
        <span
          className="text-sm text-red-600 dark:text-red-400 cursor-pointer"
          onClick={clearStatus}
          role="alert"
        >
          {formatErrorMessage(error)}
        </span>
      )}

      {isExportModalOpen && (
        <ExportBackupModal
          totalCount={totalCount}
          hasCredentials={hasCredentials}
          isProcessing={isProcessing}
          onConfirm={exportCollection}
          onClose={closeExportModal}
        />
      )}

      {pendingImport && (
        <ImportBackupModal
          backup={pendingImport}
          existingItemCount={totalCount}
          hasExistingCredentials={hasCredentials}
          isProcessing={isProcessing}
          onConfirm={confirmImport}
          onClose={cancelImport}
        />
      )}
    </div>
  );
}
