import axios from 'axios';
import type {Notification} from '../types';
import {apiClient} from './apiClient';
interface ApiResponse<T>{success:boolean;message:string;data:T}
async function request<T>(call:()=>Promise<{data:ApiResponse<T>}>):Promise<T>{
  try{return (await call()).data.data;}
  catch(err){if(axios.isAxiosError<{message?:string}>(err))throw new Error(err.response?.data?.message||err.message,{cause:err});throw err;}
}
export const notificationService={
  async getNotifications(userId:string):Promise<Notification[]>{
    const rows=await request(()=>apiClient.get<ApiResponse<Notification[]>>('/notifications'));
    if(rows.some(n=>n.userId!==userId))throw new Error('Notification account mismatch');
    return rows;
  },
  async markAsRead(id:string):Promise<void>{await request(()=>apiClient.patch<ApiResponse<null>>(`/notifications/${encodeURIComponent(id)}/read`,{}));},
  async markAllAsRead(_userId:string):Promise<void>{await request(()=>apiClient.patch<ApiResponse<null>>('/notifications/read-all',{}));},
  async deleteNotification(id:string):Promise<void>{await request(()=>apiClient.delete<ApiResponse<null>>(`/notifications/${encodeURIComponent(id)}`));},
};
