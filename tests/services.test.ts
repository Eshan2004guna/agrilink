import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import axios, { AxiosAdapter, AxiosResponse, InternalAxiosRequestConfig } from 'axios';
import type { User } from '../src/types';

// Lightweight in-memory localStorage mock for Node tests
const store = new Map<string, string>();
const mockLocalStorage = {
  getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
  setItem: (key: string, value: string) => {
    store.set(key, String(value));
  },
  removeItem: (key: string) => {
    store.delete(key);
  },
  clear: () => {
    store.clear();
  },
};
Object.defineProperty(globalThis, 'localStorage', {
  value: mockLocalStorage,
  writable: true,
});

// Import services dynamically after localStorage mock is installed
const { initializeStorage, getStoredData, setStoredData, STORAGE_KEYS } = await import('../src/utils/storage');
const { farmService } = await import('../src/services/farmService');
const { cropService } = await import('../src/services/cropService');
const { productService } = await import('../src/services/productService');
const { categoryService } = await import('../src/services/categoryService');
const { orderService } = await import('../src/services/orderService');
const { userService } = await import('../src/services/userService');
const { reviewService } = await import('../src/services/reviewService');
const { favoritesService } = await import('../src/services/favoritesService');
const { marketPriceService } = await import('../src/services/marketPriceService');
const { farmerAnalyticsService } = await import('../src/services/farmerAnalyticsService');
const { notificationService } = await import('../src/services/notificationService');

let currentUserId: string | null = null;
let csrfRequestCount = 0;
let latestCsrfHeader: string | null = null;

const parseData = (data: unknown): Record<string, unknown> => {
  if (typeof data === 'string') {
    return JSON.parse(data) as Record<string, unknown>;
  }
  return (data ?? {}) as Record<string, unknown>;
};

const createResponse = (
  config: InternalAxiosRequestConfig,
  data: unknown,
  status = 200
): AxiosResponse => ({
  data,
  status,
  statusText: status === 200 ? 'OK' : 'Error',
  headers: {},
  config,
});

const rejectApi = (
  config: InternalAxiosRequestConfig,
  status: number,
  message: string
): Promise<never> => Promise.reject({
  isAxiosError: true,
  message,
  response: {
    data: { message },
    status,
    statusText: 'Error',
    headers: {},
    config,
  },
});

const mockAdapter: AxiosAdapter = async (config) => {
  const method = config.method?.toLowerCase();
  const url = config.url ?? '';

  if (method === 'get' && (url === '/api/auth/csrf' || url === '/auth/csrf')) {
    csrfRequestCount += 1;
    return createResponse(config, {
      success: true,
      message: 'CSRF token issued',
      data: { headerName: 'X-XSRF-TOKEN', token: 'test-csrf' },
      timestamp: new Date().toISOString(),
    });
  }

  const csrfHeader = config.headers.get('X-XSRF-TOKEN');
  if (typeof csrfHeader === 'string') {
    latestCsrfHeader = csrfHeader;
  }

  const users = getStoredData<User[]>(STORAGE_KEYS.USERS, []);
  const credentials = getStoredData<Record<string, string>>(STORAGE_KEYS.CREDENTIALS, {});

  if (method === 'post' && url === '/auth/login') {
    const body = parseData(config.data);
    const email = String(body.email).toLowerCase();
    const user = users.find((item) => item.email.toLowerCase() === email);
    const storedPassword = credentials[email];
    if (
      !user ||
      user.status === 'SUSPENDED' ||
      (storedPassword !== undefined ? storedPassword !== body.password : body.password !== 'password123')
    ) {
      return rejectApi(config, user?.status === 'SUSPENDED' ? 403 : 401,
        user?.status === 'SUSPENDED'
          ? 'Your account has been suspended'
          : 'Invalid email or password');
    }
    currentUserId = user.id;
    return createResponse(config, { success: true, message: 'Login successful', data: user });
  }

  if (method === 'post' && url === '/auth/register') {
    const body = parseData(config.data);
    const email = String(body.email).toLowerCase();
    if (body.role === 'ADMIN') {
      return rejectApi(config, 400, 'Public administrator registration is not allowed');
    }
    if (users.some((item) => item.email.toLowerCase() === email)) {
      return rejectApi(config, 409, 'An account with this email already exists');
    }
    const password = String(body.password);
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
      return rejectApi(config, 400, 'Password validation failed');
    }
    const user: User = {
      id: `user-${Date.now()}`,
      firstName: String(body.firstName),
      lastName: String(body.lastName),
      email,
      phone: String(body.phone),
      role: body.role as User['role'],
      district: 'Colombo',
      address: 'Not specified',
      status: 'ACTIVE',
      registeredAt: new Date().toISOString().split('T')[0],
    };
    users.push(user);
    credentials[email] = password;
    setStoredData(STORAGE_KEYS.USERS, users);
    setStoredData(STORAGE_KEYS.CREDENTIALS, credentials);
    currentUserId = user.id;
    return createResponse(config, { success: true, message: 'Account created', data: user }, 201);
  }

  if (method === 'patch' && url === '/users/me') {
    const body = parseData(config.data);
    const index = users.findIndex((item) => item.id === currentUserId);
    if (index === -1) {
      return rejectApi(config, 401, 'Authentication required');
    }
    const current = users[index];
    const updated: User = {
      ...current,
      firstName: body.firstName !== undefined ? String(body.firstName) : current.firstName,
      lastName: body.lastName !== undefined ? String(body.lastName) : current.lastName,
      email: body.email !== undefined ? String(body.email) : current.email,
      phone: body.phone !== undefined ? String(body.phone) : current.phone,
      district: body.district !== undefined ? String(body.district) : current.district,
      address: body.address !== undefined ? String(body.address) : current.address,
      avatarUrl: body.avatarUrl !== undefined ? String(body.avatarUrl) : current.avatarUrl,
    };
    users[index] = updated;
    setStoredData(STORAGE_KEYS.USERS, users);
    return createResponse(config, { success: true, message: 'Profile updated', data: updated });
  }

  if (method === 'post' && url === '/auth/change-password') {
    const body = parseData(config.data);
    const user = users.find((item) => item.id === currentUserId);
    if (!user || credentials[user.email.toLowerCase()] !== body.currentPassword) {
      return rejectApi(config, 400, 'Current password is incorrect');
    }
    credentials[user.email.toLowerCase()] = String(body.newPassword);
    setStoredData(STORAGE_KEYS.CREDENTIALS, credentials);
    return createResponse(config, { success: true, message: 'Password changed', data: null });
  }

  if (method === 'post' && url === '/auth/logout') {
    currentUserId = null;
    return createResponse(config, { success: true, message: 'Logout successful', data: null });
  }

  if (method === 'get' && url === '/auth/me') {
    const user = users.find((item) => item.id === currentUserId);
    if (!user) {
      return rejectApi(config, 401, 'Authentication required');
    }
    return createResponse(config, { success: true, message: 'Current user', data: user });
  }

  return rejectApi(config, 404, `Unhandled test API request: ${method} ${url}`);
};

axios.defaults.adapter = mockAdapter;
const { apiClient } = await import('../src/services/apiClient');
const { authService } = await import('../src/services/authService');
apiClient.defaults.adapter = mockAdapter;

describe('AgriLink Service Integration & Cross-Role Workflows', () => {
  beforeEach(() => {
    mockLocalStorage.clear();
    initializeStorage();
  });

  it('Auth: enforces password validation, suspension, and blocks ADMIN self-registration', async () => {
    const csrfRequestsBefore = csrfRequestCount;
    const farmer = await authService.login('farmer@agrilink.lk', 'password123');
    assert.equal(farmer.role, 'FARMER');

    await assert.rejects(() => authService.login('farmer@agrilink.lk', 'wrongpass'), /Invalid email or password/);
    await assert.rejects(() => authService.login('missing@agrilink.lk', 'password123'), /Invalid email or password/);

    await assert.rejects(
      () =>
        authService.register({
          firstName: 'Test',
          lastName: 'User',
          email: 'newuser@agrilink.lk',
          phone: '+94 77 000 1111',
          role: 'ADMIN',
          password: 'secretpass123',
        }),
      /not allowed/
    );

    const newUser = await authService.register({
      firstName: 'Test',
      lastName: 'User',
      email: 'newuser@agrilink.lk',
      phone: '+94 77 000 1111',
      role: 'BUYER',
      password: 'secretpass123',
    });
    assert.equal(newUser.role, 'BUYER');
    assert.ok(csrfRequestCount > csrfRequestsBefore);
    assert.equal(latestCsrfHeader, 'test-csrf');

    // Duplicate email rejected
    await assert.rejects(
      () =>
        authService.register({
          firstName: 'Dup',
          lastName: 'User',
          email: 'newuser@agrilink.lk',
          phone: '+94 77 000 2222',
          role: 'BUYER',
          password: 'secretpass123',
        }),
      /already exists/
    );

    // Self role escalation via updateProfile ignored
    const updated = await authService.updateProfile(newUser.id, { role: 'ADMIN', status: 'SUSPENDED', firstName: 'Renamed' });
    assert.equal(updated.firstName, 'Renamed');
    assert.equal(updated.role, 'BUYER');
    assert.equal(updated.status, 'ACTIVE');

    // Password change requires correct current password
    await assert.rejects(() => authService.changePassword(newUser.id, 'badcurrent', 'newpass123'), /incorrect/);
    await authService.changePassword(newUser.id, 'secretpass123', 'newpass123');
    await assert.rejects(() => authService.login('newuser@agrilink.lk', 'secretpassword'), /Invalid email or password/);
    const relog = await authService.login('newuser@agrilink.lk', 'newpass123');
    assert.equal(relog.id, newUser.id);

    await authService.logout();
    assert.equal(await authService.getCurrentUser(), null);

    await authService.login('newuser@agrilink.lk', 'newpass123');

    // Suspend blocks login and resetPassword
    await userService.updateUserStatus(newUser.id, 'SUSPENDED');
    await assert.rejects(() => authService.login('newuser@agrilink.lk', 'newpass123'), /suspended/);
    await assert.rejects(
      () => authService.resetPassword('newuser@agrilink.lk', 'resetpass123'),
      /unavailable/
    );
  });

  it('Cross-Role Order Flow: create product -> buyer orders -> stock updates -> farmer fulfills -> cancel restores stock', async () => {
    const farmer = await authService.login('farmer@agrilink.lk', 'password123');
    const buyer = await authService.login('buyer@agrilink.lk', 'password123');

    // 1. Farmer creates product with stock 10 @ Rs. 500
    const product = await productService.createProduct({
      name: 'QA Organic Tomatoes',
      description: 'Fresh test tomatoes',
      category: 'Vegetables',
      price: 500,
      availableQuantity: 10,
      unit: 'kg',
      farmId: 'farm-1',
      farmerId: farmer.id,
      farmerName: `${farmer.firstName} ${farmer.lastName}`,
    });

    // 2. Appears in marketplace search
    const found = await productService.getProducts({ search: 'QA Organic Tomatoes', excludeArchived: true });
    assert.equal(found.length, 1);

    // 3. Buyer places order with spoofed lower price in cart -> live price 500 MUST be used
    const order = await orderService.createOrder({
      buyerId: buyer.id,
      buyerName: `${buyer.firstName} ${buyer.lastName}`,
      buyerEmail: buyer.email,
      buyerPhone: buyer.phone,
      deliveryName: 'Dilani Fernando',
      phone: buyer.phone,
      district: 'Colombo',
      address: 'No 12, Park Street',
      cartItems: [{ product: { ...product, price: 1 }, quantity: 4 }],
    });
    assert.equal(order.totalAmount, 2000);

    // 4. Inventory decremented to 6
    const afterOrder = await productService.getProductById(product.id);
    assert.equal(afterOrder?.availableQuantity, 6);

    // Over-ordering rejected
    await assert.rejects(
      () =>
        orderService.createOrder({
          buyerId: buyer.id,
          buyerName: `${buyer.firstName} ${buyer.lastName}`,
          buyerEmail: buyer.email,
          buyerPhone: buyer.phone,
          deliveryName: 'Dilani Fernando',
          phone: buyer.phone,
          district: 'Colombo',
          address: 'No 12, Park Street',
          cartItems: [{ product: afterOrder!, quantity: 10 }],
        }),
      /Insufficient stock/
    );

    // 5. Farmer sees order and notification
    const farmerOrders = await orderService.getOrders('FARMER', farmer.id);
    assert.ok(farmerOrders.some((o) => o.id === order.id));
    const farmerNotifs = await notificationService.getNotifications(farmer.id);
    assert.ok(farmerNotifs.some((n) => n.orderId === order.id));

    // 6. Order transitions & terminal state guard
    const delivered = await orderService.updateOrderStatus(order.id, 'DELIVERED');
    assert.equal(delivered.status, 'DELIVERED');
    await assert.rejects(() => orderService.updateOrderStatus(order.id, 'CANCELLED'), /Cannot change status/);

    // 7. Cancel remaining stock order -> marks OUT_OF_STOCK then restores to AVAILABLE
    const sellOutOrder = await orderService.createOrder({
      buyerId: buyer.id,
      buyerName: `${buyer.firstName} ${buyer.lastName}`,
      buyerEmail: buyer.email,
      buyerPhone: buyer.phone,
      deliveryName: 'Dilani Fernando',
      phone: buyer.phone,
      district: 'Colombo',
      address: 'No 12, Park Street',
      cartItems: [{ product: afterOrder!, quantity: 6 }],
    });
    const outOfStockProd = await productService.getProductById(product.id);
    assert.equal(outOfStockProd?.availableQuantity, 0);
    assert.equal(outOfStockProd?.status, 'OUT_OF_STOCK');

    await orderService.updateOrderStatus(sellOutOrder.id, 'CANCELLED');
    const restoredProd = await productService.getProductById(product.id);
    assert.equal(restoredProd?.availableQuantity, 6);
    assert.equal(restoredProd?.status, 'AVAILABLE');
  });

  it('Farm & Category Integrity: dynamic counts, rename sync, and delete cascade', async () => {
    const farm = await farmService.createFarm({
      name: 'Cascade Test Farm',
      description: 'Test',
      district: 'Kandy',
      city: 'Peradeniya',
      address: 'Test Rd',
      landSize: 2,
      landSizeUnit: 'Acres',
      farmerId: 'user-farmer-1',
      farmerName: 'Kamal Perera',
    });

    await cropService.createCrop({
      cropName: 'Test Beans',
      farmId: farm.id,
      farmName: farm.name,
      farmerId: 'user-farmer-1',
      category: 'Vegetables',
      plantingDate: '2026-01-01',
      expectedHarvestDate: '2026-03-01',
      quantity: 200,
      unit: 'kg',
      status: 'PLANTED',
    });

    const prod = await productService.createProduct({
      name: 'Cascade Beans',
      description: 'Fresh',
      category: 'Vegetables',
      price: 300,
      availableQuantity: 50,
      unit: 'kg',
      farmId: farm.id,
      farmerId: 'user-farmer-1',
      farmerName: 'Kamal Perera',
    });

    await farmService.updateFarm(farm.id, { name: 'Renamed Test Farm' });
    const syncedProd = await productService.getProductById(prod.id);
    assert.equal(syncedProd?.farmName, 'Renamed Test Farm');

    const catsBefore = await categoryService.getCategories();
    const vegBefore = catsBefore.find((c) => c.name === 'Vegetables')!;
    assert.equal(vegBefore.productCount, 4); // 3 initial + 1 new

    await categoryService.updateCategory(vegBefore.id, 'Fresh Vegetables', vegBefore.description);
    const renamedCatProd = await productService.getProductById(prod.id);
    assert.equal(renamedCatProd?.category, 'Fresh Vegetables');

    // Delete farm removes its crop and archives its product
    await farmService.deleteFarm(farm.id);
    const farmCrops = await cropService.getCrops(undefined, farm.id);
    assert.equal(farmCrops.length, 0);
    const archivedProd = await productService.getProductById(prod.id);
    assert.equal(archivedProd?.status, 'ARCHIVED');
    assert.equal(archivedProd?.availableQuantity, 0);
  });

  it('Reviews, Favorites, Market Prices & Scoped Farmer Analytics', async () => {
    // Favorites
    const fav1 = favoritesService.toggleFavorite('user-buyer-1', 'prod-1');
    assert.deepEqual(fav1, ['prod-1']);
    assert.equal(favoritesService.isFavorite('user-buyer-1', 'prod-1'), true);
    assert.equal(favoritesService.isFavorite('user-farmer-1', 'prod-1'), false);

    // Reviews & average recalculation
    const rev = await reviewService.addReview({
      productId: 'prod-2',
      userId: 'user-buyer-1',
      userName: 'Dilani Fernando',
      rating: 4,
      comment: 'Great quality shallots!',
    });
    const prod2 = await productService.getProductById('prod-2');
    assert.equal(prod2?.rating, 4);
    await assert.rejects(() => reviewService.deleteReview(rev.id, 'user-farmer-1', false), /own reviews/);
    await reviewService.deleteReview(rev.id, 'user-admin-1', true);

    // Market price persistence & MANUAL_ADMIN tag
    const updatedRate = await marketPriceService.updateMarketPrice('mkt-1', { wholesalePrice: 350 });
    assert.equal(updatedRate.source, 'MANUAL_ADMIN');
    assert.equal(updatedRate.wholesalePrice, 350);
    assert.equal(updatedRate.priceChange, 40);
    assert.equal(updatedRate.trend, 'UP');

    // Farmer analytics scoping & expense reconciliation
    const f1Overview = await farmerAnalyticsService.getFinancialOverview('user-farmer-1');
    const f1Expenses = await farmerAnalyticsService.getExpenseLogs('user-farmer-1');
    const f1ExpenseSum = f1Expenses.reduce((sum, e) => sum + e.amount, 0);
    assert.equal(f1Overview.totalExpenses, f1ExpenseSum);
    assert.equal(f1Overview.activeCropsCount, 2);

    const f2Overview = await farmerAnalyticsService.getFinancialOverview('user-farmer-2');
    assert.equal(f2Overview.activeCropsCount, 1);

    await farmerAnalyticsService.addExpenseLog({
      farmerId: 'user-farmer-1',
      cropId: 'crop-1',
      cropName: 'Nuwara Eliya Carrots',
      category: 'Transport & Packaging',
      amount: 10000,
      notes: 'Extra crates',
    });
    const f1After = await farmerAnalyticsService.getFinancialOverview('user-farmer-1');
    assert.equal(f1After.totalExpenses, f1Overview.totalExpenses + 10000);
    assert.equal(f1After.netProfit, f1Overview.netProfit - 10000);
  });
});
