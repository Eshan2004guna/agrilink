import axios from 'axios';
import type { ProductReview } from '../types';
import { apiClient } from './apiClient';

interface ApiResponse<T> { success: boolean; message: string; data: T }
export interface ReviewEligibility { eligible: boolean; review: ProductReview | null }
export interface ReviewInput { rating:number; comment:string }
async function request<T>(call:()=>Promise<{data:ApiResponse<T>}>):Promise<T>{
  try{return (await call()).data.data;}
  catch(err){
    if(axios.isAxiosError<{message?:string;fieldErrors?:Record<string,string>}>(err)){
      const body=err.response?.data;
      throw new Error((body?.fieldErrors&&Object.values(body.fieldErrors)[0])||body?.message||err.message||'Review API failed',{cause:err});
    }
    throw err;
  }
}
const buyerPath=(id:string)=>`/buyer/products/${encodeURIComponent(id)}/review`;
const input=(r:ReviewInput)=>({rating:r.rating,comment:r.comment});
export const reviewService={
  getReviewsByProduct(id:string){return request(()=>apiClient.get<ApiResponse<ProductReview[]>>(`/products/${encodeURIComponent(id)}/reviews`));},
  getEligibility(id:string){return request(()=>apiClient.get<ApiResponse<ReviewEligibility>>(buyerPath(id)));},
  addReview(id:string,r:ReviewInput){return request(()=>apiClient.post<ApiResponse<ProductReview>>(buyerPath(id),input(r)));},
  updateReview(id:string,r:ReviewInput){return request(()=>apiClient.patch<ApiResponse<ProductReview>>(buyerPath(id),input(r)));},
  async deleteOwnReview(id:string){await request(()=>apiClient.delete<ApiResponse<null>>(buyerPath(id)));},
  async deleteAdminReview(id:string){await request(()=>apiClient.delete<ApiResponse<null>>(`/admin/reviews/${encodeURIComponent(id)}`));},
};
