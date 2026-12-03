import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import type { BackupImportMode } from '../../db/operations';
import type { ConfirmBackupImportOptions } from '../../hooks/useCollectionBackup';
import type { CollectionBackup } from '../../utils/collectionBackup';
import { formatDate } from '../../utils/formatters';

interface ImportBackupModalProps {
  backup: CollectionBackup;
  existingItemCount: number;
  hasExistingCredentials: boolean;
  isProcessing: boolean;
  onConfirm: (options: ConfirmBackupImportOptions) => void;
  onClose: () => void;
}

export function ImportBackupModal({
  backup,
  existingItemCount,
  hasExistingCredentials,
  isProcessing,
  onConfirm,
  onClose,
}: ImportBackupModalProps) {
  const { t, i18n } = useTranslation();
  const [mode, setMode] = useState<BackupImportMode>('merge');
  const [includeCredentials, setIncludeCredentials] = useState(
    () => Boolean(backup.credentials) && !hasExistingCredentials,
  );

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isProcessing) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isProcessing, onClose]);

  const hasBackupCredentials = Boolean(backup.credentials);
  const formattedDate = formatDate(backup.exportedAt, i18n.language);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-backup-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isProcessing) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-lg rounded-lg bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-xl p-6 space-y-4">
        <h2
          id="import-backup-title"
          className="text-lg font-semibold text-gray-900 dark:text-white"
        >
          {t('backup.importModalTitle')}
        </h2>

        <p className="text-sm text-gray-600 dark:text-gray-300">
          {t('backup.importSummary', {
            count: backup.items.length,
            date: formattedDate || backup.exportedAt,
          })}
        </p>

        {existingItemCount > 0 && (
          <div className="space-y-2">
            <p className="text-sm font-medium text-gray-800 dark:text-gray-200">
              {t('backup.importModeLabel', { count: existingItemCount })}
            </p>

            <label className="flex items-start gap-2.5 p-3 rounded-md border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50 cursor-pointer">
              <input
                type="radio"
                name="backup-import-mode"
                value="merge"
                checked={mode === 'merge'}
                disabled={isProcessing}
                onChange={() => setMode('merge')}
                className="mt-0.5"
                data-testid="import-mode-merge"
              />
              <div>
                <div className="text-sm font-medium text-gray-900 dark:text-gray-100">
                  {t('backup.modeMergeTitle')}
                </div>
                <div className="text-xs text-gray-500 dark:text-gray-400">
                  {t('backup.modeMergeDesc')}
                </div>
              </div>
            </label>

            <label className="flex items-start gap-2.5 p-3 rounded-md border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50 cursor-pointer">
              <input
                type="radio"
                name="backup-import-mode"
                value="overwrite"
                checked={mode === 'overwrite'}
                disabled={isProcessing}
                onChange={() => setMode('overwrite')}
                className="mt-0.5"
                data-testid="import-mode-overwrite"
              />
              <div>
                <div className="text-sm font-medium text-red-700 dark:text-red-400">
                  {t('backup.modeOverwriteTitle')}
                </div>
                <div className="text-xs text-gray-500 dark:text-gray-400">
                  {t('backup.modeOverwriteDesc', { count: existingItemCount })}
                </div>
              </div>
            </label>
          </div>
        )}

        {hasBackupCredentials && (
          <div className="space-y-2 pt-1">
            <label className="flex items-start gap-2.5 text-sm text-gray-800 dark:text-gray-200 cursor-pointer">
              <input
                type="checkbox"
                checked={includeCredentials}
                disabled={isProcessing}
                onChange={(e) => setIncludeCredentials(e.target.checked)}
                className="mt-0.5 rounded border-gray-300 dark:border-gray-600"
                data-testid="import-include-credentials"
              />
              <span>{t('backup.importCredentialsLabel')}</span>
            </label>

            {includeCredentials && hasExistingCredentials && (
              <div className="rounded-md bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-700 p-3 text-xs text-amber-800 dark:text-amber-200">
                {t('backup.importCredentialsReplaceWarning')}
              </div>
            )}

            {includeCredentials && !hasExistingCredentials && (
              <p className="text-xs text-gray-500 dark:text-gray-400 pl-6">
                {t('backup.importCredentialsInfo')}
              </p>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isProcessing}
            className="px-3 py-1.5 text-sm rounded border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-50 cursor-pointer"
          >
            {t('backup.cancel')}
          </button>
          <button
            type="button"
            onClick={() =>
              onConfirm({
                mode: existingItemCount > 0 ? mode : 'merge',
                includeCredentials: hasBackupCredentials && includeCredentials,
              })
            }
            disabled={isProcessing}
            data-testid="confirm-import-backup"
            className={`px-4 py-1.5 text-sm rounded text-white disabled:opacity-50 cursor-pointer font-medium ${
              existingItemCount > 0 && mode === 'overwrite'
                ? 'bg-red-600 hover:bg-red-700'
                : 'bg-blue-600 hover:bg-blue-700'
            }`}
          >
            {isProcessing ? t('backup.importing') : t('backup.confirmImport')}
          </button>
        </div>
      </div>
    </div>
  );
}
