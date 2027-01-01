import axios from 'axios';
import type { Crop } from '../types';
import { apiClient } from './apiClient';

interface ApiResponse<T> { success: boolean; message: string; data: T }
type CropFields = Pick<Crop, 'farmId' | 'cropName' | 'category' | 'plantingDate' | 'expectedHarvestDate' | 'quantity' | 'unit' | 'status' | 'notes'>;
type CreateCrop = CropFields & { farmerId?: string; farmName?: string };
const endpoint = '/farmer/crops';

function payload(data: Partial<CropFields>): Partial<CropFields> {
  const { farmId, cropName, category, plantingDate, expectedHarvestDate, quantity, unit, status, notes } = data;
  return { farmId, cropName, category, plantingDate, expectedHarvestDate, quantity, unit, status, notes };
}
async function request<T>(call: () => Promise<{ data: ApiResponse<T> }>): Promise<T> {
  try {
    return (await call()).data.data;
  } catch (error) {
    if (axios.isAxiosError<{ message?: string; fieldErrors?: Record<string, string> }>(error)) {
      const body = error.response?.data;
      throw new Error((body?.fieldErrors && Object.values(body.fieldErrors)[0]) ||
        body?.message || error.message || 'Crop API request failed', { cause: error });
    }
    throw error;
  }
}

export const cropService = {
  async getCrops(farmerId?: string, farmId?: string): Promise<Crop[]> {
    const crops = await request(() => apiClient.get<ApiResponse<Crop[]>>(endpoint, { params: farmId ? { farmId } : undefined }));
    // The authenticated server determines scope, not caller-provided farmerId.
    if (farmerId && crops.some(c => c.farmerId !== farmerId)) throw new Error('Crop account mismatch');
    return crops;
  },
  async getCropById(id: string): Promise<Crop | null> {
    try {
      return await request(() => apiClient.get<ApiResponse<Crop>>(`${endpoint}/${encodeURIComponent(id)}`));
    } catch (error) {
      if (error instanceof Error && axios.isAxiosError(error.cause) && error.cause.response?.status === 404) return null;
      throw error;
    }
  },
  async createCrop(data: CreateCrop): Promise<Crop> {
    return request(() => apiClient.post<ApiResponse<Crop>>(endpoint, payload(data)));
  },
  async updateCrop(id: string, updates: Partial<Crop>): Promise<Crop> {
    return request(() => apiClient.patch<ApiResponse<Crop>>(`${endpoint}/${encodeURIComponent(id)}`, payload(updates)));
  },
  async deleteCrop(id: string): Promise<void> {
    await request(() => apiClient.delete<ApiResponse<null>>(`${endpoint}/${encodeURIComponent(id)}`));
  }
};
