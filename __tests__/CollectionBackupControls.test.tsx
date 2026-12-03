import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import i18n from '../src/i18n';
import { CollectionBackupControls } from '../src/components/CollectionBackup/CollectionBackupControls';
import { db } from '../src/db/database';
import { addItems, getAllItems } from '../src/db/operations';
import {
  BACKUP_FORMAT,
  BACKUP_VERSION,
} from '../src/utils/collectionBackup';
import type { CollectionItem } from '../src/db/types';

function makeItem(overrides: Partial<Omit<CollectionItem, 'id'>> = {}): Omit<CollectionItem, 'id'> {
  return {
    catalogNumber: '123',
    artist: 'Test Artist',
    title: 'Test Album',
    label: 'Test Label',
    format: 'CD, Album',
    rating: '',
    released: '2020',
    releaseId: 1001,
    collectionFolder: 'Uncategorized',
    dateAdded: '2025-01-01 00:00:00',
    mediaCondition: 'Mint (M)',
    sleeveCondition: 'Mint (M)',
    collectionNotes: '',
    purchasePrice: 19.99,
    ...overrides,
  };
}

function createBackupFile(content: string, name = 'backup.json'): File {
  const file = new File([content], name, { type: 'application/json' });
  if (typeof file.text !== 'function') {
    Object.defineProperty(file, 'text', {
      value: () => Promise.resolve(content),
    });
  }
  return file;
}

function renderControls({
  totalCount = 0,
  credentials = null as { consumerKey: string; consumerSecret: string } | null,
  onImportComplete = jest.fn().mockResolvedValue(undefined),
  onImportCredentials = jest.fn(),
  onImportVisibleColumns = jest.fn(),
} = {}) {
  const view = render(
    <I18nextProvider i18n={i18n}>
      <CollectionBackupControls
        totalCount={totalCount}
        visibleColumns={['artist', 'title']}
        credentials={credentials}
        onImportComplete={onImportComplete}
        onImportCredentials={onImportCredentials}
        onImportVisibleColumns={onImportVisibleColumns}
      />
    </I18nextProvider>,
  );
  return {
    ...view,
    onImportComplete,
    onImportCredentials,
    onImportVisibleColumns,
  };
}

describe('CollectionBackupControls', () => {
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  beforeAll(async () => {
    await i18n.changeLanguage('en');
  });

  beforeEach(async () => {
    await db.collection.clear();
    URL.createObjectURL = jest.fn(() => 'blob:mock-url');
    URL.revokeObjectURL = jest.fn();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
  });

  it('opens export modal with credentials checkbox disabled when no credentials exist', async () => {
    await addItems([makeItem()]);
    renderControls({ totalCount: 1, credentials: null });

    fireEvent.click(screen.getByTestId('export-backup-button'));

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    const checkbox = screen.getByTestId('export-include-credentials');
    expect(checkbox).toBeDisabled();
    expect(checkbox).not.toBeChecked();

    const clickSpy = jest
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});

    fireEvent.click(screen.getByTestId('confirm-export-backup'));

    await waitFor(() => {
      expect(clickSpy).toHaveBeenCalledTimes(1);
    });
    expect(screen.getByRole('status')).toHaveTextContent('Backup exported: 1 items.');
  });

  it('shows warning when including credentials in export', async () => {
    await addItems([makeItem()]);
    renderControls({
      totalCount: 1,
      credentials: { consumerKey: 'k1', consumerSecret: 's1' },
    });

    fireEvent.click(screen.getByTestId('export-backup-button'));

    const checkbox = screen.getByTestId('export-include-credentials');
    expect(checkbox).toBeEnabled();
    expect(checkbox).not.toBeChecked();

    fireEvent.click(checkbox);
    expect(checkbox).toBeChecked();
    expect(screen.getByText(/plain text/i)).toBeInTheDocument();

    jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    fireEvent.click(screen.getByTestId('confirm-export-backup'));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(
        'Backup exported: 1 items (with Discogs credentials).',
      );
    });
  });

  it('imports immediately without modal when library is empty and backup has no credentials', async () => {
    const { onImportComplete } = renderControls({ totalCount: 0 });
    const backupJson = JSON.stringify({
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      exportedAt: '2026-01-01T00:00:00.000Z',
      items: [makeItem({ releaseId: 500 })],
    });

    const input = screen.getByTestId('backup-file-input');
    fireEvent.change(input, {
      target: { files: [createBackupFile(backupJson)] },
    });

    await waitFor(() => {
      expect(onImportComplete).toHaveBeenCalledTimes(1);
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const items = await getAllItems();
    expect(items).toHaveLength(1);
    expect(items[0].releaseId).toBe(500);
  });

  it('prompts merge vs overwrite when importing into non-empty library', async () => {
    await addItems([makeItem({ releaseId: 1, artist: 'Original' })]);
    const { onImportComplete } = renderControls({ totalCount: 1 });

    const backupJson = JSON.stringify({
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      exportedAt: '2026-01-01T00:00:00.000Z',
      items: [makeItem({ releaseId: 2, artist: 'Backup Artist' })],
    });

    fireEvent.change(screen.getByTestId('backup-file-input'), {
      target: { files: [createBackupFile(backupJson)] },
    });

    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });

    expect(screen.getByTestId('import-mode-merge')).toBeChecked();
    expect(screen.getByTestId('import-mode-overwrite')).not.toBeChecked();

    fireEvent.click(screen.getByTestId('import-mode-overwrite'));
    fireEvent.click(screen.getByTestId('confirm-import-backup'));

    await waitFor(() => {
      expect(onImportComplete).toHaveBeenCalledTimes(1);
    });

    const items = await getAllItems();
    expect(items).toHaveLength(1);
    expect(items[0].releaseId).toBe(2);
    expect(items[0].artist).toBe('Backup Artist');
  });

  it('prompts whether to import credentials based on existing credentials', async () => {
    const backupJson = JSON.stringify({
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      exportedAt: '2026-01-01T00:00:00.000Z',
      items: [makeItem({ releaseId: 2 })],
      credentials: { consumerKey: 'new-key', consumerSecret: 'new-secret' },
    });

    // When target browser has existing credentials, checkbox defaults to unchecked
    const { onImportCredentials } = renderControls({
      totalCount: 1,
      credentials: { consumerKey: 'old-key', consumerSecret: 'old-secret' },
    });

    fireEvent.change(screen.getByTestId('backup-file-input'), {
      target: { files: [createBackupFile(backupJson)] },
    });

    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });

    const credCheckbox = screen.getByTestId('import-include-credentials');
    expect(credCheckbox).not.toBeChecked();

    fireEvent.click(credCheckbox);
    expect(credCheckbox).toBeChecked();
    expect(screen.getByText(/overwrite the Discogs credentials/i)).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('confirm-import-backup'));

    await waitFor(() => {
      expect(onImportCredentials).toHaveBeenCalledWith('new-key', 'new-secret');
    });
  });

  it('shows error alert when importing invalid backup file', async () => {
    renderControls({ totalCount: 0 });

    fireEvent.change(screen.getByTestId('backup-file-input'), {
      target: { files: [createBackupFile('not json')] },
    });

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Backup error: invalid JSON file.',
      );
    });
  });
});
