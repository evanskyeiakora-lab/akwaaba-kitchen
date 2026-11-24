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
  if(cfg.colors){
    const root = document.documentElement;
    Object.entries(cfg.colors).forEach(([key,value]) => root.style.setProperty(`--${key}`, value));
  }
})();

const buttons=[...document.querySelectorAll('.category')];const cards=[...document.querySelectorAll('.menu-card')];const search=document.getElementById('search');const empty=document.getElementById('empty');let selected='All';function filterMenu(){const q=search.value.trim().toLowerCase();let visible=0;cards.forEach(card=>{const cat=card.dataset.category;const name=card.dataset.name.toLowerCase();const matchesCategory=selected==='All'||cat===selected;const matchesSearch=!q||name.includes(q)||card.textContent.toLowerCase().includes(q);const show=matchesCategory&&matchesSearch;card.style.display=show?'':'none';if(show)visible++;});empty.style.display=visible?'none':'block';}buttons.forEach(btn=>btn.addEventListener('click',()=>{buttons.forEach(b=>b.classList.remove('active'));btn.classList.add('active');selected=btn.dataset.cat;filterMenu();}));search.addEventListener('input',filterMenu);


// Cart and WhatsApp ordering demonstration
const cart = new Map();
const cartItemsEl = document.getElementById('cartItems');
const cartCountEl = document.getElementById('cartCount');
const cartTotalEl = document.getElementById('cartTotal');
const checkoutBtn = document.getElementById('checkoutBtn');
const cancelOrderBtn = document.getElementById('cancelOrderBtn');
const checkoutModal = document.getElementById('checkoutModal');
const tableNumberEl = document.getElementById('tableNumber');
const tableDetectedEl = document.getElementById('tableDetected');
// Read table identifier from QR URL (?table=4 or ?table=Table%204).
const tableParam = new URLSearchParams(window.location.search).get('table');
const tableDisplay = document.getElementById('tableDisplay');
const tableDisplayText = document.getElementById('tableDisplayText');
const manualTableLabel = document.getElementById('manualTableLabel');
if (tableParam && tableParam.trim()) {
  const detectedTable = tableParam.trim().replace(/^table\s*/i, '');
  tableNumberEl.value = detectedTable;
  tableNumberEl.readOnly = true;
  tableNumberEl.setAttribute('aria-readonly', 'true');
  if (manualTableLabel) manualTableLabel.style.display = 'none';
  if (tableDisplay && tableDisplayText) {
    tableDisplayText.textContent = `Table ${detectedTable}`;
    tableDisplay.style.display = 'block';
  }
  tableDetectedEl.textContent = `Table ${detectedTable} detected from your QR code.`;
  tableDetectedEl.style.display = 'block';
} else {
  if (tableDisplay) tableDisplay.style.display = 'none';
  if (manualTableLabel) manualTableLabel.style.display = '';
}
function parsePrice(card){ const txt=card.querySelector('.item-title strong')?.textContent||''; return Number(txt.replace(/[^0-9.]/g,''))||0; }
function money(n){ return 'GH₵ '+n.toFixed(2).replace(/\.00$/,''); }
cards.forEach(card=>{
  const name=card.dataset.name; const price=parsePrice(card);
  const add=document.createElement('button'); add.className='add-to-cart'; add.type='button'; add.textContent='＋ Add to order';
  add.addEventListener('click',()=>{const current=cart.get(name)||{name,price,qty:0};current.qty++;cart.set(name,current);renderCart();});
  card.querySelector('.item-content').appendChild(add);
});
function renderCart(){
  const entries=[...cart.values()]; const count=entries.reduce((sum,i)=>sum+i.qty,0); const total=entries.reduce((sum,i)=>sum+i.price*i.qty,0);
  cartCountEl.textContent=count+' item'+(count===1?'':'s');cartTotalEl.textContent=money(total);checkoutBtn.disabled=count===0;cancelOrderBtn.disabled=count===0;
  if(!entries.length){cartItemsEl.innerHTML='<p class="cart-empty">Your cart is empty. Add meals from the menu above.</p>';return;}
  cartItemsEl.innerHTML=entries.map(item=>`<div class="cart-row"><div><b>${item.name}</b><small>${money(item.price)} each</small></div><div class="qty-controls"><button type="button" data-action="minus" data-name="${item.name}" aria-label="Decrease ${item.name}">−</button><span>${item.qty}</span><button type="button" data-action="plus" data-name="${item.name}" aria-label="Increase ${item.name}">＋</button></div><strong>${money(item.price*item.qty)}</strong></div>`).join('');
  cartItemsEl.querySelectorAll('button').forEach(btn=>btn.addEventListener('click',()=>{const name=btn.dataset.name;const item=cart.get(name);if(btn.dataset.action==='plus')item.qty++;else item.qty--;if(item.qty<=0)cart.delete(name);renderCart();}));
}
checkoutBtn.addEventListener('click',()=>{checkoutModal.classList.add('open');checkoutModal.setAttribute('aria-hidden','false');});
const closeCheckoutModal=()=>{checkoutModal.classList.remove('open');checkoutModal.setAttribute('aria-hidden','true');};
document.getElementById('closeCheckout').addEventListener('click',closeCheckoutModal);
document.getElementById('cancelCheckout').addEventListener('click',closeCheckoutModal);
cancelOrderBtn.addEventListener('click',()=>{if(!cart.size)return;if(confirm('Cancel this entire order and remove all meals from your cart?')){cart.clear();renderCart();closeCheckoutModal();}});
checkoutModal.addEventListener('click',e=>{if(e.target===checkoutModal){checkoutModal.classList.remove('open');checkoutModal.setAttribute('aria-hidden','true');}});
document.getElementById('sendOrder').addEventListener('click',()=>{
  const name=document.getElementById('customerName').value.trim(); if(!name){alert('Please enter your name.');return;}
  const table=tableNumberEl.value.trim(); if(!table){alert('Please enter your table number.');tableNumberEl.focus();return;}
  const cfg=window.RESTAURANT_CONFIG||{};const phone=(cfg.whatsapp||'233245149126').replace(/\D/g,'');const entries=[...cart.values()];const total=entries.reduce((sum,i)=>sum+i.price*i.qty,0);
  let msg=`Hello ${cfg.restaurantName||'Akwaaba Kitchen'}, I would like to place an order.\n\nCustomer: ${name}\nTable: ${table}\n\nORDER:\n`;
  entries.forEach(i=>msg+=`${i.qty} x ${i.name} (${money(i.price*i.qty)})\n`);
  msg+=`\nTOTAL: ${money(total)}`;const note=document.getElementById('orderNote').value.trim();if(note)msg+=`\n\nNote: ${note}`;msg+='\n\nPlease confirm availability and my order.';
  window.open(`https://wa.me/${phone}?text=${encodeURIComponent(msg)}`,'_blank');
});
