// Apply editable restaurant branding configuration
(function applyRestaurantBranding(){
  const cfg = window.RESTAURANT_CONFIG || {};
  const name = cfg.restaurantName || 'Akwaaba Kitchen';
  const initials = cfg.initials || 'AK';
  const tagline = cfg.tagline || 'Taste Ghana. Feel at Home.';
  const phone = (cfg.whatsapp || '233245149126').replace(/\D/g, '');
  document.title = `${name} | Digital Menu Demo`;
  document.querySelectorAll('.brand b, .footer-brand').forEach(el => el.textContent = name.toUpperCase());
  const mark = document.querySelector('.brand-mark'); if(mark) mark.textContent = initials;
  const brandSmall = document.querySelector('.brand small'); if(brandSmall) brandSmall.textContent = tagline.toUpperCase();
  document.querySelectorAll('a[href*="wa.me/"]').forEach(a => a.href = `https://wa.me/${phone}`);
  if(cfg.colors){const root=document.documentElement;Object.entries(cfg.colors).forEach(([key,value])=>root.style.setProperty(`--${key}`,value));}
})();

const categoryContainer=document.getElementById('categories');
const menuGrid=document.getElementById('menuGrid');
const search=document.getElementById('search');
const empty=document.getElementById('empty');
let selected='All', categories=[], cards=[];
const supaCfg={url:window.AK_PUBLIC_SUPABASE_URL,key:window.AK_PUBLIC_SUPABASE_KEY};
let supabaseClient=null;
function escapeHtml(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function money(n){return 'GH₵ '+Number(n||0).toFixed(2).replace(/\.00$/,'');}
function buildCategories(){
  categoryContainer.innerHTML='<button class="category active" data-cat="All">All Menu</button>'+categories.map(c=>`<button class="category" data-cat="${escapeHtml(c.name)}">${escapeHtml(c.name)}</button>`).join('');
  categoryContainer.querySelectorAll('.category').forEach(btn=>btn.addEventListener('click',()=>{categoryContainer.querySelectorAll('.category').forEach(b=>b.classList.remove('active'));btn.classList.add('active');selected=btn.dataset.cat;filterMenu();}));
}
function renderMenu(items){
  menuGrid.innerHTML=items.map(item=>{
    const cat=item.categories?.name || categories.find(c=>c.id===item.category_id)?.name || 'Other';
    const img=item.image_url || '';
    const imgAlt=item.image_url?item.name:'Meal photo not uploaded yet';
    return `<article class="menu-card" data-category="${escapeHtml(cat)}" data-name="${escapeHtml(item.name)}" data-available="${item.is_available}" data-id="${item.id}"><img src="${escapeHtml(img)}" alt="${escapeHtml(imgAlt)}" ${item.image_url?'':'class="placeholder-image"'}><div class="item-content"><div class="item-title"><h3>${escapeHtml(item.name)}</h3><strong>${money(item.price)}</strong></div><p>${escapeHtml(item.description||'')}</p>${item.is_featured?'<span class="badge">Popular</span>':''}${item.is_available?'':'<span class="badge sold-out-badge">Currently unavailable</span>'}</div></article>`;
  }).join('');
  cards=[...menuGrid.querySelectorAll('.menu-card')];
  cards.forEach(card=>{if(card.dataset.available==='true'){const name=card.dataset.name,price=Number(card.querySelector('.item-title strong').textContent.replace(/[^0-9.]/g,''))||0;const add=document.createElement('button');add.className='add-to-cart';add.type='button';add.textContent='＋ Add to order';add.addEventListener('click',()=>{const current=cart.get(name)||{name,price,qty:0};current.qty++;cart.set(name,current);renderCart();});card.querySelector('.item-content').appendChild(add);}else card.classList.add('unavailable');});
  filterMenu();
}
function filterMenu(){const q=search.value.trim().toLowerCase();let visible=0;cards.forEach(card=>{const cat=card.dataset.category,name=card.dataset.name.toLowerCase();const matchesCategory=selected==='All'||cat===selected;const matchesSearch=!q||name.includes(q)||card.textContent.toLowerCase().includes(q);const show=matchesCategory&&matchesSearch;card.style.display=show?'':'none';if(show)visible++;});empty.style.display=visible?'none':'block';}
search.addEventListener('input',filterMenu);
async function loadPublicMenu(){
  if(!supaCfg.url||!supaCfg.key||supaCfg.url.includes('PASTE_')||supaCfg.key.includes('PASTE_')||!window.supabase){
    menuGrid.innerHTML='<p class="menu-loading">Customer menu connection is not configured yet. Add the Supabase URL and Publishable key to assets/supabase-public-config.js.</p>';empty.style.display='none';return;
  }
  supabaseClient=window.supabase.createClient(supaCfg.url,supaCfg.key);
  menuGrid.innerHTML='<p class="menu-loading">Loading menu…</p>';
  try{
    const [cr,mr]=await Promise.all([supabaseClient.from('categories').select('id,name,display_order').eq('is_active',true).order('display_order'),supabaseClient.from('menu_items').select('id,category_id,name,description,price,image_url,is_available,is_featured,display_order').eq('is_available',true).order('display_order').order('name')]);
    if(cr.error)throw cr.error;if(mr.error)throw mr.error;
    categories=cr.data||[];buildCategories();renderMenu(mr.data||[]);
  }catch(err){menuGrid.innerHTML=`<p class="menu-loading">Unable to load the menu. Please try again later.</p>`;console.error('Supabase public menu error:',err);}
}

// Cart and WhatsApp ordering demonstration
const cart=new Map();
const cartItemsEl=document.getElementById('cartItems'),cartCountEl=document.getElementById('cartCount'),cartTotalEl=document.getElementById('cartTotal'),checkoutBtn=document.getElementById('checkoutBtn'),cancelOrderBtn=document.getElementById('cancelOrderBtn'),checkoutModal=document.getElementById('checkoutModal'),tableNumberEl=document.getElementById('tableNumber'),tableDetectedEl=document.getElementById('tableDetected');
const tableParam=new URLSearchParams(window.location.search).get('table'),tableDisplay=document.getElementById('tableDisplay'),tableDisplayText=document.getElementById('tableDisplayText'),manualTableLabel=document.getElementById('manualTableLabel');
if(tableParam&&tableParam.trim()){const detectedTable=tableParam.trim().replace(/^table\s*/i,'');tableNumberEl.value=detectedTable;tableNumberEl.readOnly=true;tableNumberEl.setAttribute('aria-readonly','true');if(manualTableLabel)manualTableLabel.style.display='none';if(tableDisplay&&tableDisplayText){tableDisplayText.textContent=`Table ${detectedTable}`;tableDisplay.style.display='block';}tableDetectedEl.textContent=`Table ${detectedTable} detected from your QR code.`;tableDetectedEl.style.display='block';}else{if(tableDisplay)tableDisplay.style.display='none';if(manualTableLabel)manualTableLabel.style.display='';}
function renderCart(){const entries=[...cart.values()],count=entries.reduce((sum,i)=>sum+i.qty,0),total=entries.reduce((sum,i)=>sum+i.price*i.qty,0);cartCountEl.textContent=count+' item'+(count===1?'':'s');cartTotalEl.textContent=money(total);checkoutBtn.disabled=count===0;cancelOrderBtn.disabled=count===0;if(!entries.length){cartItemsEl.innerHTML='<p class="cart-empty">Your cart is empty. Add meals from the menu above.</p>';return;}cartItemsEl.innerHTML=entries.map(item=>`<div class="cart-row"><div><b>${escapeHtml(item.name)}</b><small>${money(item.price)} each</small></div><div class="qty-controls"><button type="button" data-action="minus" data-name="${escapeHtml(item.name)}" aria-label="Decrease ${escapeHtml(item.name)}">−</button><span>${item.qty}</span><button type="button" data-action="plus" data-name="${escapeHtml(item.name)}" aria-label="Increase ${escapeHtml(item.name)}">＋</button></div><strong>${money(item.price*item.qty)}</strong></div>`).join('');cartItemsEl.querySelectorAll('button').forEach(btn=>btn.addEventListener('click',()=>{const item=cart.get(btn.dataset.name);if(btn.dataset.action==='plus')item.qty++;else item.qty--;if(item.qty<=0)cart.delete(btn.dataset.name);renderCart();}));}
checkoutBtn.addEventListener('click',()=>{checkoutModal.classList.add('open');checkoutModal.setAttribute('aria-hidden','false');});const closeCheckoutModal=()=>{checkoutModal.classList.remove('open');checkoutModal.setAttribute('aria-hidden','true');};document.getElementById('closeCheckout').addEventListener('click',closeCheckoutModal);document.getElementById('cancelCheckout').addEventListener('click',closeCheckoutModal);cancelOrderBtn.addEventListener('click',()=>{if(!cart.size)return;if(confirm('Cancel this entire order and remove all meals from your cart?')){cart.clear();renderCart();closeCheckoutModal();}});checkoutModal.addEventListener('click',e=>{if(e.target===checkoutModal)closeCheckoutModal();});
document.getElementById('sendOrder').addEventListener('click',async()=>{
  const button=document.getElementById('sendOrder');
  const name=document.getElementById('customerName').value.trim();
  if(!name){alert('Please enter your name.');return;}
  const rawCustomerPhone=document.getElementById('customerPhone').value.trim();
  if(!rawCustomerPhone){alert('Please enter your WhatsApp number.');document.getElementById('customerPhone').focus();return;}
  let customerPhone=rawCustomerPhone.replace(/\D/g,'');
  // Accept Ghana local format (0XXXXXXXXX) or international format (233XXXXXXXXX).
  if(customerPhone.length===10 && customerPhone.startsWith('0')) customerPhone='233'+customerPhone.slice(1);
  if(!/^233[0-9]{9}$/.test(customerPhone)){
    alert('Please enter a valid Ghana WhatsApp number, e.g. 0241234567 or +233241234567.');
    document.getElementById('customerPhone').focus();
    return;
  }
  const table=tableNumberEl.value.trim();
  if(!table){alert('Please enter your table number.');tableNumberEl.focus();return;}
  const entries=[...cart.values()];
  if(!entries.length){alert('Your cart is empty.');return;}
  if(!supabaseClient){alert('The ordering service is unavailable. Please try again later.');return;}
  const note=document.getElementById('orderNote').value.trim();
  const cfg=window.RESTAURANT_CONFIG||{};
  const phone=(cfg.whatsapp||'233244032237').replace(/\D/g,'');
  button.disabled=true;button.textContent='Saving your order…';
  try{
    const payload={p_customer_name:name,p_customer_phone:customerPhone,p_table_number:table,p_customer_note:note||null,p_items:entries.map(i=>({name:i.name,quantity:i.qty}))};
    const {data:order,error}=await supabaseClient.rpc('place_customer_order_with_tracking',payload);
    if(error)throw error;
    const saved=Array.isArray(order)?order[0]:order;
    if(!saved||!saved.order_number)throw new Error('The order was not confirmed as saved.');
    if(!saved.tracking_token)throw new Error('Your order was saved, but the tracking token was not returned. Please contact the restaurant before placing the order again.');
    const trackingUrl=new URL('track-order.html', window.location.href);
    trackingUrl.searchParams.set('token', saved.tracking_token);
    let msg=`Hello ${cfg.restaurantName||'Akwaaba Kitchen'}, I have placed an order.\n\nOrder: ${saved.order_number}\nCustomer: ${name}\nCustomer WhatsApp: +${customerPhone}\nTable: ${table}\n\nTrack this order: ${trackingUrl.toString()}\n\nORDER:\n`;
    entries.forEach(i=>msg+=`${i.qty} x ${i.name} (${money(i.price*i.qty)})\n`);
    msg+=`\nTOTAL: ${money(saved.total)}`;
    if(note)msg+=`\n\nNote: ${note}`;
    msg+='\n\nPlease confirm my order.';
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(msg)}`,'_blank');
    alert(`Order ${saved.order_number} has been saved. WhatsApp will open so you can notify the restaurant.`);
    cart.clear();renderCart();closeCheckoutModal();
  }catch(err){console.error('Order submission failed:',err);alert('We could not save your order. Please try again.\n\n'+(err.message||'Unknown error'));}
  finally{button.disabled=false;button.textContent='Send order to WhatsApp ↗';}
});
loadPublicMenu();
