import { getStoredData, setStoredData, STORAGE_KEYS } from '../utils/storage';

type FavoritesMap = Record<string, string[]>;

export const favoritesService = {
  getFavoriteIds(userId: string): string[] {
    const map = getStoredData<FavoritesMap>(STORAGE_KEYS.FAVORITES, {});
    return map[userId] || [];
  },

  isFavorite(userId: string, productId: string): boolean {
    return this.getFavoriteIds(userId).includes(productId);
  },

  toggleFavorite(userId: string, productId: string): string[] {
    const map = getStoredData<FavoritesMap>(STORAGE_KEYS.FAVORITES, {});
    const current = map[userId] || [];
    const exists = current.includes(productId);
    const updated = exists ? current.filter((id) => id !== productId) : [productId, ...current];
    map[userId] = updated;
    setStoredData(STORAGE_KEYS.FAVORITES, map);
    return updated;
  },
};
