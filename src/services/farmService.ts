import axios from 'axios';
import type { Farm } from '../types';
import { apiClient } from './apiClient';

interface ApiResponse<T> { success: boolean; message: string; data: T }
type FarmFields = Pick<Farm, 'name' | 'description' | 'district' | 'city' | 'address' | 'landSize' | 'landSizeUnit' | 'imageUrl'>;
type CreateFarm = Omit<FarmFields, 'imageUrl'> & { imageUrl?: string; farmerId?: string; farmerName?: string };
const endpoint = '/farmer/farms';

function farmPayload(data: Partial<FarmFields>): Partial<FarmFields> {
  // Explicit whitelist: ownership and other server-generated values are never sent.
  const { name, description, district, city, address, landSize, landSizeUnit, imageUrl } = data;
  return { name, description, district, city, address, landSize, landSizeUnit, imageUrl };
}

async function request<T>(call: () => Promise<{ data: ApiResponse<T> }>): Promise<T> {
  try {
    return (await call()).data.data;
  } catch (error) {
    if (axios.isAxiosError<{ message?: string; fieldErrors?: Record<string, string> }>(error)) {
      const body = error.response?.data;
      throw new Error((body?.fieldErrors && Object.values(body.fieldErrors)[0])
        || body?.message || error.message || 'Farm API request failed', { cause: error });
    }
    throw error;
  }
}

export const farmService = {
  async getFarms(farmerId?: string): Promise<Farm[]> {
    const farms = await request(() => apiClient.get<ApiResponse<Farm[]>>(endpoint));
    // The server always scopes to the signed-in farmer. The ID is only a local consistency check.
    if (farmerId && farms.some(f => f.farmerId !== farmerId)) throw new Error('Farm account mismatch');
    return farms;
  },

  async getAdminFarms(): Promise<Farm[]> {
    // Admin dashboard reads persisted farms; no administrator-wide browser cache.
    return request(() => apiClient.get<ApiResponse<Farm[]>>('/admin/farms'));
  },

  async getFarmById(id: string): Promise<Farm | null> {
    try {
      const farm = await request(() => apiClient.get<ApiResponse<Farm>>(`${endpoint}/${encodeURIComponent(id)}`));
      return farm;
    } catch (error) {
      if (error instanceof Error && axios.isAxiosError(error.cause) && error.cause.response?.status === 404) return null;
      throw error;
    }
  },

  async createFarm(data: CreateFarm): Promise<Farm> {
    const farm = await request(() => apiClient.post<ApiResponse<Farm>>(endpoint, farmPayload(data)));
    return farm;
  },

  async updateFarm(id: string, updates: Partial<Farm>): Promise<Farm> {
    const farm = await request(() => apiClient.patch<ApiResponse<Farm>>(`${endpoint}/${encodeURIComponent(id)}`, farmPayload(updates)));
    return farm;
  },

  async deleteFarm(id: string): Promise<void> {
    await request(() => apiClient.delete<ApiResponse<null>>(`${endpoint}/${encodeURIComponent(id)}`));
  }
};
