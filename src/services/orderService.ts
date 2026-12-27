import { Order, OrderStatus, CartItem, Product } from '../types';
import { getStoredData, setStoredData, STORAGE_KEYS } from '../utils/storage';
import { notificationService } from './notificationService';

export const orderService = {
  async getOrders(role?: string, userId?: string): Promise<Order[]> {
    await new Promise((resolve) => setTimeout(resolve, 200));
    const orders = getStoredData<Order[]>(STORAGE_KEYS.ORDERS, []);

    if (role === 'BUYER' && userId) {
      return orders.filter((o) => o.buyerId === userId);
    }
    if (role === 'FARMER' && userId) {
      return orders.filter((o) => o.farmerIds.includes(userId));
    }
    return orders; // Admin or full list
  },

  async getOrderById(id: string): Promise<Order | null> {
    await new Promise((resolve) => setTimeout(resolve, 200));
    const orders = getStoredData<Order[]>(STORAGE_KEYS.ORDERS, []);
    return orders.find((o) => o.id === id) || null;
  },

  async createOrder(checkoutData: {
    buyerId: string;
    buyerName: string;
    buyerEmail: string;
    buyerPhone: string;
    deliveryName: string;
    phone: string;
    district: string;
    address: string;
    cartItems: CartItem[];
  }): Promise<Order> {
    await new Promise((resolve) => setTimeout(resolve, 400));
    if (!checkoutData.cartItems.length) {
      throw new Error('Cannot place an order with an empty cart.');
    }

    const orders = getStoredData<Order[]>(STORAGE_KEYS.ORDERS, []);
    const products = getStoredData<Product[]>(STORAGE_KEYS.PRODUCTS, []);

    // Validate live stock & prices before creating the order
    const validatedItems = checkoutData.cartItems.map((item) => {
      const liveProduct = products.find((p) => p.id === item.product.id);
      if (!liveProduct || liveProduct.status === 'ARCHIVED') {
        throw new Error(`"${item.product.name}" is no longer available.`);
      }
      if (item.quantity <= 0 || item.quantity > liveProduct.availableQuantity) {
        throw new Error(
          `Insufficient stock for "${liveProduct.name}". Available: ${liveProduct.availableQuantity} ${liveProduct.unit}.`
        );
      }
      return { liveProduct, quantity: item.quantity };
    });

    const farmerIdsSet = new Set<string>();
    const orderItems = validatedItems.map(({ liveProduct, quantity }, idx) => {
      farmerIdsSet.add(liveProduct.farmerId);
      // Decrement live stock
      liveProduct.availableQuantity -= quantity;
      if (liveProduct.availableQuantity <= 0) {
        liveProduct.availableQuantity = 0;
        liveProduct.status = 'OUT_OF_STOCK';
      }
      return {
        id: `item-${Date.now()}-${idx}`,
        productId: liveProduct.id,
        productName: liveProduct.name,
        imageUrl: liveProduct.imageUrls[0],
        price: liveProduct.price,
        quantity,
        unit: liveProduct.unit,
        farmerId: liveProduct.farmerId,
        farmerName: liveProduct.farmerName,
      };
    });

    const totalAmount = orderItems.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0
    );

    const newOrder: Order = {
      id: `ord-${Date.now()}`,
      orderNumber: `AGRI-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`,
      buyerId: checkoutData.buyerId,
      buyerName: checkoutData.buyerName,
      buyerEmail: checkoutData.buyerEmail,
      buyerPhone: checkoutData.buyerPhone,
      farmerIds: Array.from(farmerIdsSet),
      deliveryName: checkoutData.deliveryName,
      phone: checkoutData.phone,
      district: checkoutData.district,
      address: checkoutData.address,
      items: orderItems,
      totalAmount,
      status: 'PENDING',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    setStoredData(STORAGE_KEYS.PRODUCTS, products);
    orders.unshift(newOrder);
    setStoredData(STORAGE_KEYS.ORDERS, orders);

    // Notify farmers about the new order
    for (const farmerId of farmerIdsSet) {
      await notificationService.createNotification({
        userId: farmerId,
        title: 'New Order Received',
        message: `Order #${newOrder.orderNumber} has been placed by ${checkoutData.buyerName}. Total Rs. ${totalAmount.toLocaleString()}`,
        type: 'ORDER',
        orderId: newOrder.id,
      });
    }

    return newOrder;
  },

  async updateOrderStatus(orderId: string, status: OrderStatus): Promise<Order> {
    await new Promise((resolve) => setTimeout(resolve, 300));
    const orders = getStoredData<Order[]>(STORAGE_KEYS.ORDERS, []);
    const idx = orders.findIndex((o) => o.id === orderId);
    if (idx === -1) throw new Error('Order not found');

    const prevStatus = orders[idx].status;
    if (prevStatus === status) {
      return orders[idx];
    }
    if (prevStatus === 'DELIVERED' || prevStatus === 'CANCELLED') {
      throw new Error(`Cannot change status of a ${prevStatus.toLowerCase()} order.`);
    }

    // Restore stock if order is cancelled
    if (status === 'CANCELLED') {
      const products = getStoredData<Product[]>(STORAGE_KEYS.PRODUCTS, []);
      let productsChanged = false;
      for (const item of orders[idx].items) {
        const prod = products.find((p) => p.id === item.productId);
        if (prod) {
          prod.availableQuantity += item.quantity;
          if (prod.status === 'OUT_OF_STOCK' && prod.availableQuantity > 0) {
            prod.status = 'AVAILABLE';
          }
          productsChanged = true;
        }
      }
      if (productsChanged) {
        setStoredData(STORAGE_KEYS.PRODUCTS, products);
      }
    }

    orders[idx].status = status;
    orders[idx].updatedAt = new Date().toISOString();
    setStoredData(STORAGE_KEYS.ORDERS, orders);

    // Notify buyer
    await notificationService.createNotification({
      userId: orders[idx].buyerId,
      title: `Order Status Updated: ${status}`,
      message: `Your order #${orders[idx].orderNumber} status has been updated to ${status}.`,
      type: 'ORDER',
      orderId: orders[idx].id,
    });

    return orders[idx];
  }
};
