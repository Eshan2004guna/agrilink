import { Farm, Crop, Product, LandSizeUnit } from '../types';
import { getStoredData, setStoredData, STORAGE_KEYS } from '../utils/storage';

export const farmService = {
  async getFarms(farmerId?: string): Promise<Farm[]> {
    await new Promise((resolve) => setTimeout(resolve, 200));
    const farms = getStoredData<Farm[]>(STORAGE_KEYS.FARMS, []);
    const crops = getStoredData<Crop[]>(STORAGE_KEYS.CROPS, []);
    const enriched = farms.map((f) => ({
      ...f,
      cropCount: crops.filter((c) => c.farmId === f.id).length,
    }));
    if (farmerId) {
      return enriched.filter((f) => f.farmerId === farmerId);
    }
    return enriched;
  },

  async getFarmById(id: string): Promise<Farm | null> {
    await new Promise((resolve) => setTimeout(resolve, 200));
    const farms = getStoredData<Farm[]>(STORAGE_KEYS.FARMS, []);
    const farm = farms.find((f) => f.id === id);
    if (!farm) return null;
    const crops = getStoredData<Crop[]>(STORAGE_KEYS.CROPS, []);
    return {
      ...farm,
      cropCount: crops.filter((c) => c.farmId === farm.id).length,
    };
  },

  async createFarm(data: {
    name: string;
    description: string;
    district: string;
    city: string;
    address: string;
    landSize: number;
    landSizeUnit: LandSizeUnit;
    imageUrl?: string;
    farmerId: string;
    farmerName: string;
  }): Promise<Farm> {
    await new Promise((resolve) => setTimeout(resolve, 300));
    const farms = getStoredData<Farm[]>(STORAGE_KEYS.FARMS, []);
    const newFarm: Farm = {
      id: `farm-${Date.now()}`,
      name: data.name.trim(),
      description: data.description.trim(),
      district: data.district,
      city: data.city.trim(),
      address: data.address.trim(),
      landSize: data.landSize,
      landSizeUnit: data.landSizeUnit,
      imageUrl: data.imageUrl || 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&q=80&w=800',
      farmerId: data.farmerId,
      farmerName: data.farmerName,
      cropCount: 0,
      createdAt: new Date().toISOString().split('T')[0],
    };

    farms.unshift(newFarm);
    setStoredData(STORAGE_KEYS.FARMS, farms);
    return newFarm;
  },

  async updateFarm(id: string, updates: Partial<Farm>): Promise<Farm> {
    await new Promise((resolve) => setTimeout(resolve, 300));
    const farms = getStoredData<Farm[]>(STORAGE_KEYS.FARMS, []);
    const idx = farms.findIndex((f) => f.id === id);
    if (idx === -1) throw new Error('Farm not found');

    const updated = { ...farms[idx], ...updates };
    farms[idx] = updated;
    setStoredData(STORAGE_KEYS.FARMS, farms);

    // Keep farm name / location synced on linked crops & products
    if (updates.name || updates.district || updates.city) {
      const crops = getStoredData<Crop[]>(STORAGE_KEYS.CROPS, []);
      let cropsChanged = false;
      crops.forEach((c) => {
        if (c.farmId === id && c.farmName !== updated.name) {
          c.farmName = updated.name;
          cropsChanged = true;
        }
      });
      if (cropsChanged) setStoredData(STORAGE_KEYS.CROPS, crops);

      const products = getStoredData<Product[]>(STORAGE_KEYS.PRODUCTS, []);
      let prodsChanged = false;
      products.forEach((p) => {
        if (p.farmId === id) {
          p.farmName = updated.name;
          p.district = updated.district;
          p.location = `${updated.city}, ${updated.district}`;
          prodsChanged = true;
        }
      });
      if (prodsChanged) setStoredData(STORAGE_KEYS.PRODUCTS, products);
    }

    return updated;
  },

  async deleteFarm(id: string): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 300));
    let farms = getStoredData<Farm[]>(STORAGE_KEYS.FARMS, []);
    farms = farms.filter((f) => f.id !== id);
    setStoredData(STORAGE_KEYS.FARMS, farms);

    // Clean up associated crops so no orphaned records remain
    const crops = getStoredData<Crop[]>(STORAGE_KEYS.CROPS, []);
    const remainingCrops = crops.filter((c) => c.farmId !== id);
    if (remainingCrops.length !== crops.length) {
      setStoredData(STORAGE_KEYS.CROPS, remainingCrops);
    }

    // Archive associated marketplace products so deleted farm listings are not sold
    const products = getStoredData<Product[]>(STORAGE_KEYS.PRODUCTS, []);
    let prodsChanged = false;
    products.forEach((p) => {
      if (p.farmId === id && p.status !== 'ARCHIVED') {
        p.status = 'ARCHIVED';
        p.availableQuantity = 0;
        prodsChanged = true;
      }
    });
    if (prodsChanged) {
      setStoredData(STORAGE_KEYS.PRODUCTS, products);
    }
  }
};
