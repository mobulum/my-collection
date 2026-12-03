import { CollectionDatabase } from '../src/db/database';
import {
  addItems,
  importBackupItems,
  updatePurchasePrice,
  updateReleaseMetadata,
  getAllItems,
  getItemCount,
  getUniqueReleaseIds,
  getUnfetchedReleaseIds,
  clearAll,
} from '../src/db/operations';
import type { CollectionItem } from '../src/db/types';
import type { ReleaseMetadata } from '../src/db/operations';

// Use a fresh database for each test
let testDb: CollectionDatabase;

function makeItem(overrides: Partial<Omit<CollectionItem, 'id'>> = {}): Omit<CollectionItem, 'id'> {
  return {
    catalogNumber: '123',
    artist: 'Test Artist',
    title: 'Test Title',
    label: 'Test Label',
    format: 'CD, Album',
    rating: '',
    released: '2020',
    releaseId: 12345,
    collectionFolder: 'Uncategorized',
    dateAdded: '2025-01-01 00:00:00',
    mediaCondition: 'Mint (M)',
    sleeveCondition: 'Mint (M)',
    collectionNotes: '',
    purchasePrice: null,
    ...overrides,
  };
}

beforeEach(async () => {
  // Reset the database before each test
  testDb = new CollectionDatabase();
  await testDb.collection.clear();
});

afterEach(async () => {
  await testDb.collection.clear();
});

describe('database operations', () => {
  describe('addItems', () => {
    it('adds new items to the database', async () => {
      const items = [
        makeItem({ artist: 'Metallica', releaseId: 1, dateAdded: '2025-01-01 00:00:00' }),
        makeItem({ artist: 'Iron Maiden', releaseId: 2, dateAdded: '2025-01-02 00:00:00' }),
      ];

      const result = await addItems(items);

      expect(result.added).toBe(2);
      expect(result.skipped).toBe(0);

      const count = await getItemCount();
      expect(count).toBe(2);
    });

    it('skips duplicate items based on releaseId + dateAdded', async () => {
      const item = makeItem({ releaseId: 100, dateAdded: '2025-03-01 10:00:00' });

      await addItems([item]);
      const result = await addItems([item]);

      expect(result.added).toBe(0);
      expect(result.skipped).toBe(1);

      const count = await getItemCount();
      expect(count).toBe(1);
    });

    it('allows same releaseId with different dateAdded', async () => {
      const item1 = makeItem({ releaseId: 100, dateAdded: '2025-01-01 00:00:00' });
      const item2 = makeItem({ releaseId: 100, dateAdded: '2025-02-01 00:00:00' });

      const result1 = await addItems([item1]);
      const result2 = await addItems([item2]);

      expect(result1.added).toBe(1);
      expect(result2.added).toBe(1);

      const count = await getItemCount();
      expect(count).toBe(2);
    });

    it('handles mix of new and existing items', async () => {
      const existing = makeItem({ releaseId: 1, dateAdded: '2025-01-01 00:00:00' });
      const newItem = makeItem({ releaseId: 2, dateAdded: '2025-02-01 00:00:00' });

      await addItems([existing]);
      const result = await addItems([existing, newItem]);

      expect(result.added).toBe(1);
      expect(result.skipped).toBe(1);
    });
  });

  describe('updatePurchasePrice', () => {
    it('updates purchase price for an item', async () => {
      await addItems([makeItem({ releaseId: 1, dateAdded: '2025-01-01 00:00:00' })]);
      const items = await getAllItems();
      const id = items[0].id!;

      await updatePurchasePrice(id, 29.99);

      const updated = await getAllItems();
      expect(updated[0].purchasePrice).toBe(29.99);
    });

    it('sets purchase price to null', async () => {
      await addItems([makeItem({ releaseId: 1, dateAdded: '2025-01-01 00:00:00', purchasePrice: 10 })]);
      const items = await getAllItems();
      const id = items[0].id!;

      await updatePurchasePrice(id, null);

      const updated = await getAllItems();
      expect(updated[0].purchasePrice).toBeNull();
    });
  });

  describe('getAllItems', () => {
    it('returns all items', async () => {
      await addItems([
        makeItem({ artist: 'A', releaseId: 1, dateAdded: '2025-01-01 00:00:00' }),
        makeItem({ artist: 'B', releaseId: 2, dateAdded: '2025-01-02 00:00:00' }),
      ]);

      const items = await getAllItems();
      expect(items).toHaveLength(2);
    });

    it('returns empty array when no items exist', async () => {
      const items = await getAllItems();
      expect(items).toHaveLength(0);
    });
  });

  describe('clearAll', () => {
    it('removes all items from database', async () => {
      await addItems([
        makeItem({ releaseId: 1, dateAdded: '2025-01-01 00:00:00' }),
        makeItem({ releaseId: 2, dateAdded: '2025-01-02 00:00:00' }),
      ]);

      await clearAll();
      const count = await getItemCount();
      expect(count).toBe(0);
    });
  });

  describe('updateReleaseMetadata', () => {
    it('updates metadata for all items with matching releaseId', async () => {
      await addItems([
        makeItem({ releaseId: 100, dateAdded: '2025-01-01 00:00:00' }),
        makeItem({ releaseId: 100, dateAdded: '2025-02-01 00:00:00' }),
        makeItem({ releaseId: 200, dateAdded: '2025-03-01 00:00:00' }),
      ]);

      const metadata: ReleaseMetadata = {
        thumbUrl: 'https://example.com/thumb.jpg',
        coverUrl: 'https://example.com/cover.jpg',
        genres: ['Rock', 'Metal'],
        styles: ['Heavy Metal'],
        year: 1986,
        country: 'US',
        tracklist: [
          { position: '1', title: 'Track 1', duration: '3:00' },
        ],
        lowestPrice: 15.99,
        numForSale: 42,
        communityHave: 1000,
        communityWant: 500,
        communityRating: 4.5,
        priceSuggestions: {
          'Mint (M)': { currency: 'EUR', value: 50.0 },
        },
        discogsUrl: 'https://www.discogs.com/release/100',
        lastFetched: '2025-03-29T12:00:00.000Z',
      };

      const updated = await updateReleaseMetadata(100, metadata);
      expect(updated).toBe(2);

      const items = await getAllItems();
      const release100Items = items.filter((i) => i.releaseId === 100);
      expect(release100Items).toHaveLength(2);
      expect(release100Items[0].thumbUrl).toBe('https://example.com/thumb.jpg');
      expect(release100Items[0].genres).toEqual(['Rock', 'Metal']);
      expect(release100Items[0].year).toBe(1986);
      expect(release100Items[0].lastFetched).toBe('2025-03-29T12:00:00.000Z');

      // The other release should be unaffected
      const release200Items = items.filter((i) => i.releaseId === 200);
      expect(release200Items[0].thumbUrl).toBeUndefined();
      expect(release200Items[0].lastFetched).toBeUndefined();
    });

    it('preserves purchasePrice when updating metadata', async () => {
      await addItems([
        makeItem({ releaseId: 100, dateAdded: '2025-01-01 00:00:00', purchasePrice: 29.99 }),
      ]);

      const metadata: ReleaseMetadata = {
        thumbUrl: 'https://example.com/thumb.jpg',
        lastFetched: '2025-03-29T12:00:00.000Z',
      };

      await updateReleaseMetadata(100, metadata);
      const items = await getAllItems();
      expect(items[0].purchasePrice).toBe(29.99);
      expect(items[0].thumbUrl).toBe('https://example.com/thumb.jpg');
    });

    it('merges metadata without overwriting previously-fetched fields', async () => {
      await addItems([
        makeItem({ releaseId: 100, dateAdded: '2025-01-01 00:00:00' }),
      ]);

      // First fetch sets all fields
      const firstMetadata: ReleaseMetadata = {
        thumbUrl: 'https://example.com/thumb.jpg',
        coverUrl: 'https://example.com/cover.jpg',
        genres: ['Rock'],
        styles: ['Heavy Metal'],
        year: 1986,
        country: 'US',
        lowestPrice: 15.99,
        numForSale: 42,
        communityHave: 1000,
        communityWant: 500,
        communityRating: 4.5,
        discogsUrl: 'https://www.discogs.com/release/100',
        lastFetched: '2025-03-29T12:00:00.000Z',
      };

      await updateReleaseMetadata(100, firstMetadata);

      // Second fetch has some undefined values (e.g. API returned incomplete data)
      const secondMetadata: ReleaseMetadata = {
        thumbUrl: 'https://example.com/new-thumb.jpg',
        year: undefined,
        lowestPrice: undefined,
        communityRating: undefined,
        lastFetched: '2025-03-30T12:00:00.000Z',
      };

      await updateReleaseMetadata(100, secondMetadata);

      const items = await getAllItems();
      const item = items[0];

      // Updated fields should have new values
      expect(item.thumbUrl).toBe('https://example.com/new-thumb.jpg');
      expect(item.lastFetched).toBe('2025-03-30T12:00:00.000Z');

      // Previously-fetched fields with undefined in second update should be preserved
      expect(item.year).toBe(1986);
      expect(item.lowestPrice).toBe(15.99);
      expect(item.communityRating).toBe(4.5);

      // Untouched fields from first fetch should still be present
      expect(item.coverUrl).toBe('https://example.com/cover.jpg');
      expect(item.genres).toEqual(['Rock']);
      expect(item.country).toBe('US');
    });
  });

  describe('getUniqueReleaseIds', () => {
    it('returns unique release IDs', async () => {
      await addItems([
        makeItem({ releaseId: 100, dateAdded: '2025-01-01 00:00:00' }),
        makeItem({ releaseId: 100, dateAdded: '2025-02-01 00:00:00' }),
        makeItem({ releaseId: 200, dateAdded: '2025-03-01 00:00:00' }),
      ]);

      const releaseIds = await getUniqueReleaseIds();
      expect(releaseIds).toHaveLength(2);
      expect(releaseIds).toContain(100);
      expect(releaseIds).toContain(200);
    });
  });

  describe('getUnfetchedReleaseIds', () => {
    it('returns only release IDs without lastFetched', async () => {
      await addItems([
        makeItem({ releaseId: 100, dateAdded: '2025-01-01 00:00:00' }),
        makeItem({ releaseId: 200, dateAdded: '2025-02-01 00:00:00' }),
      ]);

      // Mark one as fetched
      await updateReleaseMetadata(100, {
        lastFetched: '2025-03-29T12:00:00.000Z',
      });

      const unfetched = await getUnfetchedReleaseIds();
      expect(unfetched).toHaveLength(1);
      expect(unfetched).toContain(200);
    });

    it('returns empty array when all items are fetched', async () => {
      await addItems([
        makeItem({ releaseId: 100, dateAdded: '2025-01-01 00:00:00' }),
      ]);

      await updateReleaseMetadata(100, {
        lastFetched: '2025-03-29T12:00:00.000Z',
      });

      const unfetched = await getUnfetchedReleaseIds();
      expect(unfetched).toHaveLength(0);
    });
  });

  describe('importBackupItems', () => {
    it('replaces all items in overwrite mode and deduplicates intra-backup duplicates', async () => {
      await addItems([
        makeItem({ releaseId: 1, artist: 'Old Artist', dateAdded: '2024-01-01 00:00:00' }),
      ]);

      const stats = await importBackupItems(
        [
          makeItem({ releaseId: 2, artist: 'New Artist', dateAdded: '2025-01-01 00:00:00', purchasePrice: 55 }),
          makeItem({ releaseId: 2, artist: 'Duplicate', dateAdded: '2025-01-01 00:00:00' }),
          makeItem({ releaseId: 3, artist: 'Another Artist', dateAdded: '2025-01-02 00:00:00' }),
        ],
        'overwrite',
      );

      expect(stats).toEqual({ added: 2, updated: 0, skipped: 1 });
      const all = await getAllItems();
      expect(all).toHaveLength(2);
      expect(all.find((i) => i.releaseId === 1)).toBeUndefined();
      expect(all.find((i) => i.releaseId === 2)?.purchasePrice).toBe(55);
    });

    it('adds new items and skips identical duplicates in merge mode', async () => {
      const existing = makeItem({
        releaseId: 10,
        dateAdded: '2025-01-01 00:00:00',
        purchasePrice: 20,
      });
      await addItems([existing]);

      const stats = await importBackupItems(
        [
          existing,
          makeItem({ releaseId: 11, dateAdded: '2025-01-02 00:00:00' }),
        ],
        'merge',
      );

      expect(stats).toEqual({ added: 1, updated: 0, skipped: 1 });
      expect(await getItemCount()).toBe(2);
    });

    it('fills missing user fields without overwriting existing values in merge mode', async () => {
      await addItems([
        makeItem({
          releaseId: 20,
          dateAdded: '2025-01-01 00:00:00',
          purchasePrice: null,
          collectionNotes: 'Existing note',
          mediaCondition: '',
          sleeveCondition: 'Good (G)',
        }),
      ]);

      const stats = await importBackupItems(
        [
          makeItem({
            releaseId: 20,
            dateAdded: '2025-01-01 00:00:00',
            purchasePrice: 45,
            collectionNotes: 'Backup note',
            mediaCondition: 'Very Good Plus (VG+)',
            sleeveCondition: 'Mint (M)',
          }),
        ],
        'merge',
      );

      expect(stats).toEqual({ added: 0, updated: 1, skipped: 0 });
      const [item] = await getAllItems();
      expect(item.purchasePrice).toBe(45);
      expect(item.collectionNotes).toBe('Existing note');
      expect(item.mediaCondition).toBe('Very Good Plus (VG+)');
      expect(item.sleeveCondition).toBe('Good (G)');
    });

    it('updates older metadata with newer backup metadata while keeping newer local metadata', async () => {
      await addItems([
        makeItem({
          releaseId: 30,
          dateAdded: '2025-01-01 00:00:00',
          purchasePrice: 30,
          year: 1990,
          lastFetched: '2025-01-10T00:00:00.000Z',
        }),
        makeItem({
          releaseId: 31,
          dateAdded: '2025-01-02 00:00:00',
          year: 2005,
          lastFetched: '2026-06-01T00:00:00.000Z',
        }),
      ]);

      const stats = await importBackupItems(
        [
          makeItem({
            releaseId: 30,
            dateAdded: '2025-01-01 00:00:00',
            purchasePrice: 99,
            year: 1991,
            genres: ['Electronic'],
            lastFetched: '2026-01-01T00:00:00.000Z',
          }),
          makeItem({
            releaseId: 31,
            dateAdded: '2025-01-02 00:00:00',
            year: 2000,
            lastFetched: '2025-01-01T00:00:00.000Z',
          }),
        ],
        'merge',
      );

      expect(stats).toEqual({ added: 0, updated: 1, skipped: 1 });
      const all = await getAllItems();
      const item30 = all.find((i) => i.releaseId === 30)!;
      const item31 = all.find((i) => i.releaseId === 31)!;

      expect(item30.year).toBe(1991);
      expect(item30.genres).toEqual(['Electronic']);
      expect(item30.purchasePrice).toBe(30); // preserved existing price

      expect(item31.year).toBe(2005); // not downgraded by older backup
    });
  });
});
