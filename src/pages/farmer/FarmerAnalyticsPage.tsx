import { useEffect, useState } from 'react';
import { farmerAnalyticsService, type FarmerAnalytics } from '../../services/farmerAnalyticsService';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { LogExpenseModal } from '../../components/farmer/LogExpenseModal';
import { LoadingSpinner } from '../../components/feedback/LoadingSpinner';
import { Button } from '../../components/common/Button';
import { BarChart3, DollarSign, Receipt, Sprout, ShoppingBag, PlusCircle, Trash2 } from 'lucide-react';

const money=(n:number)=>`Rs. ${n.toLocaleString('en-LK',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
export const FarmerAnalyticsPage=()=>{
  const {user}=useAuth();
  const {showToast}=useNotifications();
  const [data,setData]=useState<FarmerAnalytics|null>(null);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState<string|null>(null);
  const [isLogModalOpen,setIsLogModalOpen]=useState(false);
  const [reload,setReload]=useState(0);
  const [deleting,setDeleting]=useState<string|null>(null);
  useEffect(()=>{
    let active=true;
    setLoading(true);setError(null);setData(null);
    if(!user){setLoading(false);return;}
    farmerAnalyticsService.getAnalytics(user.id)
      .then(snapshot=>{if(active)setData(snapshot);})
      .catch(e=>{if(active)setError(e instanceof Error?e.message:'Unable to load analytics');})
      .finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[user?.id,reload]);
  const removeExpense=async(id:string)=>{
    if(!window.confirm('Remove this expense from your recorded costs?'))return;
    setDeleting(id);
    try{await farmerAnalyticsService.deleteExpenseLog(id);showToast('Expense removed','success');setReload(n=>n+1);}
    catch(err){showToast(err instanceof Error?err.message:'Unable to remove expense','error');}
    finally{setDeleting(null);}
  };
  if(loading)return <LoadingSpinner fullPage message="Calculating database-backed farm analytics..."/>;
  if(error||!data)return <div role="alert" className="rounded-2xl bg-red-50 border border-red-200 p-6 text-red-800 space-y-3"><p>{error||'Analytics are unavailable.'}</p><Button variant="outline" onClick={()=>setReload(n=>n+1)}>Retry</Button></div>;
  const {overview,crops,expenses,productSales}=data;
  return <div className="space-y-7 pb-12">
    <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-5">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 flex items-center gap-2"><BarChart3 className="w-7 h-7 text-emerald-700"/> Farm Sales & Expenses</h1>
        <p className="text-sm text-slate-500 mt-1">Delivered marketplace sales and cultivation expenses recorded for your account.</p>
      </div>
      <Button disabled={!crops.length} onClick={()=>setIsLogModalOpen(true)} leftIcon={<PlusCircle className="w-4 h-4"/>}>Log Cultivation Expense</Button>
    </header>
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      {[
        {label:'Delivered order value',value:money(overview.totalRevenue),detail:`${overview.deliveredOrders} delivered out of ${overview.totalOrders} orders`,icon:DollarSign},
        {label:'Recorded cultivation costs',value:money(overview.totalExpenses),detail:`${expenses.length} recorded expense entries`,icon:Receipt},
        {label:'Net recorded contribution',value:money(overview.netContribution),detail:overview.contributionMarginPercent==null?'Margin unavailable without sales':`${overview.contributionMarginPercent}% of delivered order value`,icon:BarChart3},
        {label:'Pending order value',value:money(overview.pendingOrderValue),detail:'Not included in delivered revenue',icon:ShoppingBag}
      ].map(({label,value,detail,icon:Icon},i)=><div key={label} className={`rounded-2xl border p-5 space-y-2 ${i===2?'bg-emerald-900 border-emerald-900 text-white':'bg-white border-slate-200 text-slate-900'}`}>
        <div className="flex justify-between items-center gap-2"><span className={`text-xs font-bold ${i===2?'text-emerald-200':'text-slate-500'}`}>{label}</span><Icon className={`w-5 h-5 ${i===2?'text-emerald-200':'text-emerald-700'}`}/></div>
        <p className="text-2xl font-extrabold break-words">{value}</p>
        <p className={`text-xs ${i===2?'text-emerald-100':'text-slate-500'}`}>{detail}</p>
      </div>)}
    </div>
    <div className="rounded-xl border border-amber-200 bg-amber-50 text-amber-900 p-4 text-sm">
      Delivered order value is not payment confirmation. Contribution subtracts logged costs only, not all business profit. Product sales are not attributed to individual crop fields because there is no verified crop-to-product link.
    </div>
    <section className="bg-white rounded-2xl border border-slate-200 p-5">
      <h2 className="font-bold text-slate-900 text-lg flex gap-2 items-center"><ShoppingBag className="w-5 h-5 text-emerald-700"/> Delivered sales by product</h2>
      {productSales.length===0?<p className="py-6 text-sm text-slate-500">No delivered marketplace orders yet.</p>:<div className="overflow-x-auto mt-4"><table className="w-full text-left text-sm">
        <thead className="text-xs text-slate-500 bg-slate-50"><tr><th className="p-3">Product</th><th className="p-3">Sold quantity</th><th className="p-3 text-right">Delivered value</th></tr></thead>
        <tbody className="divide-y divide-slate-100">{productSales.map(p=><tr key={p.productId}><td className="p-3 font-semibold">{p.productName}</td><td className="p-3">{p.quantity.toLocaleString()} {p.unit}</td><td className="p-3 text-right font-bold text-emerald-700">{money(p.totalRevenue)}</td></tr>)}</tbody>
      </table></div>}
    </section>
    <section className="space-y-4">
      <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2"><Sprout className="w-5 h-5 text-emerald-700"/> Crop costs <span className="text-xs font-medium text-slate-500">({overview.activeCropsCount} active crops)</span></h2>
      {!crops.length?<div className="bg-white rounded-2xl border border-dashed border-slate-200 text-sm text-slate-500 p-6">Create a crop first to record its cultivation expenses.</div>:<div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {crops.map(c=><article key={c.cropId} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <div className="flex justify-between gap-2"><div><h3 className="font-bold text-slate-900">{c.cropName}</h3><p className="text-xs text-slate-500">{c.farmName} · {c.status.replaceAll('_',' ')}</p></div><Sprout className="w-5 h-5 text-emerald-600"/></div>
          <p className="text-xs text-slate-500">Recorded crop quantity: {c.recordedQuantity.toLocaleString()} {c.unit}</p>
          <div className="text-2xl font-extrabold text-slate-900">{money(c.totalExpenses)}</div>
          {Object.entries(c.expensesByCategory).length===0?<p className="text-xs text-slate-500">No expenses recorded for this crop.</p>:<div className="space-y-2">
            {Object.entries(c.expensesByCategory).map(([label,amount])=><div key={label} className="space-y-1"><div className="flex items-center justify-between text-xs gap-2"><span>{label}</span><span className="font-semibold">{money(amount)}</span></div><div className="h-2 rounded-full bg-slate-100 overflow-hidden"><div className="h-full bg-emerald-600 rounded-full" style={{width:`${c.totalExpenses>0?amount/c.totalExpenses*100:0}%`}}/></div></div>)}
          </div>}
        </article>)}
      </div>}
    </section>
    <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
      <div className="p-5 border-b border-slate-200 flex justify-between gap-2 items-center"><h2 className="font-bold text-slate-900 flex gap-2 items-center"><Receipt className="w-5 h-5 text-emerald-700"/> Expense ledger ({expenses.length})</h2><Button size="sm" variant="outline" disabled={!crops.length} onClick={()=>setIsLogModalOpen(true)}>Record Expense</Button></div>
      {expenses.length===0?<p className="p-6 text-sm text-slate-500">No cultivation expenses recorded.</p>:<div className="overflow-x-auto"><table className="text-xs w-full text-left">
        <thead className="text-slate-500 bg-slate-50"><tr><th className="p-3">Date</th><th className="p-3">Crop / Farm</th><th className="p-3">Category</th><th className="p-3">Notes</th><th className="p-3 text-right">Amount</th><th className="p-3">Action</th></tr></thead>
        <tbody className="divide-y divide-slate-100">{expenses.map(e=><tr key={e.id}><td className="p-3 whitespace-nowrap">{e.date}</td><td className="p-3"><span className="block font-semibold">{e.cropName}</span><span className="text-slate-500">{e.farmName}{!e.cropId?' · Removed crop':''}</span></td><td className="p-3">{e.category}</td><td className="p-3 text-slate-600 break-words max-w-xs">{e.notes||'—'}</td><td className="p-3 font-bold text-right whitespace-nowrap">{money(e.amount)}</td><td className="p-3"><Button variant="ghost" size="sm" title="Remove expense" aria-label="Remove expense" isLoading={deleting===e.id} disabled={deleting!==null} onClick={()=>void removeExpense(e.id)} leftIcon={<Trash2 className="w-4 h-4"/>}/></td></tr>)}</tbody>
      </table></div>}
    </section>
    <LogExpenseModal isOpen={isLogModalOpen} onClose={()=>setIsLogModalOpen(false)} crops={crops.map(c=>({id:c.cropId,name:c.cropName+' · '+c.farmName}))} onExpenseAdded={()=>setReload(n=>n+1)}/>
  </div>;
};
