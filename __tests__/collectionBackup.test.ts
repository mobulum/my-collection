import {
  BACKUP_FORMAT,
  BACKUP_VERSION,
  BackupParseError,
  buildBackupFilename,
  createBackupPayload,
  parseBackupJson,
  serializeBackup,
} from '../src/utils/collectionBackup';
import type { CollectionItem } from '../src/db/types';

function makeItem(overrides: Partial<CollectionItem> = {}): CollectionItem {
  return {
    id: 1,
    catalogNumber: 'CAT-001',
    artist: 'Test Artist',
    title: 'Test Album',
    label: 'Test Label',
    format: 'LP, Album',
    rating: '5',
    released: '2020',
    releaseId: 12345,
    collectionFolder: 'Vinyl',
    dateAdded: '2025-01-01 00:00:00',
    mediaCondition: 'Mint (M)',
    sleeveCondition: 'Near Mint (NM or M-)',
    collectionNotes: 'Signed copy',
    purchasePrice: 49.99,
    ...overrides,
  };
}

describe('collectionBackup', () => {
  describe('createBackupPayload', () => {
    it('strips database ids and excludes credentials by default', () => {
      const payload = createBackupPayload({
        items: [makeItem({ id: 42 })],
        visibleColumns: ['artist', 'title'],
        credentials: { consumerKey: 'key', consumerSecret: 'secret' },
        includeCredentials: false,
        exportedAt: '2026-01-01T00:00:00.000Z',
      });

      expect(payload.format).toBe(BACKUP_FORMAT);
      expect(payload.version).toBe(BACKUP_VERSION);
      expect(payload.exportedAt).toBe('2026-01-01T00:00:00.000Z');
      expect(payload.items).toHaveLength(1);
      expect('id' in payload.items[0]).toBe(false);
      expect(payload.visibleColumns).toEqual(['artist', 'title']);
      expect(payload.credentials).toBeUndefined();
    });

    it('includes trimmed credentials when includeCredentials is true', () => {
      const payload = createBackupPayload({
        items: [makeItem()],
        credentials: { consumerKey: ' my-key ', consumerSecret: ' my-secret ' },
        includeCredentials: true,
      });

      expect(payload.credentials).toEqual({
        consumerKey: 'my-key',
        consumerSecret: 'my-secret',
      });
    });

    it('ignores blank credentials even when includeCredentials is true', () => {
      const payload = createBackupPayload({
        items: [makeItem()],
        credentials: { consumerKey: '   ', consumerSecret: '' },
        includeCredentials: true,
      });

      expect(payload.credentials).toBeUndefined();
    });
  });

  describe('parseBackupJson', () => {
    it('round-trips a valid serialized backup', () => {
      const original = createBackupPayload({
        items: [
          makeItem({
            genres: ['Rock'],
            styles: ['Prog Rock'],
            year: 1973,
            priceSuggestions: { 'Mint (M)': { currency: 'USD', value: 40 } },
            lastFetched: '2026-01-01T12:00:00.000Z',
          }),
        ],
        visibleColumns: ['artist', 'title', 'purchasePrice'],
        credentials: { consumerKey: 'key-1', consumerSecret: 'sec-1' },
        includeCredentials: true,
        exportedAt: '2026-01-02T00:00:00.000Z',
      });

      const parsed = parseBackupJson(serializeBackup(original));
      expect(parsed).toEqual(original);
    });

    it('throws invalidJson error for malformed JSON', () => {
      expect(() => parseBackupJson('{not valid json')).toThrow(BackupParseError);
      try {
        parseBackupJson('{not valid json');
      } catch (err) {
        expect(err).toBeInstanceOf(BackupParseError);
        expect((err as BackupParseError).code).toBe('invalidJson');
      }
    });

    it('throws invalidFormat error for wrong format marker', () => {
      const raw = JSON.stringify({
        format: 'other-app',
        version: 1,
        items: [{ releaseId: 1 }],
      });

      expect(() => parseBackupJson(raw)).toThrow(BackupParseError);
      try {
        parseBackupJson(raw);
      } catch (err) {
        expect((err as BackupParseError).code).toBe('invalidFormat');
      }
    });

    it('throws unsupportedVersion error for newer versions', () => {
      const raw = JSON.stringify({
        format: BACKUP_FORMAT,
        version: 99,
        items: [{ releaseId: 1 }],
      });

      try {
        parseBackupJson(raw);
        fail('Expected BackupParseError');
      } catch (err) {
        expect(err).toBeInstanceOf(BackupParseError);
        expect((err as BackupParseError).code).toBe('unsupportedVersion');
      }
    });

    it('throws invalidFormat error when an item lacks a valid releaseId', () => {
      const raw = JSON.stringify({
        format: BACKUP_FORMAT,
        version: 1,
        items: [{ artist: 'No Release ID' }],
      });

      try {
        parseBackupJson(raw);
        fail('Expected BackupParseError');
      } catch (err) {
        expect(err).toBeInstanceOf(BackupParseError);
        expect((err as BackupParseError).code).toBe('invalidFormat');
      }
    });

    it('throws noData error when items are empty and no credentials exist', () => {
      const raw = JSON.stringify({
        format: BACKUP_FORMAT,
        version: 1,
        items: [],
      });

      try {
        parseBackupJson(raw);
        fail('Expected BackupParseError');
      } catch (err) {
        expect(err).toBeInstanceOf(BackupParseError);
        expect((err as BackupParseError).code).toBe('noData');
      }
    });

    it('accepts credentials-only backups with empty items', () => {
      const raw = JSON.stringify({
        format: BACKUP_FORMAT,
        version: 1,
        items: [],
        credentials: { consumerKey: 'k', consumerSecret: 's' },
      });

      const parsed = parseBackupJson(raw);
      expect(parsed.items).toEqual([]);
      expect(parsed.credentials).toEqual({
        consumerKey: 'k',
        consumerSecret: 's',
      });
    });

    it('sanitizes invalid column names and invalid conditions', () => {
      const raw = JSON.stringify({
        format: BACKUP_FORMAT,
        version: 1,
        visibleColumns: ['artist', 'unknownColumn', 'title'],
        items: [
          {
            releaseId: 10,
            artist: 'Artist',
            title: 'Title',
            dateAdded: '2025-01-01',
            mediaCondition: 'Invalid Condition',
            sleeveCondition: 'Also Invalid',
            purchasePrice: -5,
          },
        ],
      });

      const parsed = parseBackupJson(raw);
      expect(parsed.visibleColumns).toEqual(['artist', 'title']);
      expect(parsed.items[0].mediaCondition).toBe('');
      expect(parsed.items[0].sleeveCondition).toBe('');
      expect(parsed.items[0].purchasePrice).toBeNull();
    });
  });

  describe('buildBackupFilename', () => {
    it('formats date as YYYY-MM-DD in backup filename', () => {
      const date = new Date(2026, 2, 9); // 2026-03-09 local time
      expect(buildBackupFilename(date)).toBe('my-collection-backup-2026-03-09.json');
    });
  });
});
