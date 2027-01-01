import axios from 'axios';
import type { Order, OrderStatus, CartItem, UserRole } from '../types';
import { apiClient } from './apiClient';

interface ApiResponse<T> { success: boolean; message: string; data: T }
function endpoint(role:UserRole):string {
  if(role==='BUYER')return '/buyer/orders';
  if(role==='FARMER')return '/farmer/orders';
  if(role==='ADMIN')return '/admin/orders';
  throw new Error('Order account role required');
}
async function request<T>(call:()=>Promise<{data:ApiResponse<T>}>):Promise<T>{
  try{return (await call()).data.data;}
  catch(err){
    if(axios.isAxiosError<{message?:string;fieldErrors?:Record<string,string>}>(err)){
      const body=err.response?.data;
      throw new Error((body?.fieldErrors&&Object.values(body.fieldErrors)[0])||body?.message||err.message||'Order API failed',{cause:err});
    }
    throw err;
  }
}
export const orderService={
  async getOrders(role:UserRole,userId?:string):Promise<Order[]>{
    const rows=await request(()=>apiClient.get<ApiResponse<Order[]>>(endpoint(role)));
    if(userId&&(role==='BUYER'||role==='FARMER')&&rows.some(o=>role==='BUYER'?o.buyerId!==userId:!o.farmerIds.includes(userId)))throw new Error('Order account mismatch');
    return rows;
  },
  async getOrderById(id:string,role:UserRole):Promise<Order|null>{
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return null;
    try{return await request(()=>apiClient.get<ApiResponse<Order>>(`${endpoint(role)}/${encodeURIComponent(id)}`));}
    catch(err){if(err instanceof Error&&axios.isAxiosError(err.cause)&&err.cause.response?.status===404)return null;throw err;}
  },
  async createOrders(checkout:{requestId:string;deliveryName:string;phone:string;district:string;address:string;cartItems:CartItem[]}):Promise<Order[]>{
    const {requestId,deliveryName,phone,district,address,cartItems}=checkout;
    if(!cartItems.length)throw new Error('Cannot place an order with an empty cart');
    if(cartItems.some(i=>!i.product.id.match(/^[0-9a-f-]{36}$/i)))throw new Error('Remove legacy listings from your cart and select current marketplace products');
    // Price is an expected quote only; the database independently checks it and computes totals.
    const items=cartItems.map(({product,quantity})=>({productId:product.id,quantity,expectedPrice:product.price,expectedUnit:product.unit}));
    return request(()=>apiClient.post<ApiResponse<Order[]>>('/buyer/orders',{requestId,deliveryName,phone,district,address,items}));
  },
  async updateOrderStatus(id:string,status:OrderStatus,role:UserRole):Promise<Order>{
    return request(()=>apiClient.patch<ApiResponse<Order>>(`${endpoint(role)}/${encodeURIComponent(id)}/status`,{status}));
  }
};
export function nextOrderStatuses(status:OrderStatus,role:UserRole):OrderStatus[]{
  if(role==='BUYER')return status==='PENDING'||status==='CONFIRMED'?['CANCELLED']:[];
  switch(status){
    case 'PENDING':return ['CONFIRMED','CANCELLED'];
    case 'CONFIRMED':return ['PROCESSING','CANCELLED'];
    case 'PROCESSING':return ['READY_FOR_DELIVERY','CANCELLED'];
    case 'READY_FOR_DELIVERY':return ['DELIVERED'];
    default:return [];
  }
}
