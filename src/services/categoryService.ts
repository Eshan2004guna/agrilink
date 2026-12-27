import { Category, Product } from '../types';
import { getStoredData, setStoredData, STORAGE_KEYS } from '../utils/storage';

export const categoryService = {
  async getCategories(): Promise<Category[]> {
    await new Promise((resolve) => setTimeout(resolve, 150));
    const categories = getStoredData<Category[]>(STORAGE_KEYS.CATEGORIES, []);
    const products = getStoredData<Product[]>(STORAGE_KEYS.PRODUCTS, []);
    return categories.map((cat) => ({
      ...cat,
      productCount: products.filter(
        (p) => p.status !== 'ARCHIVED' && p.category.toLowerCase() === cat.name.toLowerCase()
      ).length,
    }));
  },

  async createCategory(name: string, description: string, iconName?: string): Promise<Category> {
    await new Promise((resolve) => setTimeout(resolve, 300));
    const trimmedName = name.trim();
    if (!trimmedName) throw new Error('Category name is required');
    const categories = getStoredData<Category[]>(STORAGE_KEYS.CATEGORIES, []);
    if (categories.some((c) => c.name.toLowerCase() === trimmedName.toLowerCase())) {
      throw new Error('A category with this name already exists.');
    }
    const newCat: Category = {
      id: `cat-${Date.now()}`,
      name: trimmedName,
      description: description.trim(),
      iconName: iconName || 'Leaf',
      productCount: 0,
    };
    categories.push(newCat);
    setStoredData(STORAGE_KEYS.CATEGORIES, categories);
    return newCat;
  },

  async updateCategory(id: string, name: string, description: string): Promise<Category> {
    await new Promise((resolve) => setTimeout(resolve, 300));
    const trimmedName = name.trim();
    if (!trimmedName) throw new Error('Category name is required');
    const categories = getStoredData<Category[]>(STORAGE_KEYS.CATEGORIES, []);
    const idx = categories.findIndex((c) => c.id === id);
    if (idx === -1) throw new Error('Category not found');

    const oldName = categories[idx].name;
    if (
      oldName.toLowerCase() !== trimmedName.toLowerCase() &&
      categories.some((c) => c.id !== id && c.name.toLowerCase() === trimmedName.toLowerCase())
    ) {
      throw new Error('Another category already uses this name.');
    }

    categories[idx] = { ...categories[idx], name: trimmedName, description: description.trim() };
    setStoredData(STORAGE_KEYS.CATEGORIES, categories);

    // Keep linked products synchronized with renamed category
    if (oldName !== trimmedName) {
      const products = getStoredData<Product[]>(STORAGE_KEYS.PRODUCTS, []);
      let changed = false;
      products.forEach((p) => {
        if (p.category.toLowerCase() === oldName.toLowerCase()) {
          p.category = trimmedName;
          changed = true;
        }
      });
      if (changed) setStoredData(STORAGE_KEYS.PRODUCTS, products);
    }

    return categories[idx];
  },

  async deleteCategory(id: string): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 300));
    let categories = getStoredData<Category[]>(STORAGE_KEYS.CATEGORIES, []);
    categories = categories.filter((c) => c.id !== id);
    setStoredData(STORAGE_KEYS.CATEGORIES, categories);
  }
};
