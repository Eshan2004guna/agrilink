import axios from 'axios';
import type { Product } from '../types';
import { apiClient } from './apiClient';

interface ApiResponse<T> { success: boolean; message: string; data: T }
type ProductFields = Pick<Product,'name'|'description'|'category'|'price'|'availableQuantity'|'unit'|'farmId'|'imageUrls'|'status'>;
type CreateProduct = Omit<ProductFields,'status'|'imageUrls'> & { imageUrls?: string[]; farmerId?: string; farmerName?: string };
type PublicFilters = { search?: string; category?: string; district?: string; minPrice?: number; maxPrice?: number; sort?: string; isFeatured?: boolean; excludeArchived?: boolean };
const farmerPath = '/farmer/products';
const adminPath = '/admin/products';
const publicPath = '/products';
function payload(data: Partial<ProductFields>): Partial<ProductFields> {
  const { name, description, category, price, availableQuantity, unit, farmId, imageUrls, status } = data;
  return { name, description, category, price, availableQuantity, unit, farmId, imageUrls, status };
}
async function request<T>(call: () => Promise<{data:ApiResponse<T>}>): Promise<T> {
  try { return (await call()).data.data; }
  catch (err) {
    if (axios.isAxiosError<{ message?:string; fieldErrors?:Record<string,string> }>(err)) {
      const body = err.response?.data;
      throw new Error((body?.fieldErrors && Object.values(body.fieldErrors)[0]) || body?.message || err.message || 'Product API failed', {cause:err});
    }
    throw err;
  }
}
async function detail(path:string,id:string): Promise<Product|null> {
  // Legacy browser-only listing IDs cannot be resolved by the persisted catalog.
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return null;
  try { return await request(() => apiClient.get<ApiResponse<Product>>(`${path}/${encodeURIComponent(id)}`)); }
  catch (err) {
    if (err instanceof Error && axios.isAxiosError(err.cause) && err.cause.response?.status === 404) return null;
    throw err;
  }
}
export const productService = {
  async getProducts(filters?: PublicFilters): Promise<Product[]> {
    const { search, category, district, minPrice, maxPrice, sort, isFeatured } = filters ?? {};
    return request(() => apiClient.get<ApiResponse<Product[]>>(publicPath,{params:{search,category,district,minPrice,maxPrice,sort,isFeatured}}));
  },
  async getFarmerProducts(owner?:string): Promise<Product[]> {
    const rows = await request(() => apiClient.get<ApiResponse<Product[]>>(farmerPath));
    if (owner && rows.some(p => p.farmerId !== owner)) throw new Error('Product account mismatch');
    return rows;
  },
  async getAdminProducts(): Promise<Product[]> { return request(() => apiClient.get<ApiResponse<Product[]>>(adminPath)); },
  getProductById(id:string) { return detail(publicPath,id); },
  getFarmerProductById(id:string) { return detail(farmerPath,id); },
  async createProduct(data:CreateProduct): Promise<Product> {
    return request(() => apiClient.post<ApiResponse<Product>>(farmerPath,payload(data)));
  },
  async updateProduct(id:string,updates:Partial<Product>): Promise<Product> {
    return request(() => apiClient.patch<ApiResponse<Product>>(`${farmerPath}/${encodeURIComponent(id)}`,payload(updates)));
  },
  async deleteProduct(id:string): Promise<void> {
    await request(() => apiClient.delete<ApiResponse<null>>(`${farmerPath}/${encodeURIComponent(id)}`));
  },
  async moderateProduct(id:string,updates:Pick<Partial<Product>,'isFeatured'|'status'>):Promise<Product> {
    return request(() => apiClient.patch<ApiResponse<Product>>(`${adminPath}/${encodeURIComponent(id)}`, { isFeatured: updates.isFeatured, status: updates.status }));
  },
  async deleteAdminProduct(id:string):Promise<void> {
    await request(() => apiClient.delete<ApiResponse<null>>(`${adminPath}/${encodeURIComponent(id)}`));
  },
};
