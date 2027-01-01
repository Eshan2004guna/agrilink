import axios from 'axios';
import { apiClient } from './apiClient';

export interface PricePoint { date:string; price:number }
export interface MarketPriceItem {
  id:string;
  cropName:string;
  cropCategory:'Vegetables'|'Rice & Grains'|'Spices'|'Fruits'|'Tea';
  unit:string;
  economicCentre:'Dambulla'|'Keppetipola'|'Jaffna'|'Meegoda'|'Peliyagoda';
  wholesalePrice:number;
  retailMarketPrice:number;
  agriLinkDirectPrice:number;
  priceChange:number;
  trend:'UP'|'DOWN'|'STABLE';
  district:string;
  history:PricePoint[];
  updatedAt:string;
  imageUrl:string;
  source:'MANUAL_ADMIN';
}
type Fields=Pick<MarketPriceItem,'cropName'|'cropCategory'|'economicCentre'|'district'|'unit'|'imageUrl'|'wholesalePrice'|'retailMarketPrice'|'agriLinkDirectPrice'>;
interface Response<T>{success:boolean;data:T;message:string}
async function request<T>(fn:()=>Promise<{data:Response<T>}>):Promise<T>{
  try{return (await fn()).data.data;}
  catch(e){
    if(axios.isAxiosError<{message?:string;fieldErrors?:Record<string,string>}>(e)){
      const body=e.response?.data;
      throw new Error((body?.fieldErrors&&Object.values(body.fieldErrors)[0])||body?.message||e.message||'Market price API failed',{cause:e});
    }
    throw e;
  }
}
const payload=(d:Partial<Fields>)=>({
  cropName:d.cropName,cropCategory:d.cropCategory,economicCentre:d.economicCentre,
  district:d.district,unit:d.unit,imageUrl:d.imageUrl,wholesalePrice:d.wholesalePrice,
  retailMarketPrice:d.retailMarketPrice,agriLinkDirectPrice:d.agriLinkDirectPrice
});
export const marketPriceService={
  getMarketPrices(filters?:{economicCentre?:string;category?:string;search?:string}){
    return request(()=>apiClient.get<Response<MarketPriceItem[]>>('/market-prices',{params:filters}));
  },
  async getMarketPriceById(id:string):Promise<MarketPriceItem|null>{
    try{return await request(()=>apiClient.get<Response<MarketPriceItem>>(`/market-prices/${encodeURIComponent(id)}`));}
    catch(e){if(e instanceof Error&&axios.isAxiosError(e.cause)&&e.cause.response?.status===404)return null;throw e;}
  },
  createMarketPrice(data:Fields){return request(()=>apiClient.post<Response<MarketPriceItem>>('/admin/market-prices',payload(data)));},
  updateMarketPrice(id:string,data:Partial<Fields>){return request(()=>apiClient.patch<Response<MarketPriceItem>>(`/admin/market-prices/${encodeURIComponent(id)}`,payload(data)));},
  async deleteMarketPrice(id:string){await request(()=>apiClient.delete<Response<null>>(`/admin/market-prices/${encodeURIComponent(id)}`));},
  getEconomicCentres(){return ['ALL','Dambulla','Keppetipola','Jaffna','Meegoda','Peliyagoda'];},
  getCategories(){return ['ALL','Vegetables','Rice & Grains','Spices','Fruits','Tea'];}
};
export const marketTimestamp=(date:string)=>new Date(date).toLocaleString('en-LK',{timeZone:'Asia/Colombo',dateStyle:'medium',timeStyle:'short'});
