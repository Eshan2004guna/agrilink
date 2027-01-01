import axios from 'axios';
import { apiClient } from './apiClient';
import type { CropStatus } from '../types';

export type ExpenseCategory='Seeds & Fertilizer'|'Labor & Irrigation'|'Land Preparation & Machinery'|'Transport & Packaging';
export interface ExpenseItem {
  id:string; farmerId:string; cropId:string|null; cropName:string; farmName:string;
  category:ExpenseCategory; amount:number; date:string; notes:string;
}
export interface CropFinancialSummary {
  cropId:string;cropName:string;farmName:string;status:CropStatus;recordedQuantity:number;unit:string;
  totalExpenses:number;expensesByCategory:Partial<Record<ExpenseCategory,number>>;
}
export interface FinancialOverview{
  totalRevenue:number;pendingOrderValue:number;totalExpenses:number;netContribution:number;
  contributionMarginPercent:number|null;totalOrders:number;deliveredOrders:number;activeCropsCount:number;
}
export interface ProductSales{productId:string;productName:string;unit:string;quantity:number;totalRevenue:number}
export interface FarmerAnalytics{
  farmerId:string;overview:FinancialOverview;crops:CropFinancialSummary[];expenses:ExpenseItem[];productSales:ProductSales[];
}
interface Response<T>{success:boolean;data:T;message:string}
async function request<T>(fn:()=>Promise<{data:Response<T>}>):Promise<T>{
  try{return (await fn()).data.data;}
  catch(e){
    if(axios.isAxiosError<{message?:string;fieldErrors?:Record<string,string>}>(e)){
      const body=e.response?.data;
      throw new Error((body?.fieldErrors&&Object.values(body.fieldErrors)[0])||body?.message||e.message||'Analytics API failed',{cause:e});
    }
    throw e;
  }
}
export const farmerAnalyticsService={
  async getAnalytics(farmerId?:string){
    const data=await request(()=>apiClient.get<Response<FarmerAnalytics>>('/farmer/analytics'));
    if(farmerId&&data.farmerId!==farmerId)throw new Error('Analytics account mismatch');
    return data;
  },
  async addExpenseLog(data:{cropId:string;category:ExpenseCategory;amount:number;notes?:string;date?:string}){
    const {cropId,category,amount,notes,date}=data;
    return request(()=>apiClient.post<Response<ExpenseItem>>('/farmer/expenses',{cropId,category,amount,notes,date}));
  },
  async deleteExpenseLog(id:string){await request(()=>apiClient.delete<Response<null>>(`/farmer/expenses/${encodeURIComponent(id)}`));}
};
