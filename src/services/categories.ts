import type { SQLiteDBConnection } from '@capacitor-community/sqlite';

import { getDatabase } from './database';
import { createCategoriesRepository, DuplicateCategoryNameError } from './database/repositories/categories';
import type { Category, NewCategory } from './database/types';

export const CATEGORY_NAME_MAX_LENGTH = 80;
export class CategoryInputError extends Error {}

type CategoriesService = {
  list(): Promise<Category[]>;
  create(category: NewCategory): Promise<number>;
  rename(id: number, value: string): Promise<void>;
};

function validateName(value: string): string {
  const name = value.trim();
  if (!name) throw new CategoryInputError('Enter a category name.');
  if (name.length > CATEGORY_NAME_MAX_LENGTH) {
    throw new CategoryInputError(`Use ${CATEGORY_NAME_MAX_LENGTH} characters or fewer.`);
  }
  return name;
}

export function createCategoriesService(connection?: SQLiteDBConnection): CategoriesService {
  const repository = () => createCategoriesRepository(connection ?? getDatabase());

  return {
    list: () => repository().findAll(),
    async create(category: NewCategory): Promise<number> {
      const name = validateName(category.name);
      if (category.type !== 'expense' && category.type !== 'income') {
        throw new CategoryInputError('Choose either Expense or Income.');
      }
      try {
        return await repository().create({ name, type: category.type });
      } catch (error) {
        if (error instanceof DuplicateCategoryNameError) {
          throw new CategoryInputError('A category with this name already exists.');
        }
        throw error;
      }
    },
    async rename(id: number, value: string): Promise<void> {
      const name = validateName(value);
      const categories = repository();
      if (await categories.rename(id, name)) return;
      const category = await categories.findById(id);
      if (!category) throw new CategoryInputError('This category no longer exists.');
      if (category.name === name) return;
      throw new CategoryInputError('A category with this name already exists.');
    },
  };
}
