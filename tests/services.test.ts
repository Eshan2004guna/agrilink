import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import axios, { AxiosAdapter, AxiosResponse, InternalAxiosRequestConfig } from 'axios';
import { randomUUID } from 'node:crypto';
import type { MarketPriceItem } from '../src/services/marketPriceService';
import type { ExpenseItem, ProductSales } from '../src/services/farmerAnalyticsService';
import type { Farm, Crop, User, Category, Product, Order, OrderStatus, Notification, ProductReview, ActivityLogItem } from '../src/types';

// Lightweight in-memory localStorage mock for Node tests
const store = new Map<string, string>();
const mockLocalStorage = {
  getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
  setItem: (key: string, value: string) => {
    store.set(key, String(value));
  },
  removeItem: (key: string) => {
    store.delete(key);
  },
  clear: () => {
    store.clear();
  },
};
Object.defineProperty(globalThis, 'localStorage', {
  value: mockLocalStorage,
  writable: true,
});

// Import services dynamically after localStorage mock is installed
const { initializeStorage, getStoredData, setStoredData, STORAGE_KEYS } = await import('./fixtures/storage');
const apiAudits: ActivityLogItem[] = [];

let currentUserId: string | null = null;
const apiFarms = new Map<string, Farm>();
const apiCrops = new Map<string, Crop>();
const apiCategories = new Map<string, Category>();
const apiProducts = new Map<string, Product>();
const apiOrders = new Map<string, Order>();
const apiNotifications = new Map<string,Notification>();
const apiReviews=new Map<string,ProductReview & {buyerId:string}>();
const apiFavorites=new Map<string,Set<string>>();
const apiRates=new Map<string,MarketPriceItem>();
const apiExpenses=new Map<string,ExpenseItem>();
const publicReview=({buyerId:_,...r}:ProductReview & {buyerId:string})=>r;

const checkoutKeys = new Map<string,{signature:string;orders:string[]}>();
const notify=(userId:string,orderId:string,title:string)=>{
  const n:Notification={id:randomUUID(),userId,orderId,title,message:title,type:'ORDER',isRead:false,createdAt:new Date().toISOString()};
  apiNotifications.set(n.id,n);
};
const visible = (p: Product) => p.status !== 'ARCHIVED' && !p.moderationHidden && getStoredData<User[]>(STORAGE_KEYS.USERS, []).some(u => u.id === p.farmerId && u.role === 'FARMER' && u.status === 'ACTIVE');
const productView = (p: Product): Product => {
  const farm=apiFarms.get(p.farmId)!;
  const rows=[...apiReviews.values()].filter(r=>r.productId===p.id);
  return {...p, rating:rows.length?Math.round(rows.reduce((sum,r)=>sum+r.rating,0)/rows.length*10)/10:null,reviewCount:rows.length, farmName:farm.name, farmerId:farm.farmerId, farmerName:farm.farmerName, district:farm.district, location:farm.city+', '+farm.district, status:p.moderationHidden?'ARCHIVED':p.status};
};
const categoryKey = (name: string) => name.trim().toLowerCase();
const categoryByName = (name: string) => [...apiCategories.values()].find(c => categoryKey(c.name) === categoryKey(name));
const categoryView = (category: Category, admin: boolean) => ({
  id: category.id, name: category.name, description: category.description, iconName: category.iconName,
  productCount: [...apiProducts.values()].filter(p => categoryKey(p.category) === categoryKey(category.name) && (admin || visible(p))).length,
  ...(admin ? { cropCount: [...apiCrops.values()].filter(c => categoryKey(c.category) === categoryKey(category.name)).length } : {}),
});
const farmView = (farm: Farm) => ({ ...farm, cropCount: [...apiCrops.values()].filter(c => c.farmId === farm.id).length });
const cropView = (crop: Crop) => ({ ...crop, farmName: apiFarms.get(crop.farmId)!.name, farmerId: apiFarms.get(crop.farmId)!.farmerId });
let csrfRequestCount = 0;
let latestCsrfHeader: string | null = null;

const parseData = (data: unknown): Record<string, unknown> => {
  if (typeof data === 'string') {
    return JSON.parse(data) as Record<string, unknown>;
  }
  return (data ?? {}) as Record<string, unknown>;
};

const createResponse = (
  config: InternalAxiosRequestConfig,
  data: unknown,
  status = 200
): AxiosResponse => ({
  data,
  status,
  statusText: status === 200 ? 'OK' : 'Error',
  headers: {},
  config,
});

const rejectApi = (
  config: InternalAxiosRequestConfig,
  status: number,
  message: string
): Promise<never> => Promise.reject({
  isAxiosError: true,
  message,
  response: {
    data: { message },
    status,
    statusText: 'Error',
    headers: {},
    config,
  },
});

const mockAdapter: AxiosAdapter = async (config) => {
  const method = config.method?.toLowerCase();
  const url = config.url ?? '';

  if (method === 'get' && (url === '/api/auth/csrf' || url === '/auth/csrf')) {
    csrfRequestCount += 1;
    return createResponse(config, {
      success: true,
      message: 'CSRF token issued',
      data: { headerName: 'X-XSRF-TOKEN', token: 'test-csrf' },
      timestamp: new Date().toISOString(),
    });
  }

  const csrfHeader = config.headers.get('X-XSRF-TOKEN');
  if (typeof csrfHeader === 'string') {
    latestCsrfHeader = csrfHeader;
  }

  const users = getStoredData<User[]>(STORAGE_KEYS.USERS, []);
  const credentials = getStoredData<Record<string, string>>(STORAGE_KEYS.CREDENTIALS, {});

  const adminUserPath = url.match(/^\/admin\/users(?:\/([^/]+)\/status)?$/);
  if(adminUserPath || url==='/admin/activity-logs'){
    const actor=users.find(u=>u.id===currentUserId);
    if(!actor)return rejectApi(config,401,'Authentication required');
    if(actor.role!=='ADMIN'||actor.status!=='ACTIVE')return rejectApi(config,403,'Forbidden');
    const ok=(data:unknown)=>createResponse(config,{success:true,data});
    if(url==='/admin/activity-logs'&&method==='get')return ok([...apiAudits].reverse());
    if(method==='get'&&!adminUserPath?.[1])return ok(users);
    if(method==='patch'&&adminUserPath?.[1]){
      if(csrfHeader!=='test-csrf')return rejectApi(config,403,'Forbidden');
      const target=users.find(u=>u.id===decodeURIComponent(adminUserPath[1]));
      if(!target)return rejectApi(config,404,'User not found');
      if(target.role==='ADMIN')return rejectApi(config,403,'Administrator status cannot be modified here');
      const body=parseData(config.data);
      assert.deepEqual(Object.keys(body),['status']);
      if(body.status!=='ACTIVE'&&body.status!=='SUSPENDED')return rejectApi(config,400,'Invalid status');
      if(body.status!==target.status){
        const previous=target.status;
        target.status=body.status;
        setStoredData(STORAGE_KEYS.USERS,users);
        apiAudits.push({id:randomUUID(),actorId:actor.id,actorName:actor.firstName+' '+actor.lastName,actorRole:'ADMIN',
          category:'USER',targetId:target.id,action:target.status==='SUSPENDED'?'Suspended user':'Activated user',
          details:previous+' → '+target.status,createdAt:new Date().toISOString()});
      }
      return ok(target);
    }
    return rejectApi(config,404,'Not found');
  }

  const marketPath=url.match(/^\/(admin\/)?market-prices(?:\/([^/]+))?$/);
  if(marketPath){
    const ok=(data:unknown,status=200)=>createResponse(config,{success:true,data},status);
    const admin=!!marketPath[1],id=marketPath[2],row=apiRates.get(id);
    if(!admin&&method==='get'){
      if(id)return row?ok(row):rejectApi(config,404,'Market rate not found');
      const params=config.params??{};
      return ok([...apiRates.values()].filter(r=>(!params.economicCentre||params.economicCentre==='ALL'||r.economicCentre===params.economicCentre)&&(!params.category||params.category==='ALL'||r.cropCategory===params.category)&&(!params.search||[r.cropName,r.district,r.economicCentre].join(' ').toLowerCase().includes(params.search.toLowerCase()))));
    }
    const u=users.find(x=>x.id===currentUserId);
    if(!u)return rejectApi(config,401,'Authentication required');
    if(u.role!=='ADMIN'||u.status!=='ACTIVE'||csrfHeader!=='test-csrf')return rejectApi(config,403,'Forbidden');
    if(id&&!row)return rejectApi(config,404,'Market rate not found');
    if(method==='delete'){apiRates.delete(id);return ok(null);}
    const body=parseData(config.data);
    for(const field of ['source','history','trend','priceChange','recordedBy'])assert.equal(field in body,false);
    for(const field of ['wholesalePrice','retailMarketPrice','agriLinkDirectPrice'])if(field in body&&!(Number(body[field])>0))return rejectApi(config,400,'Invalid price');
    if(row){
      for(const field of ['cropName','cropCategory','economicCentre','district','unit'] as const)if(body[field]!==undefined&&body[field]!==row[field])return rejectApi(config,409,'Rate identity is immutable');
      const w=Number(body.wholesalePrice??row.wholesalePrice),retail=Number(body.retailMarketPrice??row.retailMarketPrice),direct=Number(body.agriLinkDirectPrice??row.agriLinkDirectPrice);
      const delta=w-row.wholesalePrice;
      if(w!==row.wholesalePrice||retail!==row.retailMarketPrice||direct!==row.agriLinkDirectPrice){
        row.wholesalePrice=w;row.retailMarketPrice=retail;row.agriLinkDirectPrice=direct;row.priceChange=delta;row.trend=delta>0?'UP':delta<0?'DOWN':'STABLE';
        row.updatedAt=new Date().toISOString();row.history=[...row.history.slice(-6),{date:row.updatedAt,price:w}];
      }
      return ok(row);
    }
    if([...apiRates.values()].some(r=>r.cropName.trim().toLowerCase()===String(body.cropName).trim().toLowerCase()&&r.economicCentre===body.economicCentre&&r.district===body.district&&r.unit===body.unit&&r.cropCategory===body.cropCategory))return rejectApi(config,409,'Market rate already exists');
    const now=new Date().toISOString();
    const created={...body,id:randomUUID(),source:'MANUAL_ADMIN',updatedAt:now,priceChange:0,trend:'STABLE',history:[{date:now,price:Number(body.wholesalePrice)}]} as MarketPriceItem;
    apiRates.set(created.id,created);return ok(created,201);
  }

  const expensePath=url.match(/^\/farmer\/expenses(?:\/([^/]+))?$/);
  if(url==='/farmer/analytics'||expensePath){
    const u=users.find(x=>x.id===currentUserId);
    if(!u)return rejectApi(config,401,'Authentication required');
    if(u.role!=='FARMER'||u.status!=='ACTIVE')return rejectApi(config,403,'Forbidden');
    const ok=(data:unknown,status=200)=>createResponse(config,{success:true,data},status);
    if(expensePath){
      if(csrfHeader!=='test-csrf')return rejectApi(config,403,'Missing CSRF');
      if(method==='delete'){
        const e=apiExpenses.get(expensePath[1]);
        if(!e||e.farmerId!==u.id)return rejectApi(config,404,'Expense not found');
        apiExpenses.delete(e.id);return ok(null);
      }
      const body=parseData(config.data);
      for(const field of ['farmerId','cropName','farmName'])assert.equal(field in body,false);
      const crop=apiCrops.get(String(body.cropId));
      if(!crop||crop.farmerId!==u.id)return rejectApi(config,404,'Crop not found');
      if(!Number.isFinite(Number(body.amount))||Number(body.amount)<=0)return rejectApi(config,400,'Invalid expense');
      const e:ExpenseItem={id:randomUUID(),farmerId:u.id,cropId:crop.id,cropName:crop.cropName,farmName:apiFarms.get(crop.farmId)!.name,category:body.category as ExpenseItem['category'],amount:Number(body.amount),notes:String(body.notes??''),date:String(body.date??new Date().toISOString().slice(0,10))};
      apiExpenses.set(e.id,e);return ok(e,201);
    }
    const expenses=[...apiExpenses.values()].filter(e=>e.farmerId===u.id).map(e=>({...e,cropId:e.cropId&&apiCrops.has(e.cropId)?e.cropId:null}));
    const totalExpenses=expenses.reduce((sum,e)=>sum+e.amount,0);
    const crops=[...apiCrops.values()].filter(c=>c.farmerId===u.id).map(c=>{
      const costs=expenses.filter(e=>e.cropId===c.id),expensesByCategory:Record<string,number>={};
      for(const e of costs)expensesByCategory[e.category]=(expensesByCategory[e.category]??0)+e.amount;
      return {cropId:c.id,cropName:c.cropName,farmName:apiFarms.get(c.farmId)!.name,status:c.status,recordedQuantity:c.quantity,unit:c.unit,totalExpenses:costs.reduce((sum,e)=>sum+e.amount,0),expensesByCategory};
    });
    const orders=[...apiOrders.values()].filter(o=>o.farmerIds.includes(u.id)),delivered=orders.filter(o=>o.status==='DELIVERED');
    const totalRevenue=delivered.reduce((sum,o)=>sum+o.totalAmount,0),pendingOrderValue=orders.filter(o=>o.status!=='DELIVERED'&&o.status!=='CANCELLED').reduce((sum,o)=>sum+o.totalAmount,0);
    const netContribution=totalRevenue-totalExpenses,sales=new Map<string,ProductSales>();
    for(const o of delivered)for(const i of o.items){
      const old=sales.get(i.productId);
      sales.set(i.productId,{productId:i.productId,productName:i.productName,unit:i.unit,quantity:(old?.quantity??0)+i.quantity,totalRevenue:(old?.totalRevenue??0)+(i.lineTotal??i.price*i.quantity)});
    }
    return ok({farmerId:u.id,overview:{totalRevenue,pendingOrderValue,totalExpenses,netContribution,contributionMarginPercent:totalRevenue>0?Math.round(netContribution/totalRevenue*1000)/10:null,totalOrders:orders.length,deliveredOrders:delivered.length,activeCropsCount:crops.filter(c=>c.status!=='HARVESTED').length},crops,expenses,productSales:[...sales.values()]});
  }

  const publicReviews=url.match(/^\/products\/([^/]+)\/reviews$/);
  const ownReview=url.match(/^\/buyer\/products\/([^/]+)\/review$/);
  const adminReview=url.match(/^\/admin\/reviews\/([^/]+)$/);
  const favoritePath=url.match(/^\/buyer\/favorites(?:\/([^/]+))?$/);
  if(publicReviews||ownReview||adminReview||favoritePath){
    const ok=(data:unknown,status=200)=>createResponse(config,{success:true,data},status);
    const user=users.find(u=>u.id===currentUserId);
    if(publicReviews){
      const product=apiProducts.get(publicReviews[1]);
      if(!product||!visible(product))return rejectApi(config,404,'Product not found');
      return ok([...apiReviews.values()].filter(r=>r.productId===product.id).map(publicReview));
    }
    if(!user)return rejectApi(config,401,'Authentication required');
    if(user.status!=='ACTIVE'||user.role!==(adminReview?'ADMIN':'BUYER'))return rejectApi(config,403,'Forbidden');
    if(method!=='get'&&csrfHeader!=='test-csrf')return rejectApi(config,403,'Missing CSRF');
    if(adminReview){
      const row=apiReviews.get(adminReview[1]);
      if(!row)return rejectApi(config,404,'Review not found');
      apiReviews.delete(row.id);
      return ok(null);
    }
    if(favoritePath){
      let ids=apiFavorites.get(user.id);
      if(!ids){ids=new Set();apiFavorites.set(user.id,ids);}
      if(method==='get')return ok([...ids].filter(id=>apiProducts.has(id)&&visible(apiProducts.get(id)!)));
      if(method==='delete'){ids.delete(favoritePath[1]);return ok(null);}
      const product=apiProducts.get(favoritePath[1]);
      if(!product||!visible(product))return rejectApi(config,404,'Product not found');
      ids.add(product.id);return ok(null);
    }
    const product=apiProducts.get(ownReview![1]);
    const existing=[...apiReviews.values()].find(r=>r.productId===ownReview![1]&&r.buyerId===user.id);
    if(method==='delete'){
      if(!existing)return rejectApi(config,404,'Review not found');
      apiReviews.delete(existing.id);return ok(null);
    }
    if(!product||!visible(product))return rejectApi(config,404,'Product not found');
    const eligible=[...apiOrders.values()].some(o=>o.buyerId===user.id&&o.status==='DELIVERED'&&o.items.some(i=>i.productId===product.id));
    if(method==='get')return ok({eligible,review:existing?publicReview(existing):null});
    const body=parseData(config.data);
    assert.deepEqual(Object.keys(body).sort(),['comment','rating']);
    if(!Number.isInteger(body.rating)||Number(body.rating)<1||Number(body.rating)>5||typeof body.comment!=='string'||!body.comment.trim()||body.comment.length>1000)return rejectApi(config,400,'Invalid review');
    if(!eligible)return rejectApi(config,403,'Delivered purchase required');
    if(method==='post'&&existing)return rejectApi(config,409,'Already reviewed');
    if(method==='patch'&&!existing)return rejectApi(config,404,'Review not found');
    const now=new Date().toISOString();
    const row={id:existing?.id??randomUUID(),productId:product.id,buyerId:user.id,userName:user.firstName+' '+user.lastName[0]+'.',rating:Number(body.rating),comment:body.comment.trim(),verifiedPurchase:true,createdAt:existing?.createdAt??now,updatedAt:now};
    apiReviews.set(row.id,row);return ok(publicReview(row),method==='post'?201:200);
  }

  if (/^\/(buyer|farmer|admin)\/orders(?:\/|$)/.test(url)) {
    const [,role]=url.split('/');
    const path='/'+role+'/orders';
    const user=users.find(u=>u.id===currentUserId);
    if(!user)return rejectApi(config,401,'Authentication required');
    if(user.role!==role.toUpperCase()||user.status!=='ACTIVE')return rejectApi(config,403,'Forbidden');
    const ok=(data:unknown,status=200)=>createResponse(config,{success:true,data},status);
    const scoped=(o:Order)=>role==='admin'||(role==='buyer'?o.buyerId===user.id:o.farmerIds.includes(user.id));
    if(method==='get'&&url===path)return ok([...apiOrders.values()].filter(scoped));
    const body=parseData(config.data);
    if(method!=='get'&&csrfHeader!=='test-csrf')return rejectApi(config,403,'Missing CSRF');
    if(method==='post'&&role==='buyer'&&url===path){
      for(const field of ['buyerId','buyerName','buyerEmail','buyerPhone','status','totalAmount','cartItems'])assert.equal(field in body,false);
      const input=body.items as {productId:string;quantity:number;expectedPrice:number;expectedUnit:string}[];
      const key=user.id+':'+body.requestId, signature=JSON.stringify(body);
      const prior=checkoutKeys.get(key);
      if(prior){
        if(prior.signature!==signature)return rejectApi(config,409,'Checkout request already used with different details');
        return ok(prior.orders.map(id=>apiOrders.get(id)),201);
      }
      if(!input?.length||new Set(input.map(i=>i.productId)).size!==input.length)return rejectApi(config,400,'Duplicate or empty cart');
      const pairs:Array<{p:Product;quantity:number}>=[];
      for(const line of input){
        assert.equal('price' in line,false);
        const p=apiProducts.get(line.productId);
        if(!p||!visible(p)||p.status!=='AVAILABLE')return rejectApi(config,409,'Product no longer available');
        if(p.price!==line.expectedPrice||p.unit!==line.expectedUnit)return rejectApi(config,409,'Price or unit changed');
        if(line.quantity<=0)return rejectApi(config,400,'Invalid quantity');
        if(line.quantity>p.availableQuantity)return rejectApi(config,409,'Insufficient stock');
        pairs.push({p,quantity:line.quantity});
      }
      const groups=new Map<string,Order>();
      for(const {p,quantity} of pairs){
        let order=groups.get(p.farmerId);
        if(!order){const id=randomUUID();order={id,orderNumber:'AGRI-'+id,buyerId:user.id,buyerName:user.firstName+' '+user.lastName,buyerEmail:user.email,buyerPhone:user.phone,farmerIds:[p.farmerId],deliveryName:String(body.deliveryName),phone:String(body.phone),district:String(body.district),address:String(body.address),items:[],totalAmount:0,status:'PENDING',createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};groups.set(p.farmerId,order);}
        const lineTotal=Math.round(p.price*quantity*100)/100;
        order.items.push({id:randomUUID(),productId:p.id,productName:p.name,imageUrl:p.imageUrls[0],price:p.price,quantity,unit:p.unit,farmerId:p.farmerId,farmerName:p.farmerName,lineTotal});
        order.totalAmount+=lineTotal;
        p.availableQuantity-=quantity;if(p.availableQuantity===0)p.status='OUT_OF_STOCK';
      }
      const result=[...groups.values()];
      for(const order of result){apiOrders.set(order.id,order);notify(user.id,order.id,'Order placed');notify(order.farmerIds[0],order.id,'New order received');}
      checkoutKeys.set(key,{signature,orders:result.map(o=>o.id)});
      return ok(result,201);
    }
    const id=url.slice(path.length+1).split('/')[0], o=apiOrders.get(id);
    if(!o||!scoped(o))return rejectApi(config,404,'Order not found');
    if(method==='get')return ok(o);
    if(method==='patch'){
      const target=body.status as OrderStatus;
      if(o.status===target)return ok(o);
      if(!nextOrderStatuses(o.status,user.role).includes(target))return rejectApi(config,409,'Cannot change status');
      if(target==='CANCELLED')for(const line of o.items){const p=apiProducts.get(line.productId)!;p.availableQuantity+=line.quantity;if(p.status!=='ARCHIVED')p.status='AVAILABLE';}
      o.status=target;o.updatedAt=new Date().toISOString();notify(o.buyerId,o.id,'Order status updated');if(role!=='farmer')notify(o.farmerIds[0],o.id,'Order status updated');
      return ok(o);
    }
  }
  if(url==='/notifications'||url.startsWith('/notifications/')){
    const user=users.find(u=>u.id===currentUserId);
    if(!user)return rejectApi(config,401,'Authentication required');
    const ok=(data:unknown)=>createResponse(config,{success:true,data});
    const mine=[...apiNotifications.values()].filter(n=>n.userId===user.id);
    if(method==='get')return ok(mine);
    if(csrfHeader!=='test-csrf')return rejectApi(config,403,'Missing CSRF');
    if(url==='/notifications/read-all'&&method==='patch'){mine.forEach(n=>n.isRead=true);return ok(null);}
    const id=url.split('/')[2],n=apiNotifications.get(id);
    if(!n||n.userId!==user.id)return rejectApi(config,404,'Notification not found');
    if(method==='patch')n.isRead=true;
    if(method==='delete')apiNotifications.delete(id);
    return ok(null);
  }

  if (url === '/categories' || url.startsWith('/categories/') || url === '/admin/categories' || url.startsWith('/admin/categories/')) {
    const admin = url.startsWith('/admin/');
    const path = admin ? '/admin/categories' : '/categories';
    const user = users.find(item => item.id === currentUserId);
    if (admin && !user) return rejectApi(config, 401, 'Authentication required');
    if (admin && (user?.role !== 'ADMIN' || user.status !== 'ACTIVE')) return rejectApi(config, 403, 'Forbidden');
    const ok = (data: unknown, status = 200) => createResponse(config, { success: true, data }, status);
    if (method === 'get' && url === path) return ok([...apiCategories.values()].map(c => categoryView(c, admin)));
    const existing = apiCategories.get(url.substring(path.length + 1));
    if (!admin && method === 'get') return existing ? ok(categoryView(existing, false)) : rejectApi(config, 404, 'Category not found');
    if (method !== 'get' && csrfHeader !== 'test-csrf') return rejectApi(config, 403, 'Missing CSRF');
    if (method === 'post' || method === 'patch') {
      if (method === 'patch' && !existing) return rejectApi(config, 404, 'Category not found');
      const body = parseData(config.data);
      const name = String(body.name ?? existing?.name ?? '').trim();
      if (!name) return rejectApi(config, 400, 'Category name is required');
      const duplicate = categoryByName(name);
      if (duplicate && duplicate.id !== existing?.id) return rejectApi(config, 409, 'A category with this name already exists');
      const category: Category = { id: existing?.id ?? randomUUID(), name, description: String(body.description ?? existing?.description ?? ''), iconName: String(body.iconName ?? existing?.iconName ?? 'Leaf'), productCount: 0 };
      if (existing) {
        for (const crop of apiCrops.values()) if (categoryKey(crop.category) === categoryKey(existing.name)) crop.category = name;
        for (const product of apiProducts.values()) if (categoryKey(product.category) === categoryKey(existing.name)) product.category = name;
      }
      apiCategories.set(category.id, category);
      return ok(categoryView(category, true), method === 'post' ? 201 : 200);
    }
    if (method === 'delete') {
      if (!existing) return rejectApi(config, 404, 'Category not found');
      if ([...apiCrops.values()].some(c => categoryKey(c.category) === categoryKey(existing.name))) return rejectApi(config, 409, 'Category is assigned to crop records');
      if ([...apiProducts.values()].some(p => categoryKey(p.category) === categoryKey(existing.name))) return rejectApi(config, 409, "Category is assigned to product listings");
      apiCategories.delete(existing.id);
      return ok(null);
    }
  }

  if (/^\/(?:farmer\/|admin\/)?products(?:\/|$)/.test(url)) {
    const admin = url.startsWith('/admin/'), farmer = url.startsWith('/farmer/');
    const path = admin ? '/admin/products' : farmer ? '/farmer/products' : '/products';
    const user = users.find(u => u.id === currentUserId);
    if ((admin || farmer) && !user) return rejectApi(config, 401, 'Authentication required');
    if ((admin || farmer) && (user?.role !== (admin ? 'ADMIN' : 'FARMER') || user?.status !== 'ACTIVE')) return rejectApi(config, 403, 'Forbidden');
    const ok = (data:unknown,status=200) => createResponse(config,{success:true,data},status);
    const scoped = (p:Product) => admin || (farmer ? p.farmerId === user?.id : visible(p));
    if (method === 'get' && url === path) {
      let rows = [...apiProducts.values()].filter(scoped).map(productView);
      if (!admin && !farmer) {
        const q = config.params ?? {};
        if (q.search) rows=rows.filter(p => [p.name,p.description,p.category,p.farmerName,p.district].some(v => v.toLowerCase().includes(String(q.search).toLowerCase())));
        if (q.category && q.category !== 'All') rows=rows.filter(p => categoryKey(p.category) === categoryKey(q.category));
        if (q.district && q.district !== 'All') rows=rows.filter(p => categoryKey(p.district) === categoryKey(q.district));
        if (q.minPrice !== undefined) rows=rows.filter(p => p.price >= q.minPrice);
        if (q.maxPrice !== undefined) rows=rows.filter(p => p.price <= q.maxPrice);
        if (q.isFeatured) rows=rows.filter(p => p.isFeatured);
        if (q.sort === 'price-low') rows.sort((a,b) => a.price-b.price);
        if (q.sort === 'price-high') rows.sort((a,b) => b.price-a.price);
      }
      return ok(rows);
    }
    const id=url.slice(path.length+1), existing=apiProducts.get(id);
    if (method === 'get') return existing && scoped(existing) ? ok(productView(existing)) : rejectApi(config,404,'Product not found');
    if (csrfHeader !== 'test-csrf') return rejectApi(config,403,'Missing CSRF');
    if (method !== 'post' && (!existing || !scoped(existing))) return rejectApi(config,404,'Product not found');
    const body=parseData(config.data);
    if (method === 'delete') {if([...apiOrders.values()].some(o=>o.items.some(i=>i.productId===id)))return rejectApi(config,409,'Product has order history; archive it instead');apiProducts.delete(id);return ok(null);}
    if (admin && existing && method === 'patch') {
      const updated={...existing};
      assert.equal('farmerId' in body,false);
      assert.equal('price' in body,false);
      if (typeof body.isFeatured === 'boolean') updated.isFeatured=body.isFeatured;
      if (body.status) {
        updated.moderationHidden = body.status === 'ARCHIVED';
        if (!updated.moderationHidden) updated.status=updated.availableQuantity>0?'AVAILABLE':'OUT_OF_STOCK';
      }
      apiProducts.set(id,updated);return ok(productView(updated));
    }
    if (farmer && (method === 'post' || method === 'patch')) {
      for (const key of ['id','farmerId','farmerName','farmName','district','location','rating','isFeatured','moderationHidden']) assert.equal(key in body,false);
      const updated={...existing,...body,id:existing?.id??randomUUID()} as Product;
      const f=apiFarms.get(updated.farmId);
      if (!f || f.farmerId !== user?.id) return rejectApi(config,404,'Farm not found');
      const category=categoryByName(updated.category);
      if (!category) return rejectApi(config,400,'Unknown category');
      if (!updated.name?.trim() || updated.price<=0 || updated.availableQuantity<0) return rejectApi(config,400,'Invalid product');
      const p:Product={...updated,category:category.name,farmerId:f.farmerId,farmerName:f.farmerName, farmName:f.name,district:f.district,location:f.city+', '+f.district,createdAt:existing?.createdAt??new Date().toISOString(),imageUrls:updated.imageUrls?.length?updated.imageUrls:['https://example.invalid/a.jpg'],status:updated.status==='ARCHIVED'?'ARCHIVED':updated.availableQuantity>0?'AVAILABLE':'OUT_OF_STOCK',isFeatured:existing?.isFeatured??false,moderationHidden:existing?.moderationHidden??false};
      apiProducts.set(p.id,p);return ok(productView(p),method==='post'?201:200);
    }
  }

  if (url === '/admin/farms' || url === '/farmer/farms' || url.startsWith('/farmer/farms/')) {
    const user = users.find(item => item.id === currentUserId);
    if (!user) return rejectApi(config, 401, 'Authentication required');
    if (user.status !== 'ACTIVE' || user.role !== (url === '/admin/farms' ? 'ADMIN' : 'FARMER')) {
      return rejectApi(config, 403, 'Forbidden');
    }
    const ok = (data: unknown, status = 200) => createResponse(config, { success: true, data }, status);
    if (url === '/admin/farms' && method === 'get') return ok([...apiFarms.values()].map(farmView));
    if (url === '/farmer/farms' && method === 'get') {
      return ok([...apiFarms.values()].filter(f => f.farmerId === user.id).map(farmView));
    }
    if (method !== 'get' && csrfHeader !== 'test-csrf') return rejectApi(config, 403, 'Missing CSRF');
    const body = parseData(config.data);
    // Ensure the real frontend never sends the user/owner fields.
    assert.equal('farmerId' in body, false);
    assert.equal('farmerName' in body, false);
    if (url === '/farmer/farms' && method === 'post') {
      if (!String(body.name ?? '').trim() || Number(body.landSize) <= 0) {
        return rejectApi(config, 400, 'Invalid farm');
      }
      const farm = {
        ...body,
        id: randomUUID(), farmerId: user.id, farmerName: user.firstName + ' ' + user.lastName,
        cropCount: 0, createdAt: '2026-12-30', imageUrl: body.imageUrl || '',
      } as Farm;
      apiFarms.set(farm.id, farm);
      return ok(farm, 201);
    }
    const id = url.substring('/farmer/farms/'.length);
    const existing = apiFarms.get(id);
    if (!existing || existing.farmerId !== user.id) return rejectApi(config, 404, 'Farm not found');
    if (method === 'get') return ok(farmView(existing));
    if (method === 'patch') {
      const updated = { ...existing, ...body };
      apiFarms.set(id, updated);
      return ok(farmView(updated));
    }
    if (method === 'delete') {
      if ([...apiProducts.values()].some(p => p.farmId === id)) return rejectApi(config, 409, "Remove product listings linked to this farm before deleting it");
      for (const [cropId, crop] of apiCrops) if (crop.farmId === id) apiCrops.delete(cropId);
      apiFarms.delete(id); return ok(null);
    }
  }

  if (url === '/farmer/crops' || url.startsWith('/farmer/crops/')) {
    const user = users.find(item => item.id === currentUserId);
    if (!user) return rejectApi(config, 401, 'Authentication required');
    if (user.status !== 'ACTIVE' || user.role !== 'FARMER') return rejectApi(config, 403, 'Forbidden');
    const ok = (data: unknown, status = 200) => createResponse(config, { success: true, data }, status);
    const isOwnedFarm = (farmId: string) => apiFarms.get(farmId)?.farmerId === user.id;
    if (url === '/farmer/crops' && method === 'get') {
      const farmId = config.params?.farmId;
      return ok([...apiCrops.values()].filter(c => isOwnedFarm(c.farmId) && (!farmId || c.farmId === farmId)).map(cropView));
    }
    if (method !== 'get' && csrfHeader !== 'test-csrf') return rejectApi(config, 403, 'Missing CSRF');
    const body = parseData(config.data);
    assert.equal('farmerId' in body, false);
    assert.equal('farmName' in body, false);
    if (url === '/farmer/crops' && method === 'post') {
      if (!isOwnedFarm(String(body.farmId))) return rejectApi(config, 404, 'Farm not found');
      if (!String(body.cropName ?? '').trim() || Number(body.quantity) <= 0 || String(body.expectedHarvestDate) < String(body.plantingDate)) return rejectApi(config, 400, 'Invalid crop');
      const category = categoryByName(String(body.category ?? ''));
      if (!category) return rejectApi(config, 400, 'Unknown category');
      const crop = { ...body, category: category.name, id: randomUUID(), farmName: '', farmerId: user.id } as unknown as Crop;
      apiCrops.set(crop.id, crop);
      return ok(cropView(crop), 201);
    }
    const id = url.substring('/farmer/crops/'.length);
    const existing = apiCrops.get(id);
    if (!existing || !isOwnedFarm(existing.farmId)) return rejectApi(config, 404, 'Crop not found');
    if (method === 'get') return ok(cropView(existing));
    if (method === 'patch') {
      if (body.farmId && !isOwnedFarm(String(body.farmId))) return rejectApi(config, 404, 'Farm not found');
      const updated = { ...existing, ...body };
      if (updated.quantity <= 0 || updated.expectedHarvestDate < updated.plantingDate) return rejectApi(config, 400, 'Invalid crop');
      const category = categoryByName(updated.category);
      if (!category) return rejectApi(config, 400, 'Unknown category');
      updated.category = category.name;
      apiCrops.set(id, updated);
      return ok(cropView(updated));
    }
    if (method === 'delete') { apiCrops.delete(id); return ok(null); }
  }

  if (method === 'post' && url === '/auth/login') {
    const body = parseData(config.data);
    const email = String(body.email).toLowerCase();
    const user = users.find((item) => item.email.toLowerCase() === email);
    const storedPassword = credentials[email];
    if (
      !user ||
      user.status === 'SUSPENDED' ||
      (storedPassword !== undefined ? storedPassword !== body.password : body.password !== 'password123')
    ) {
      return rejectApi(config, user?.status === 'SUSPENDED' ? 403 : 401,
        user?.status === 'SUSPENDED'
          ? 'Your account has been suspended'
          : 'Invalid email or password');
    }
    currentUserId = user.id;
    return createResponse(config, { success: true, message: 'Login successful', data: user });
  }

  if (method === 'post' && url === '/auth/register') {
    const body = parseData(config.data);
    const email = String(body.email).toLowerCase();
    if (body.role === 'ADMIN') {
      return rejectApi(config, 400, 'Public administrator registration is not allowed');
    }
    if (users.some((item) => item.email.toLowerCase() === email)) {
      return rejectApi(config, 409, 'An account with this email already exists');
    }
    const password = String(body.password);
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
      return rejectApi(config, 400, 'Password validation failed');
    }
    const user: User = {
      id: `user-${Date.now()}`,
      firstName: String(body.firstName),
      lastName: String(body.lastName),
      email,
      phone: String(body.phone),
      role: body.role as User['role'],
      district: 'Colombo',
      address: 'Not specified',
      status: 'ACTIVE',
      registeredAt: new Date().toISOString().split('T')[0],
    };
    users.push(user);
    credentials[email] = password;
    setStoredData(STORAGE_KEYS.USERS, users);
    setStoredData(STORAGE_KEYS.CREDENTIALS, credentials);
    return createResponse(config, { success: true, message: 'Account created', data: user }, 201);
  }

  if (method === 'patch' && url === '/users/me') {
    const body = parseData(config.data);
    const index = users.findIndex((item) => item.id === currentUserId);
    if (index === -1) {
      return rejectApi(config, 401, 'Authentication required');
    }
    const current = users[index];
    if(body.email!==undefined && String(body.email).trim().toLowerCase()!==current.email.toLowerCase())
      return rejectApi(config,400,"Changing the login email requires a verified account recovery flow");
    const updated: User = {
      ...current,
      firstName: body.firstName !== undefined ? String(body.firstName) : current.firstName,
      lastName: body.lastName !== undefined ? String(body.lastName) : current.lastName,
      email: body.email !== undefined ? String(body.email) : current.email,
      phone: body.phone !== undefined ? String(body.phone) : current.phone,
      district: body.district !== undefined ? String(body.district) : current.district,
      address: body.address !== undefined ? String(body.address) : current.address,
      avatarUrl: body.avatarUrl !== undefined ? String(body.avatarUrl) : current.avatarUrl,
    };
    users[index] = updated;
    setStoredData(STORAGE_KEYS.USERS, users);
    return createResponse(config, { success: true, message: 'Profile updated', data: updated });
  }

  if (method === 'post' && url === '/auth/change-password') {
    const body = parseData(config.data);
    const user = users.find((item) => item.id === currentUserId);
    if (!user || credentials[user.email.toLowerCase()] !== body.currentPassword) {
      return rejectApi(config, 400, 'Current password is incorrect');
    }
    credentials[user.email.toLowerCase()] = String(body.newPassword);
    setStoredData(STORAGE_KEYS.CREDENTIALS, credentials);
    currentUserId = null;
    return createResponse(config, { success: true, message: 'Password changed', data: null });
  }

  if (method === 'post' && url === '/auth/logout') {
    currentUserId = null;
    return createResponse(config, { success: true, message: 'Logout successful', data: null });
  }

  if (method === 'get' && url === '/auth/me') {
    const user = users.find((item) => item.id === currentUserId);
    if (!user) {
      return rejectApi(config, 401, 'Authentication required');
    }
    return createResponse(config, { success: true, message: 'Current user', data: user });
  }

  return rejectApi(config, 404, `Unhandled test API request: ${method} ${url}`);
};

axios.defaults.adapter = mockAdapter;
const { userService } = await import('../src/services/userService');
const { activityLogService } = await import('../src/services/activityLogService');

const { apiClient, markSessionChanged, subscribeSessionExpired } = await import('../src/services/apiClient');
const { passwordPolicyError } = await import('../src/utils/passwordPolicy');
const { buyerCartKey } = await import('../src/utils/storage');
const { marketPriceService } = await import('../src/services/marketPriceService');
const { farmerAnalyticsService } = await import('../src/services/farmerAnalyticsService');
const { reviewService } = await import('../src/services/reviewService');
const { favoritesService } = await import('../src/services/favoritesService');
const { authService } = await import('../src/services/authService');
const { farmService } = await import('../src/services/farmService');
const { cropService } = await import('../src/services/cropService');
const { productService } = await import('../src/services/productService');
const { orderService, nextOrderStatuses } = await import('../src/services/orderService');
const { notificationService } = await import('../src/services/notificationService');
const { categoryService } = await import('../src/services/categoryService');
apiClient.defaults.adapter = mockAdapter;

describe('AgriLink Service Integration & Cross-Role Workflows', () => {
  beforeEach(() => {
    currentUserId = null;
    apiFarms.clear();
    apiCrops.clear();
    apiProducts.clear();
    apiOrders.clear();
    apiNotifications.clear();
    apiReviews.clear();apiFavorites.clear();apiRates.clear();apiExpenses.clear();
    checkoutKeys.clear();
    apiAudits.length=0;
    mockLocalStorage.clear();
    initializeStorage();
    apiCategories.clear();
    for (const category of getStoredData<Category[]>(STORAGE_KEYS.CATEGORIES, [])) {
      const record = { ...category, id: randomUUID() };
      apiCategories.set(record.id, record);
    }
  });

  it('Auth: enforces password validation, suspension, and blocks ADMIN self-registration', async () => {
    const csrfRequestsBefore = csrfRequestCount;
    const farmer = await authService.login('farmer@agrilink.lk', 'password123');
    assert.equal(farmer.role, 'FARMER');

    await assert.rejects(() => authService.login('farmer@agrilink.lk', 'wrongpass'), /Invalid email or password/);
    await assert.rejects(() => authService.login('missing@agrilink.lk', 'password123'), /Invalid email or password/);

    await assert.rejects(
      () =>
        authService.register({
          firstName: 'Test',
          lastName: 'User',
          email: 'newuser@agrilink.lk',
          phone: '+94 77 000 1111',
          role: 'ADMIN',
          password: 'secretpass123',
        }),
      /not allowed/
    );

    const newUser = await authService.register({
      firstName: 'Test',
      lastName: 'User',
      email: 'newuser@agrilink.lk',
      phone: '+94 77 000 1111',
      role: 'BUYER',
      password: 'secretpass123',
    });
    assert.equal(newUser.role, 'BUYER');
    assert.ok(csrfRequestCount > csrfRequestsBefore);
    assert.equal(latestCsrfHeader, 'test-csrf');

    // Duplicate email rejected
    await assert.rejects(
      () =>
        authService.register({
          firstName: 'Dup',
          lastName: 'User',
          email: 'newuser@agrilink.lk',
          phone: '+94 77 000 2222',
          role: 'BUYER',
          password: 'secretpass123',
        }),
      /already exists/
    );

    const registeredSession = await authService.getCurrentUser();
    assert.notEqual(registeredSession?.id, newUser.id);
    await authService.login('newuser@agrilink.lk', 'secretpass123');
    // Self role escalation via updateProfile ignored
    const updated = await authService.updateProfile(newUser.id, { role: 'ADMIN', status: 'SUSPENDED', firstName: 'Renamed' });
    assert.equal(updated.firstName, 'Renamed');
    assert.equal(updated.role, 'BUYER');
    assert.equal(updated.status, 'ACTIVE');

    // Password change requires correct current password
    await assert.rejects(() => authService.changePassword(newUser.id, 'badcurrent', 'newpass123'), /incorrect/);
    await authService.changePassword(newUser.id, 'secretpass123', 'newpass123');
    assert.equal(await authService.getCurrentUser(), null);
    await assert.rejects(() => authService.login('newuser@agrilink.lk', 'secretpassword'), /Invalid email or password/);
    const relog = await authService.login('newuser@agrilink.lk', 'newpass123');
    assert.equal(relog.id, newUser.id);

    await authService.logout();
    assert.equal(await authService.getCurrentUser(), null);

    await authService.login('admin@agrilink.lk', 'password123');

    // Suspend blocks login and resetPassword
    await userService.updateUserStatus(newUser.id, 'SUSPENDED');
    await assert.rejects(() => authService.login('newuser@agrilink.lk', 'newpass123'), /suspended/);
    await assert.rejects(
      () => authService.resetPassword('newuser@agrilink.lk', 'resetpass123'),
      /unavailable/
    );
  });

  it('Security: registration stays separate, UTF-8 password policy and buyer cart keys', async () => {
    assert.equal(await authService.getCurrentUser(),null);
    const created=await authService.register({firstName:'New',lastName:'Buyer',email:'security@example.invalid',phone:'+94771234567',role:'BUYER',password:'valid123'});
    assert.equal(await authService.getCurrentUser(),null);
    assert.equal((await authService.login('security@example.invalid','valid123')).id,created.id);
    await assert.rejects(()=>authService.updateProfile(created.id,{email:'other@example.invalid'}),/verified account recovery/);
    assert.equal(passwordPolicyError('valid123'),null);
    assert.ok(passwordPolicyError('a'+'é'.repeat(36)+'1'));
    assert.ok(passwordPolicyError('onlyletters'));
    const a=buyerCartKey('buyer-a'),b=buyerCartKey('buyer-b');
    assert.notEqual(a,b);
    setStoredData(a,[{id:'cart-a'}]);setStoredData(b,[{id:'cart-b'}]);
    assert.deepEqual(getStoredData(a,[]),[{id:'cart-a'}]);
    assert.deepEqual(getStoredData(b,[]),[{id:'cart-b'}]);
  });

  it('Security: protected 401 invalidates only the current frontend session', async () => {
    let expired=0;
    const unsubscribe=subscribeSessionExpired(()=>expired++);
    const original=apiClient.defaults.adapter;
    try{
      await assert.rejects(()=>authService.login('missing@example.invalid','wrong123'),/Invalid email or password/);
      assert.equal(expired,0);
      apiClient.defaults.adapter=config=>rejectApi(config,401,'Session revoked');
      await assert.rejects(()=>userService.getAllUsers(),/Session revoked/);
      assert.equal(expired,1);
      let started!:()=>void, finish!:()=>void;
      const ready=new Promise<void>(r=>started=r), release=new Promise<void>(r=>finish=r);
      apiClient.defaults.adapter=async config=>{started();await release;return rejectApi(config,401,'Old request');};
      const pending=assert.rejects(()=>userService.getAllUsers(),/Old request/);
      await ready;
      markSessionChanged();
      finish();
      await pending;
      assert.equal(expired,1);
    } finally {apiClient.defaults.adapter=original;unsubscribe();}
  });

  it('Admin API: role checks, status whitelist, server audit and no browser fallback', async () => {
    const originalUsers=JSON.stringify(getStoredData(STORAGE_KEYS.USERS,[]));
    setStoredData(STORAGE_KEYS.ACTIVITY_LOGS,[{id:'forged-browser-event'}]);
    await assert.rejects(()=>userService.getAllUsers(),/Authentication required/);
    await assert.rejects(()=>activityLogService.getLogs(),/Authentication required/);
    const farmer=await authService.login('farmer@agrilink.lk','password123');
    await assert.rejects(()=>userService.updateUserStatus(farmer.id,'SUSPENDED'),/Forbidden/);
    await assert.rejects(()=>activityLogService.getLogs(),/Forbidden/);
    assert.equal(JSON.stringify(getStoredData(STORAGE_KEYS.USERS,[])),originalUsers);
    const admin=await authService.login('admin@agrilink.lk','password123');
    assert.ok((await userService.getAllUsers()).some(u=>u.id===farmer.id));
    assert.deepEqual(await activityLogService.getLogs(),[]);
    await assert.rejects(()=>userService.updateUserStatus(admin.id,'SUSPENDED'),/Administrator status/);
    await assert.rejects(()=>userService.updateUserStatus('missing','SUSPENDED'),/User not found/);
    assert.equal((await userService.updateUserStatus(farmer.id,'SUSPENDED')).status,'SUSPENDED');
    await userService.updateUserStatus(farmer.id,'SUSPENDED');
    assert.equal((await activityLogService.getLogs()).length,1);
    await userService.updateUserStatus(farmer.id,'ACTIVE');
    const logs=await activityLogService.getLogs();
    assert.equal(logs.length,2);
    assert.equal(logs[0].actorId,admin.id);
    assert.equal(logs[0].targetId,farmer.id);
    assert.equal(logs[0].action,'Activated user');
    assert.deepEqual(getStoredData(STORAGE_KEYS.ACTIVITY_LOGS,[]),[{id:'forged-browser-event'}]);
    const originalAdapter=apiClient.defaults.adapter;
    apiClient.defaults.adapter=config=>rejectApi(config,503,'Admin API unavailable');
    try {
      await assert.rejects(()=>userService.getAllUsers(),/Admin API unavailable/);
      await assert.rejects(()=>activityLogService.getLogs(),/Admin API unavailable/);
      await assert.rejects(()=>userService.updateUserStatus(farmer.id,'SUSPENDED'),/Admin API unavailable/);
    } finally { apiClient.defaults.adapter=originalAdapter; }
    assert.equal((await userService.getAllUsers()).find(u=>u.id===farmer.id)?.status,'ACTIVE');

  });

  it('Product API: farmer CRUD, marketplace filters, and admin moderation', async () => {
    const priorLegacy=JSON.stringify(getStoredData(STORAGE_KEYS.PRODUCTS, []));
    const priorOrders=JSON.stringify(getStoredData(STORAGE_KEYS.ORDERS, []));
    assert.deepEqual(await productService.getProducts(),[]);
    const farmer=await authService.login('farmer@agrilink.lk','password123');
    const farm=await farmService.createFarm({name:'Product Farm',description:'',district:'Kandy',city:'Kandy',address:'Street',landSize:1,landSizeUnit:'Acres'});
    const data={name:'QA Organic Tomatoes',description:'Fresh',category:'Vegetables',price:500,availableQuantity:10,unit:'kg',farmId:farm.id,farmerId:'forged',farmerName:'forged'};
    const product=await productService.createProduct(data);
    assert.equal(product.farmerId,farmer.id);
    assert.equal(product.farmName,'Product Farm');
    await assert.rejects(() => productService.createProduct({...data,category:'Missing'}),/Unknown category/);
    await assert.rejects(() => productService.updateProduct(product.id,{price:-1}),/Invalid product/);
    assert.equal((await productService.getProducts({search:'tomatoes',category:'vegetables',district:'kandy',minPrice:450,maxPrice:550})).length,1);
    assert.equal((await productService.getProducts({maxPrice:100})).length,0);
    assert.equal((await productService.updateProduct(product.id,{availableQuantity:0,status:'AVAILABLE'})).status,'OUT_OF_STOCK');
    assert.equal((await productService.updateProduct(product.id,{availableQuantity:10})).status,'AVAILABLE');
    await authService.login('saman@agrilink.lk','password123');
    assert.deepEqual(await productService.getFarmerProducts(),[]);
    assert.equal(await productService.getFarmerProductById(product.id),null);
    await assert.rejects(() => productService.deleteProduct(product.id),/Product not found/);
    const buyer=await authService.login('buyer@agrilink.lk','password123');
    await assert.rejects(() => productService.getFarmerProducts(),/Forbidden/);
    assert.deepEqual(await orderService.getOrders('BUYER',buyer.id),[]);
    await assert.rejects(() => reviewService.addReview(product.id,{rating:5,comment:'test'}),/Delivered purchase/);
    assert.equal((await productService.getProductById(product.id))?.availableQuantity,10);
    await authService.login('admin@agrilink.lk','password123');
    assert.equal((await productService.getAdminProducts()).length,1);
    await productService.moderateProduct(product.id,{isFeatured:true,status:'ARCHIVED'});
    assert.equal(await productService.getProductById(product.id),null);
    await authService.login('farmer@agrilink.lk','password123');
    const hidden=await productService.updateProduct(product.id,{status:'AVAILABLE',moderationHidden:false,isFeatured:false});
    assert.equal(hidden.status,'ARCHIVED');
    assert.equal(hidden.isFeatured,true);
    await authService.login('admin@agrilink.lk','password123');
    await productService.moderateProduct(product.id,{status:'AVAILABLE'});
    assert.equal((await productService.getProducts({isFeatured:true})).length,1);
    await productService.deleteAdminProduct(product.id);
    assert.equal(await productService.getProductById(product.id),null);
    assert.equal(JSON.stringify(getStoredData(STORAGE_KEYS.PRODUCTS,[])),priorLegacy);
    assert.equal(JSON.stringify(getStoredData(STORAGE_KEYS.ORDERS,[])),priorOrders);
  });

  it('Product API: API failure never falls back to legacy browser products', async () => {
    assert.ok(getStoredData<Product[]>(STORAGE_KEYS.PRODUCTS, []).length > 0);
    assert.equal(await productService.getProductById('prod-1'), null);
    const saved=apiClient.defaults.adapter;
    apiClient.defaults.adapter=(config)=>rejectApi(config,503,'Catalog unavailable');
    try {
      await assert.rejects(() => productService.getProducts(),/Catalog unavailable/);
      await assert.rejects(() => productService.getFarmerProducts(),/Catalog unavailable/);
    } finally {apiClient.defaults.adapter=saved;}
    assert.ok(getStoredData<Product[]>(STORAGE_KEYS.PRODUCTS, []).length > 0);
  });

  it('Order API: multi-farmer checkout, idempotency, scoping, notifications, cancel and stock release', async ()=>{
    const oldOrders=JSON.stringify(getStoredData(STORAGE_KEYS.ORDERS,[]));
    const oldProducts=JSON.stringify(getStoredData(STORAGE_KEYS.PRODUCTS,[]));
    const oldNotifications=JSON.stringify(getStoredData(STORAGE_KEYS.NOTIFICATIONS,[]));
    const farmInput={name:'Order Farm',description:'',district:'Kandy',city:'Kandy',address:'Street',landSize:1,landSizeUnit:'Acres' as const};
    const sellerA=await authService.login('farmer@agrilink.lk','password123');
    const farmA=await farmService.createFarm(farmInput);
    const productA=await productService.createProduct({name:'Order Beans',description:'',category:'Vegetables',price:250,availableQuantity:10,unit:'kg',farmId:farmA.id});
    const sellerB=await authService.login('saman@agrilink.lk','password123');
    const farmB=await farmService.createFarm(farmInput);
    const productB=await productService.createProduct({name:'Order Carrots',description:'',category:'Vegetables',price:150,availableQuantity:7,unit:'kg',farmId:farmB.id});
    const buyer=await authService.login('buyer@agrilink.lk','password123');
    const cartItems=[{product:productA,quantity:2},{product:productB,quantity:7}];
    const input={requestId:randomUUID(),deliveryName:'Buyer',phone:'+94 77 123 4567',district:'Colombo',address:'Street',cartItems};
    await assert.rejects(()=>orderService.createOrders({...input,requestId:randomUUID(),cartItems:[cartItems[0],{product:productB,quantity:8}]}),/Insufficient stock/);
    assert.equal((await productService.getProductById(productA.id))?.availableQuantity,10);
    await assert.rejects(()=>orderService.createOrders({...input,requestId:randomUUID(),cartItems:[{product:{...productA,price:1},quantity:2}]}),/Price or unit changed/);
    const orders=await orderService.createOrders(input);
    assert.equal(orders.length,2);
    const a=orders.find(o=>o.farmerIds.includes(sellerA.id))!,b=orders.find(o=>o.farmerIds.includes(sellerB.id))!;
    assert.equal(a.totalAmount,500);assert.equal(b.totalAmount,1050);
    assert.equal(a.buyerId,buyer.id);
    assert.equal((await productService.getProductById(productA.id))?.availableQuantity,8);
    assert.equal((await productService.getProductById(productB.id))?.status,'OUT_OF_STOCK');
    assert.deepEqual((await orderService.createOrders(input)).map(o=>o.id),orders.map(o=>o.id));
    await assert.rejects(()=>orderService.createOrders({...input,address:'changed'}),/different details/);
    assert.equal((await orderService.getOrders('BUYER',buyer.id)).length,2);
    await assert.rejects(()=>orderService.updateOrderStatus(a.id,'DELIVERED','BUYER'),/Cannot change status/);
    const buyerNotifs=await notificationService.getNotifications(buyer.id);
    assert.equal(buyerNotifs.length,2);
    await authService.login('farmer@agrilink.lk','password123');
    assert.equal((await orderService.getOrders('FARMER',sellerA.id)).length,1);
    assert.equal(await orderService.getOrderById(b.id,'FARMER'),null);
    await assert.rejects(()=>orderService.updateOrderStatus(b.id,'CANCELLED','FARMER'),/Order not found/);
    await assert.rejects(()=>notificationService.markAsRead(buyerNotifs[0].id),/Notification not found/);
    const mine=await notificationService.getNotifications(sellerA.id);
    await notificationService.markAsRead(mine[0].id);
    assert.equal((await notificationService.getNotifications(sellerA.id))[0].isRead,true);
    await assert.rejects(()=>productService.deleteProduct(productA.id),/order history/);
    for(const st of ['CONFIRMED','PROCESSING','READY_FOR_DELIVERY','DELIVERED'] as const)await orderService.updateOrderStatus(a.id,st,'FARMER');
    await assert.rejects(()=>orderService.updateOrderStatus(a.id,'CANCELLED','FARMER'),/Cannot change status/);
    await authService.login('buyer@agrilink.lk','password123');
    await orderService.updateOrderStatus(b.id,'CANCELLED','BUYER');
    await orderService.updateOrderStatus(b.id,'CANCELLED','BUYER');
    assert.equal((await productService.getProductById(productB.id))?.availableQuantity,7);
    assert.equal((await productService.getProductById(productA.id))?.availableQuantity,8);
    await authService.login('admin@agrilink.lk','password123');
    assert.equal((await orderService.getOrders('ADMIN')).length,2);
    assert.equal(JSON.stringify(getStoredData(STORAGE_KEYS.ORDERS,[])),oldOrders);
    assert.equal(JSON.stringify(getStoredData(STORAGE_KEYS.PRODUCTS,[])),oldProducts);
    assert.equal(JSON.stringify(getStoredData(STORAGE_KEYS.NOTIFICATIONS,[])),oldNotifications);
  });

  it('Order API: order history fails closed when backend is unavailable',async()=>{
    await authService.login('buyer@agrilink.lk','password123');
    const saved=apiClient.defaults.adapter;
    apiClient.defaults.adapter=config=>rejectApi(config,503,'Order API unavailable');
    try{await assert.rejects(()=>orderService.getOrders('BUYER'),/Order API unavailable/);}
    finally{apiClient.defaults.adapter=saved;}
  });

  it('Farm & Category Integrity: dynamic counts, rename sync, and delete cascade', async () => {
    await authService.login('farmer@agrilink.lk', 'password123');
    const farm = await farmService.createFarm({
      name: 'Cascade Test Farm',
      description: 'Test',
      district: 'Kandy',
      city: 'Peradeniya',
      address: 'Test Rd',
      landSize: 2,
      landSizeUnit: 'Acres',
      farmerId: 'user-farmer-1',
      farmerName: 'Kamal Perera',
    });

    await cropService.createCrop({
      cropName: 'Test Beans',
      farmId: farm.id,
      farmName: farm.name,
      farmerId: 'user-farmer-1',
      category: 'Vegetables',
      plantingDate: '2026-01-01',
      expectedHarvestDate: '2026-03-01',
      quantity: 200,
      unit: 'kg',
      status: 'PLANTED',
    });

    const prod = await productService.createProduct({
      name: 'Cascade Beans',
      description: 'Fresh',
      category: 'Vegetables',
      price: 300,
      availableQuantity: 50,
      unit: 'kg',
      farmId: farm.id,
      farmerId: 'user-farmer-1',
      farmerName: 'Kamal Perera',
    });

    assert.equal((await farmService.getFarmById(farm.id))?.cropCount, 1);
    await farmService.updateFarm(farm.id, { name: 'Renamed Test Farm' });
    const syncedProd = await productService.getProductById(prod.id);
    assert.equal(syncedProd?.farmName, 'Renamed Test Farm');
    assert.equal((await cropService.getCrops(undefined, farm.id))[0].farmName, 'Renamed Test Farm');

    const catsBefore = await categoryService.getCategories();
    const vegBefore = catsBefore.find((c) => c.name === 'Vegetables')!;
    assert.equal(vegBefore.productCount, 1); // persisted listing only

    await authService.login('admin@agrilink.lk', 'password123');
    assert.equal((await categoryService.getAdminCategories()).find(c => c.id === vegBefore.id)?.cropCount, 1);
    await categoryService.updateCategory(vegBefore.id, 'Fresh Vegetables', vegBefore.description);
    const renamedCatProd = await productService.getProductById(prod.id);
    assert.equal(renamedCatProd?.category, 'Fresh Vegetables');

    await authService.login('farmer@agrilink.lk', 'password123');
    assert.equal((await cropService.getCrops(undefined, farm.id))[0].category, 'Fresh Vegetables');
    // A linked persisted product protects both its farm and category.
    await assert.rejects(() => farmService.deleteFarm(farm.id),/Remove product listings/);
    await authService.login('admin@agrilink.lk','password123');
    await assert.rejects(() => categoryService.deleteCategory(vegBefore.id),/assigned to crop/);
    await authService.login('farmer@agrilink.lk','password123');
    await productService.deleteProduct(prod.id);
    await farmService.deleteFarm(farm.id);
    const farmCrops = await cropService.getCrops(undefined, farm.id);
    assert.equal(farmCrops.length, 0);
    assert.equal(await productService.getProductById(prod.id), null);
    assert.equal(await farmService.getFarmById(farm.id), null);
  });

  it('Farm API: authenticated scope, admin read, ownership whitelist and no local fallback', async () => {
    const farmer = await authService.login('farmer@agrilink.lk', 'password123');
    assert.deepEqual(await farmService.getFarms(farmer.id), []);
    const farm = await farmService.createFarm({
      name: 'API farm', description: '', district: 'Kandy', city: 'Kandy',
      address: 'Test street', landSize: 1, landSizeUnit: 'Acres',
      farmerId: 'forged-owner', farmerName: 'Forged',
    });
    assert.equal(farm.farmerId, farmer.id);
    assert.equal((await farmService.getFarms(farmer.id))[0].id, farm.id);
    assert.equal((await farmService.updateFarm(farm.id, { name: 'Updated', farmerId: 'forged-owner' })).farmerId, farmer.id);
    await authService.login('saman@agrilink.lk', 'password123');
    assert.deepEqual(await farmService.getFarms(), []);
    assert.equal(await farmService.getFarmById(farm.id), null);
    await assert.rejects(() => farmService.updateFarm(farm.id, { name: 'Unauthorized' }), /Farm not found/);
    await assert.rejects(() => farmService.deleteFarm(farm.id), /Farm not found/);
    await authService.login('admin@agrilink.lk', 'password123');
    assert.equal((await farmService.getAdminFarms())[0].name, 'Updated');
    await authService.login('buyer@agrilink.lk', 'password123');
    await assert.rejects(() => farmService.getFarms(), /Forbidden/);
    await assert.rejects(() => farmService.getAdminFarms(), /Forbidden/);
    await authService.logout();
    await assert.rejects(() => farmService.getFarms(), /Authentication required/);
    assert.equal(apiFarms.has(farm.id), true);
  });

  it('Crop API: ownership, filtering, validation, database-derived counts, and no browser fallback', async () => {
    const originalLegacyCrops = JSON.stringify(getStoredData(STORAGE_KEYS.CROPS, []));
    const farmer = await authService.login('farmer@agrilink.lk', 'password123');
    assert.deepEqual(await cropService.getCrops(farmer.id), []);
    const farm = await farmService.createFarm({ name: 'Crop Farm', description: '', district: 'Kandy', city: 'Kandy',
      address: 'Test road', landSize: 2, landSizeUnit: 'Acres' });
    const input = { cropName: 'Beans', farmId: farm.id, farmName: 'Forged', farmerId: 'forged',
      category: 'Vegetables', plantingDate: '2026-01-01', expectedHarvestDate: '2026-03-01',
      quantity: 20, unit: 'kg', status: 'PLANTED' as const };
    const crop = await cropService.createCrop(input);
    assert.equal(crop.farmName, 'Crop Farm');
    assert.equal(crop.farmerId, farmer.id);
    assert.equal((await cropService.getCrops(undefined, farm.id))[0].id, crop.id);
    assert.equal((await farmService.getFarmById(farm.id))?.cropCount, 1);
    assert.equal((await farmService.getFarms(farmer.id))[0].cropCount, 1);
    assert.equal((await cropService.updateCrop(crop.id, { status: 'GROWING', farmerId: 'forged' })).status, 'GROWING');
    await assert.rejects(() => cropService.updateCrop(crop.id, { expectedHarvestDate: '2025-01-01' }), /Invalid crop/);
    await authService.login('saman@agrilink.lk', 'password123');
    assert.deepEqual(await cropService.getCrops(undefined, farm.id), []);
    assert.equal(await cropService.getCropById(crop.id), null);
    await assert.rejects(() => cropService.createCrop(input), /Farm not found/);
    await assert.rejects(() => cropService.deleteCrop(crop.id), /Crop not found/);
    await authService.login('buyer@agrilink.lk', 'password123');
    await assert.rejects(() => cropService.getCrops(), /Forbidden/);
    await authService.logout();
    await assert.rejects(() => cropService.getCrops(), /Authentication required/);
    await authService.login('farmer@agrilink.lk', 'password123');
    await cropService.deleteCrop(crop.id);
    assert.equal(await cropService.getCropById(crop.id), null);
    assert.equal((await farmService.getFarmById(farm.id))?.cropCount, 0);
    assert.equal(JSON.stringify(getStoredData(STORAGE_KEYS.CROPS, [])), originalLegacyCrops);
  });

  it('Category API: public catalog, admin CRUD, duplicate protection, crop integrity and no browser fallback', async () => {
    const legacy = JSON.stringify(getStoredData(STORAGE_KEYS.CATEGORIES, []));
    assert.ok((await categoryService.getCategories()).length > 0);
    assert.equal((await categoryService.getCategories())[0].cropCount, undefined);
    await assert.rejects(() => categoryService.getAdminCategories(), /Authentication required/);
    await authService.login('farmer@agrilink.lk', 'password123');
    await assert.rejects(() => categoryService.createCategory('Custom', ''), /Forbidden/);
    await authService.login('admin@agrilink.lk', 'password123');
    const created = await categoryService.createCategory('  Custom  ', 'test');
    assert.equal(created.name, 'Custom');
    await assert.rejects(() => categoryService.createCategory('CUSTOM', ''), /already exists/);
    await authService.login('farmer@agrilink.lk', 'password123');
    const farm = await farmService.createFarm({name: 'Test category farm', description: '', district: 'Kandy', city: 'Kandy', address: 'Street', landSize: 1, landSizeUnit: 'Acres'});
    const input = {cropName: 'Beans', farmId: farm.id, category: 'Custom', plantingDate: '2026-01-01', expectedHarvestDate: '2026-02-01', quantity: 1, unit: 'kg', status: 'PLANTED' as const};
    await assert.rejects(() => cropService.createCrop({...input, category: 'Missing'}), /Unknown category/);
    const crop = await cropService.createCrop(input);
    await authService.login('admin@agrilink.lk', 'password123');
    assert.equal((await categoryService.getAdminCategories()).find(c => c.id === created.id)?.cropCount, 1);
    await assert.rejects(() => categoryService.deleteCategory(created.id), /assigned to crop/);
    const updated = await categoryService.updateCategory(created.id, 'New Custom', 'updated');
    assert.equal(updated.id, created.id);
    await authService.login('farmer@agrilink.lk', 'password123');
    assert.equal((await cropService.getCropById(crop.id))?.category, 'New Custom');
    await cropService.deleteCrop(crop.id);
    await authService.login('admin@agrilink.lk', 'password123');
    await categoryService.deleteCategory(created.id);
    assert.equal((await categoryService.getCategories()).some(c => c.id === created.id), false);
    assert.equal(JSON.stringify(getStoredData(STORAGE_KEYS.CATEGORIES, [])), legacy);
  });

  it('Review and Favorites API: verified purchases, rating aggregates, ownership and persistence',async()=>{
    const legacyReviews=JSON.stringify(getStoredData(STORAGE_KEYS.REVIEWS,[]));
    const legacyFavorites=JSON.stringify(getStoredData(STORAGE_KEYS.FAVORITES,{}));
    await authService.login('farmer@agrilink.lk','password123');
    const farm=await farmService.createFarm({name:'Review farm',description:'',district:'Kandy',city:'Kandy',address:'Street',landSize:1,landSizeUnit:'Acres'});
    const product=await productService.createProduct({name:'Review beans',description:'',category:'Vegetables',price:250,availableQuantity:10,unit:'kg',farmId:farm.id});
    await authService.login('buyer@agrilink.lk','password123');
    assert.deepEqual(await favoritesService.getFavoriteIds(),[]);
    await favoritesService.setFavorite(product.id,true);
    await favoritesService.setFavorite(product.id,true);
    assert.deepEqual(await favoritesService.getFavoriteIds(),[product.id]);
    assert.equal((await reviewService.getEligibility(product.id)).eligible,false);
    await assert.rejects(()=>reviewService.addReview(product.id,{rating:4,comment:'Fresh'}),/Delivered purchase/);
    const [order]=await orderService.createOrders({requestId:randomUUID(),deliveryName:'Buyer',phone:'+94 77 123 4567',district:'Colombo',address:'Street',cartItems:[{product,quantity:1}]});
    await assert.rejects(()=>reviewService.addReview(product.id,{rating:4,comment:'Fresh'}),/Delivered purchase/);
    await authService.login('farmer@agrilink.lk','password123');
    await assert.rejects(()=>favoritesService.getFavoriteIds(),/Forbidden/);
    for(const status of ['CONFIRMED','PROCESSING','READY_FOR_DELIVERY','DELIVERED'] as const)await orderService.updateOrderStatus(order.id,status,'FARMER');
    await authService.login('buyer@agrilink.lk','password123');
    assert.deepEqual(await favoritesService.getFavoriteIds(),[product.id]);
    assert.equal((await reviewService.getEligibility(product.id)).eligible,true);
    await assert.rejects(()=>reviewService.addReview(product.id,{rating:1.5,comment:'Fresh'}),/Invalid review/);
    const rev=await reviewService.addReview(product.id,{rating:4,comment:'Fresh'});
    assert.equal(rev.verifiedPurchase,true);
    assert.equal('buyerId' in rev,false);
    assert.equal((await productService.getProductById(product.id))?.rating,4);
    await assert.rejects(()=>reviewService.addReview(product.id,{rating:5,comment:'Duplicate'}),/Already reviewed/);
    await reviewService.updateReview(product.id,{rating:5,comment:'Updated'});
    assert.equal((await productService.getProductById(product.id))?.rating,5);
    await authService.register({firstName:'Other',lastName:'Buyer',email:'otherreview@test.lk',phone:'+94 77 000 1111',role:'BUYER',password:'password123'});
    await authService.login('otherreview@test.lk','password123');
    assert.deepEqual(await favoritesService.getFavoriteIds(),[]);
    assert.equal((await reviewService.getEligibility(product.id)).review,null);
    await assert.rejects(()=>reviewService.deleteOwnReview(product.id),/Review not found/);
    await assert.rejects(()=>reviewService.deleteAdminReview(rev.id),/Forbidden/);
    await authService.login('admin@agrilink.lk','password123');
    await reviewService.deleteAdminReview(rev.id);
    assert.deepEqual(await reviewService.getReviewsByProduct(product.id),[]);
    assert.equal((await productService.getProductById(product.id))?.rating,null);
    await productService.moderateProduct(product.id,{status:'ARCHIVED'});
    await authService.login('buyer@agrilink.lk','password123');
    assert.deepEqual(await favoritesService.getFavoriteIds(),[]);
    await assert.rejects(()=>reviewService.getReviewsByProduct(product.id),/Product not found/);
    await favoritesService.setFavorite(product.id,false);
    await favoritesService.setFavorite(product.id,false);
    assert.equal(JSON.stringify(getStoredData(STORAGE_KEYS.REVIEWS,[])),legacyReviews);
    assert.equal(JSON.stringify(getStoredData(STORAGE_KEYS.FAVORITES,{})),legacyFavorites);
  });

  it('Review and Favorites API: errors never fall back to browser demo data',async()=>{
    const previous=apiClient.defaults.adapter;
    apiClient.defaults.adapter=config=>rejectApi(config,503,'Engagement API unavailable');
    try {
      await assert.rejects(()=>reviewService.getReviewsByProduct('prod-1'),/Engagement API unavailable/);
      await assert.rejects(()=>favoritesService.getFavoriteIds(),/Engagement API unavailable/);
    }finally{apiClient.defaults.adapter=previous;}
  });

  it('Market Prices API: admin-authorized manual rates, actual history and public filtering',async()=>{
    const legacy=JSON.stringify(getStoredData(STORAGE_KEYS.MARKET_PRICES,[]));
    assert.deepEqual(await marketPriceService.getMarketPrices(),[]);
    const fields={cropName:'Fresh Carrots',cropCategory:'Vegetables' as const,economicCentre:'Dambulla' as const,district:'Kandy',unit:'kg',imageUrl:'',wholesalePrice:310,retailMarketPrice:380,agriLinkDirectPrice:280};
    await authService.login('farmer@agrilink.lk','password123');
    await assert.rejects(()=>marketPriceService.createMarketPrice(fields),/Forbidden/);
    await authService.login('admin@agrilink.lk','password123');
    const rate=await marketPriceService.createMarketPrice(fields);
    assert.equal(rate.source,'MANUAL_ADMIN');assert.equal(rate.history.length,1);
    await assert.rejects(()=>marketPriceService.createMarketPrice({...fields,cropName:'fresh carrots'}),/already exists/);
    await assert.rejects(()=>marketPriceService.updateMarketPrice(rate.id,{wholesalePrice:-1}),/Invalid price/);
    await assert.rejects(()=>marketPriceService.updateMarketPrice(rate.id,{unit:'nut'}),/immutable/);
    const updated=await marketPriceService.updateMarketPrice(rate.id,{wholesalePrice:350,...{trend:'DOWN',priceChange:999}});
    assert.equal(updated.priceChange,40);assert.equal(updated.trend,'UP');
    assert.deepEqual(updated.history.map(p=>p.price),[310,350]);
    assert.equal((await marketPriceService.getMarketPrices({economicCentre:'Dambulla',search:'carrot'})).length,1);
    assert.equal((await marketPriceService.getMarketPrices({economicCentre:'Jaffna'})).length,0);
    assert.equal((await marketPriceService.updateMarketPrice(rate.id,{wholesalePrice:350})).history.length,2);
    await authService.logout();
    assert.equal((await marketPriceService.getMarketPriceById(rate.id))?.wholesalePrice,350);
    await authService.login('admin@agrilink.lk','password123');
    await marketPriceService.deleteMarketPrice(rate.id);
    assert.deepEqual(await marketPriceService.getMarketPrices(),[]);
    assert.equal(JSON.stringify(getStoredData(STORAGE_KEYS.MARKET_PRICES,[])),legacy);
  });

  it('Farmer analytics API: real delivered sales, pending value, scoped expenses and archived crop history',async()=>{
    const oldExpenses=JSON.stringify(getStoredData(STORAGE_KEYS.EXPENSES,[]));
    const a=await authService.login('farmer@agrilink.lk','password123');
    const farm=await farmService.createFarm({name:'Analytics farm',description:'',district:'Kandy',city:'Kandy',address:'Street',landSize:1,landSizeUnit:'Acres'});
    const crop=await cropService.createCrop({farmId:farm.id,cropName:'Carrots',category:'Vegetables',plantingDate:'2026-01-01',expectedHarvestDate:'2026-02-01',quantity:10,unit:'kg',status:'GROWING',notes:''});
    const product=await productService.createProduct({farmId:farm.id,name:'Carrot pack',description:'',category:'Vegetables',price:250,availableQuantity:10,unit:'kg'});
    const expense=await farmerAnalyticsService.addExpenseLog({cropId:crop.id,category:'Seeds & Fertilizer',amount:125,notes:'Seeds',...{farmerId:'forged',cropName:'forged'}});
    assert.equal(expense.farmerId,a.id);assert.equal(expense.cropName,'Carrots');
    const initial=await farmerAnalyticsService.getAnalytics(a.id);
    assert.equal(initial.overview.totalExpenses,125);assert.equal(initial.overview.netContribution,-125);assert.equal(initial.overview.contributionMarginPercent,null);
    await authService.login('saman@agrilink.lk','password123');
    assert.equal((await farmerAnalyticsService.getAnalytics()).expenses.length,0);
    await assert.rejects(()=>farmerAnalyticsService.addExpenseLog({cropId:crop.id,category:'Seeds & Fertilizer',amount:1}),/Crop not found/);
    await assert.rejects(()=>farmerAnalyticsService.deleteExpenseLog(expense.id),/Expense not found/);
    await authService.login('buyer@agrilink.lk','password123');
    await assert.rejects(()=>farmerAnalyticsService.getAnalytics(),/Forbidden/);
    const checkout={requestId:randomUUID(),deliveryName:'Buyer',phone:'+94 77 123 4567',district:'Colombo',address:'Street',cartItems:[{product,quantity:2}]};
    const [delivered]=await orderService.createOrders(checkout);
    await orderService.createOrders({...checkout,requestId:randomUUID()});
    const [cancelled]=await orderService.createOrders({...checkout,requestId:randomUUID()});
    await orderService.updateOrderStatus(cancelled.id,'CANCELLED','BUYER');
    await authService.login('farmer@agrilink.lk','password123');
    assert.equal((await farmerAnalyticsService.getAnalytics()).overview.totalRevenue,0);
    for(const status of ['CONFIRMED','PROCESSING','READY_FOR_DELIVERY','DELIVERED'] as const)await orderService.updateOrderStatus(delivered.id,status,'FARMER');
    const actual=await farmerAnalyticsService.getAnalytics(a.id);
    assert.equal(actual.overview.totalRevenue,500);assert.equal(actual.overview.pendingOrderValue,500);assert.equal(actual.overview.netContribution,375);
    assert.equal(actual.overview.contributionMarginPercent,75);assert.equal(actual.productSales[0].quantity,2);
    await cropService.deleteCrop(crop.id);
    const after=await farmerAnalyticsService.getAnalytics();
    assert.equal(after.expenses[0].cropId,null);assert.equal(after.overview.totalExpenses,125);assert.equal(after.crops.length,0);
    await farmerAnalyticsService.deleteExpenseLog(expense.id);
    assert.equal((await farmerAnalyticsService.getAnalytics()).overview.totalExpenses,0);
    assert.equal(JSON.stringify(getStoredData(STORAGE_KEYS.EXPENSES,[])),oldExpenses);
  });

  it('Market prices and analytics APIs fail closed without browser demo fallback',async()=>{
    const prior=apiClient.defaults.adapter;
    apiClient.defaults.adapter=config=>rejectApi(config,503,'Analytics unavailable');
    try{await assert.rejects(()=>marketPriceService.getMarketPrices(),/Analytics unavailable/);await assert.rejects(()=>farmerAnalyticsService.getAnalytics(),/Analytics unavailable/);}
    finally{apiClient.defaults.adapter=prior;}
  });
});
