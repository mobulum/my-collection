import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';

interface ExportBackupModalProps {
  totalCount: number;
  hasCredentials: boolean;
  isProcessing: boolean;
  onConfirm: (includeCredentials: boolean) => void;
  onClose: () => void;
}

export function ExportBackupModal({
  totalCount,
  hasCredentials,
  isProcessing,
  onConfirm,
  onClose,
}: ExportBackupModalProps) {
  const { t } = useTranslation();
  const [includeCredentials, setIncludeCredentials] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isProcessing) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isProcessing, onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-backup-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isProcessing) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-md rounded-lg bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-xl p-6 space-y-4">
        <h2
          id="export-backup-title"
          className="text-lg font-semibold text-gray-900 dark:text-white"
        >
          {t('backup.exportModalTitle')}
        </h2>

        <p className="text-sm text-gray-600 dark:text-gray-300">
          {t('backup.exportSummary', { count: totalCount })}
        </p>

        <div className="space-y-2">
          <label
            className={`flex items-start gap-2.5 text-sm ${
              hasCredentials
                ? 'text-gray-800 dark:text-gray-200 cursor-pointer'
                : 'text-gray-400 dark:text-gray-500 cursor-not-allowed'
            }`}
          >
            <input
              type="checkbox"
              checked={hasCredentials && includeCredentials}
              disabled={!hasCredentials || isProcessing}
              onChange={(e) => setIncludeCredentials(e.target.checked)}
              className="mt-0.5 rounded border-gray-300 dark:border-gray-600"
              data-testid="export-include-credentials"
            />
            <span>{t('backup.includeCredentialsLabel')}</span>
          </label>

          {!hasCredentials && (
            <p className="text-xs text-gray-500 dark:text-gray-400 pl-6">
              {t('backup.noCredentialsSaved')}
            </p>
          )}

          {hasCredentials && includeCredentials && (
            <div className="rounded-md bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-700 p-3 text-xs text-amber-800 dark:text-amber-200">
              {t('backup.includeCredentialsWarning')}
            </div>
          )}
        </div>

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
            onClick={() => onConfirm(hasCredentials && includeCredentials)}
            disabled={isProcessing}
            data-testid="confirm-export-backup"
            className="px-4 py-1.5 text-sm rounded bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer font-medium"
          >
            {isProcessing ? t('backup.exporting') : t('backup.confirmExport')}
          </button>
        </div>
      </div>
    </div>
  );
}
