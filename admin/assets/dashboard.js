(async function(){
 const {createClient}=window.supabase;const url=window.AK_SUPABASE_URL,key=window.AK_SUPABASE_KEY;
 const message=document.getElementById('dashboard-message');
 if(!url||!key||url.includes('PASTE_')||key.includes('PASTE_')){message.textContent='Configure Supabase settings in admin/config.js.';return;}
 const client=createClient(url,key);
 const {data:{session},error:sessionError}=await client.auth.getSession();
 if(sessionError||!session){location.href='login.html';return;}
 const {data:admin,error:adminError}=await client.from('restaurant_admins').select('full_name,role,is_active').eq('user_id',session.user.id).maybeSingle();
 if(adminError||!admin||!admin.is_active){await client.auth.signOut();location.href='login.html';return;}
 document.getElementById('admin-email').textContent=session.user.email;
 const logout=document.getElementById('logout-button');logout.addEventListener('click',async()=>{await client.auth.signOut();location.href='login.html';});
 try{
 const today=new Date();today.setHours(0,0,0,0);const iso=today.toISOString();
 const [{data:orders,error:oErr},{data:menu,error:mErr}]=await Promise.all([client.from('orders').select('id,order_number,status,total,table_number,customer_name,created_at').order('created_at',{ascending:false}).limit(30),client.from('menu_items').select('id')]);
 if(oErr)throw oErr;if(mErr)throw mErr;
 const todays=(orders||[]).filter(o=>new Date(o.created_at)>=today);const pending=(orders||[]).filter(o=>['new','confirmed','preparing'].includes(o.status));const sales=todays.filter(o=>o.status!=='cancelled').reduce((sum,o)=>sum+Number(o.total||0),0);
 document.getElementById('orders-today').textContent=todays.length;document.getElementById('pending-orders').textContent=pending.length;document.getElementById('menu-count').textContent=(menu||[]).length;document.getElementById('sales-today').textContent='GH₵ '+sales.toFixed(2);
 const recent=document.getElementById('recent-orders');if(!orders||!orders.length){recent.textContent='No orders have been received yet. Orders will appear here when the database connection is integrated with customer checkout.';}else{recent.className='order-list';recent.innerHTML=orders.slice(0,8).map(o=>`<div class="order-row"><div><strong>${escapeHtml(o.order_number||String(o.id).slice(0,8))} · ${escapeHtml(o.customer_name||'Customer')}</strong><span>${o.table_number?'Table '+o.table_number+' · ':''}${escapeHtml(o.status)} · ${new Date(o.created_at).toLocaleString()}</span></div><strong>GH₵ ${Number(o.total||0).toFixed(2)}</strong></div>`).join('');}
 }catch(err){message.textContent='Could not load dashboard data: '+(err.message||err);}
 function escapeHtml(s){return String(s).replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
})();
