import type { SQLiteDBConnection } from '@capacitor-community/sqlite';

import type { Category, NewCategory } from '../types';

export class DuplicateCategoryNameError extends Error {}

type CategoriesRepository = {
  findAll(): Promise<Category[]>;
  create(category: NewCategory): Promise<number>;
  findById(id: number): Promise<Category | null>;
  rename(id: number, name: string): Promise<boolean>;
};

export function createCategoriesRepository(db: SQLiteDBConnection): CategoriesRepository {
  return {
    async findAll(): Promise<Category[]> {
      const result = await db.query(
        'SELECT id, name, type, created_at FROM categories ORDER BY name COLLATE NOCASE, id',
      );
      return (result.values ?? []) as Category[];
    },
    async create(category: NewCategory): Promise<number> {
      const result = await db.run(
        `INSERT INTO categories (name, type)
         SELECT ?, ? WHERE NOT EXISTS (
           SELECT 1 FROM categories WHERE trim(name) = ? COLLATE NOCASE
         )`,
        [category.name, category.type, category.name],
        true,
      );
      if (result.changes?.changes === 0) throw new DuplicateCategoryNameError();
      if (!result.changes?.lastId) throw new Error('Category insert returned no row ID');
      return result.changes.lastId;
    },
    async findById(id: number): Promise<Category | null> {
      const result = await db.query('SELECT id, name, type, created_at FROM categories WHERE id = ?', [id]);
      return (result.values?.[0] as Category | undefined) ?? null;
    },
    async rename(id: number, name: string): Promise<boolean> {
      const result = await db.run(
        `UPDATE categories SET name = ?
         WHERE id = ? AND NOT EXISTS (
           SELECT 1 FROM categories WHERE id <> ? AND trim(name) = ? COLLATE NOCASE
         )`,
        [name, id, id, name],
        true,
      );
      return (result.changes?.changes ?? 0) > 0;
    },
  };
}
