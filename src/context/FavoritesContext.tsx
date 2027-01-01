import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useAuth } from './AuthContext';
import { favoritesService } from '../services/favoritesService';

interface FavoritesState{
  favoriteIds:string[];
  isLoading:boolean;
  isSaving:boolean;
  error:string|null;
  reload:()=>Promise<void>;
  setFavorite:(id:string,saved:boolean)=>Promise<void>;
}
const FavoritesContext=createContext<FavoritesState|null>(null);

// A fresh state instance for each account prevents late responses crossing account boundaries.
function SessionFavorites({children,enabled}:{children:ReactNode;enabled:boolean}){
  const [favoriteIds,setIds]=useState<string[]>([]);
  const [isLoading,setLoading]=useState(enabled);
  const [isSaving,setSaving]=useState(false);
  const [error,setError]=useState<string|null>(null);
  const mounted=useRef(false);
  const busy=useRef(false);
  const reload=async()=>{
    if(!enabled||busy.current)return;
    busy.current=true;setLoading(true);setError(null);
    try{
      const ids=await favoritesService.getFavoriteIds();
      if(mounted.current)setIds(ids);
    }catch(e){if(mounted.current)setError(e instanceof Error?e.message:'Unable to load favorites');}
    finally{busy.current=false;if(mounted.current)setLoading(false);}
  };
  useEffect(()=>{
    mounted.current=true;
    void reload();
    return()=>{mounted.current=false;};
    // Account changes remount SessionFavorites.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[]);
  const setFavorite=async(id:string,saved:boolean)=>{
    if(!enabled||busy.current||error)throw new Error('Favorites are unavailable; refresh and try again');
    busy.current=true;setSaving(true);
    try{
      await favoritesService.setFavorite(id,saved);
      if(mounted.current)setIds(previous=>saved?[id,...previous.filter(p=>p!==id)]:previous.filter(p=>p!==id));
    }finally{busy.current=false;if(mounted.current)setSaving(false);}
  };
  return <FavoritesContext.Provider value={{favoriteIds,isLoading,isSaving,error,reload,setFavorite}}>{children}</FavoritesContext.Provider>;
}
export function FavoritesProvider({children}:{children:ReactNode}){
  const {user,role}=useAuth();
  const account=role==='BUYER'&&user?user.id:'guest';
  return <SessionFavorites key={account} enabled={account!=='guest'}>{children}</SessionFavorites>;
}
export function useFavorites(){
  const state=useContext(FavoritesContext);
  if(!state)throw new Error('FavoritesProvider is required');
  return state;
}
