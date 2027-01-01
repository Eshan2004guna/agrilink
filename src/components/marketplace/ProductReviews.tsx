import { useEffect, useState, type FormEvent } from 'react';
import { MessageSquare, ShieldCheck, Star } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { reviewService, type ReviewEligibility } from '../../services/reviewService';
import type { ProductReview } from '../../types';
import { Button } from '../common/Button';

export function ProductReviews({productId,onChanged}:{productId:string;onChanged:()=>Promise<void>}){
  const {role}=useAuth();
  const {showToast}=useNotifications();
  const [reviews,setReviews]=useState<ProductReview[]>([]);
  const [eligibility,setEligibility]=useState<ReviewEligibility|null>(null);
  const [rating,setRating]=useState(5);
  const [comment,setComment]=useState('');
  const [editing,setEditing]=useState(false);
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState<string|null>(null);
  const [reload,setReload]=useState(0);
  useEffect(()=>{
    let alive=true;
    setLoading(true);setError(null);
    Promise.all([reviewService.getReviewsByProduct(productId),role==='BUYER'?reviewService.getEligibility(productId):Promise.resolve(null)])
      .then(([rows,access])=>{if(alive){setReviews(rows);setEligibility(access);}})
      .catch(e=>{if(alive)setError(e instanceof Error?e.message:'Unable to load reviews');})
      .finally(()=>{if(alive)setLoading(false);});
    return()=>{alive=false;};
  },[productId,role,reload]);
  const mutate=async(action:()=>Promise<unknown>,message:string)=>{
    setSaving(true);setError(null);
    try{
      await action();
      setEditing(false);setComment('');setRating(5);setReload(n=>n+1);
      showToast(message,'success');
      // The mutation succeeded; failure to refresh the product must not imply a failed write.
      try{await onChanged();}catch{showToast('Review saved. Refresh the page to update the rating.','warning');}
    }catch(e){setError(e instanceof Error?e.message:'Review could not be saved');}
    finally{setSaving(false);}
  };
  const submit=(e:FormEvent)=>{
    e.preventDefault();
    if(!comment.trim()||!eligibility?.eligible)return;
    void mutate(()=>eligibility.review?reviewService.updateReview(productId,{rating,comment}):reviewService.addReview(productId,{rating,comment}),eligibility.review?'Review updated':'Review published');
  };
  const beginEdit=(r:ProductReview)=>{setRating(r.rating);setComment(r.comment);setEditing(true);};
  return <section className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 space-y-5" aria-label="Customer reviews">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h3 className="text-xl font-bold text-slate-900 flex items-center gap-2"><MessageSquare className="w-5 h-5 text-emerald-700" /> Customer Reviews & Ratings</h3>
      {!loading&&reviews.length>0&&<span className="text-sm font-bold text-amber-700 flex items-center gap-1"><Star className="w-4 h-4 fill-amber-500"/>{(reviews.reduce((sum,r)=>sum+r.rating,0)/reviews.length).toFixed(1)} / 5 · {reviews.length} reviews</span>}
    </div>
    {error&&<div role="alert" className="flex items-center justify-between gap-2 p-3 bg-red-50 border border-red-100 rounded-xl text-sm text-red-700"><span>{error}</span><Button type="button" size="sm" variant="outline" disabled={saving} onClick={()=>setReload(n=>n+1)}>Refresh</Button></div>}
    {loading?<p className="text-sm text-slate-500">Loading verified customer reviews...</p>:<>
      {role==='BUYER'&&eligibility&&(
        <div className="rounded-2xl border border-emerald-100 bg-emerald-50/40 p-4 space-y-3">
          {!eligibility.eligible?<p className="text-sm text-slate-600">You can review this product after one of your orders has been delivered.</p>:eligibility.review&&!editing?
            <div className="flex flex-wrap gap-3 items-center justify-between">
              <p className="text-sm font-semibold text-emerald-900">You've reviewed this product.</p>
              <Button size="sm" variant="outline" disabled={saving} onClick={()=>beginEdit(eligibility.review!)}>Edit my review</Button>
            </div>:<form onSubmit={submit} className="space-y-3">
              <h4 className="text-sm font-bold text-slate-900">{editing?'Edit your review':'Share your experience'}</h4>
              <label htmlFor="review-rating" className="block text-xs font-semibold text-slate-700">Rating</label>
              <select id="review-rating" value={rating} onChange={e=>setRating(Number(e.target.value))} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" disabled={saving}>{[5,4,3,2,1].map(n=><option key={n} value={n}>{n} / 5 stars</option>)}</select>
              <label htmlFor="review-comment" className="block text-xs font-semibold text-slate-700">Your review</label>
              <textarea id="review-comment" required maxLength={1000} value={comment} onChange={e=>setComment(e.target.value)} rows={3} disabled={saving} className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm" placeholder="Describe the quality and your buying experience."/>
              <div className="flex items-center gap-2">
                <Button type="submit" isLoading={saving} disabled={!comment.trim()}>{editing?'Save changes':'Publish review'}</Button>
                {editing&&<Button type="button" variant="ghost" disabled={saving} onClick={()=>setEditing(false)}>Cancel</Button>}
              </div>
            </form>}
        </div>
      )}
      {reviews.length===0&&!error&&<p className="text-sm text-slate-500">No customer reviews yet.</p>}
      <div className="divide-y divide-slate-100">
        {reviews.map(r=>{
          const own=eligibility?.review?.id===r.id;
          return <article key={r.id} className="py-4 space-y-2">
            <div className="flex flex-wrap justify-between items-start gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-2"><span className="font-bold text-sm text-slate-900">{r.userName}</span>
                  {r.verifiedPurchase&&<span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700"><ShieldCheck className="w-3.5 h-3.5"/>Verified purchase</span>}
                </div>
                <div className="flex items-center gap-2 pt-1"><span aria-label={`${r.rating} out of 5 stars`} className="flex gap-0.5">{[1,2,3,4,5].map(n=><Star key={n} className={`w-4 h-4 ${n<=r.rating?'fill-amber-400 text-amber-400':'text-slate-300'}`}/>)}</span><time className="text-xs text-slate-500" dateTime={r.createdAt}>{new Date(r.createdAt).toLocaleDateString()}</time></div>
              </div>
              {(own||role==='ADMIN')&&<Button variant="ghost" size="sm" disabled={saving} onClick={()=>{
                if(window.confirm('Delete this review?'))void mutate(()=>own?reviewService.deleteOwnReview(productId):reviewService.deleteAdminReview(r.id),'Review removed');
              }}>Delete review</Button>}
            </div>
            <p className="whitespace-pre-wrap break-words text-sm text-slate-700">{r.comment}</p>
          </article>;
        })}
      </div>
    </>}
  </section>;
}
