import axios from 'axios';
import { apiClient } from './apiClient';
interface ApiResponse<T>{success:boolean;message:string;data:T}
async function request<T>(fn:()=>Promise<{data:ApiResponse<T>}>):Promise<T>{
  try{return (await fn()).data.data;}
  catch(err){
    if(axios.isAxiosError<{message?:string}>(err))throw new Error(err.response?.data?.message||err.message||'Favorites API failed',{cause:err});
    throw err;
  }
}
export const favoritesService={
  getFavoriteIds(){return request(()=>apiClient.get<ApiResponse<string[]>>('/buyer/favorites'));},
  async setFavorite(id:string,saved:boolean){
    const path=`/buyer/favorites/${encodeURIComponent(id)}`;
    if(saved)await request(()=>apiClient.put<ApiResponse<null>>(path));
    else await request(()=>apiClient.delete<ApiResponse<null>>(path));
  }
};
