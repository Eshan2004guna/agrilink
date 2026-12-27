import { Product, ProductReview } from '../types';
import { getStoredData, setStoredData, STORAGE_KEYS } from '../utils/storage';

const INITIAL_REVIEWS: ProductReview[] = [
  {
    id: 'rev-1',
    productId: 'prod-1',
    userId: 'user-buyer-1',
    userName: 'Dilani Fernando',
    rating: 5,
    comment: 'Super fresh and crisp Nuwara Eliya carrots. Delivered cleanly packed.',
    createdAt: '2025-03-07T09:30:00Z',
  },
  {
    id: 'rev-2',
    productId: 'prod-4',
    userId: 'user-buyer-1',
    userName: 'Dilani Fernando',
    rating: 5,
    comment: 'Genuine Alba grade Ceylon cinnamon with wonderful aroma.',
    createdAt: '2025-03-08T14:15:00Z',
  },
];

const loadReviews = (): ProductReview[] => {
  const stored = getStoredData<ProductReview[] | null>(STORAGE_KEYS.REVIEWS, null);
  if (stored) return stored;
  setStoredData(STORAGE_KEYS.REVIEWS, INITIAL_REVIEWS);
  return [...INITIAL_REVIEWS];
};

export const reviewService = {
  async getReviewsByProduct(productId: string): Promise<ProductReview[]> {
    await new Promise((resolve) => setTimeout(resolve, 120));
    return loadReviews().filter((r) => r.productId === productId);
  },

  async addReview(data: {
    productId: string;
    userId: string;
    userName: string;
    rating: number;
    comment: string;
  }): Promise<ProductReview> {
    await new Promise((resolve) => setTimeout(resolve, 200));
    const trimmed = data.comment.trim();
    if (!trimmed) throw new Error('Please write a brief review comment.');
    if (data.rating < 1 || data.rating > 5) throw new Error('Rating must be between 1 and 5.');

    const reviews = loadReviews();
    const newReview: ProductReview = {
      id: `rev-${Date.now()}`,
      productId: data.productId,
      userId: data.userId,
      userName: data.userName,
      rating: data.rating,
      comment: trimmed,
      createdAt: new Date().toISOString(),
    };

    reviews.unshift(newReview);
    setStoredData(STORAGE_KEYS.REVIEWS, reviews);

    // Recalculate product rating
    const productReviews = reviews.filter((r) => r.productId === data.productId);
    const avg =
      Math.round(
        (productReviews.reduce((sum, r) => sum + r.rating, 0) / productReviews.length) * 10
      ) / 10;
    const products = getStoredData<Product[]>(STORAGE_KEYS.PRODUCTS, []);
    const pIdx = products.findIndex((p) => p.id === data.productId);
    if (pIdx !== -1) {
      products[pIdx].rating = avg;
      setStoredData(STORAGE_KEYS.PRODUCTS, products);
    }

    return newReview;
  },

  async deleteReview(reviewId: string, requesterId: string, isAdmin: boolean): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 150));
    const reviews = loadReviews();
    const target = reviews.find((r) => r.id === reviewId);
    if (!target) return;
    if (!isAdmin && target.userId !== requesterId) {
      throw new Error('You can only delete your own reviews.');
    }
    const remaining = reviews.filter((r) => r.id !== reviewId);
    setStoredData(STORAGE_KEYS.REVIEWS, remaining);

    const productReviews = remaining.filter((r) => r.productId === target.productId);
    const products = getStoredData<Product[]>(STORAGE_KEYS.PRODUCTS, []);
    const pIdx = products.findIndex((p) => p.id === target.productId);
    if (pIdx !== -1 && productReviews.length > 0) {
      products[pIdx].rating =
        Math.round(
          (productReviews.reduce((sum, r) => sum + r.rating, 0) / productReviews.length) * 10
        ) / 10;
      setStoredData(STORAGE_KEYS.PRODUCTS, products);
    }
  },
};
