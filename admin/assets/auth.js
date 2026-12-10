(function(){
 const {createClient}=window.supabase;
 const url=window.AK_SUPABASE_URL, key=window.AK_SUPABASE_KEY;
 const form=document.getElementById('login-form'), msg=document.getElementById('login-message'), btn=document.getElementById('login-button');
 if(!url||!key||url.includes('PASTE_')||key.includes('PASTE_')){msg.textContent='Please configure the Supabase Project URL and Publishable key in admin/config.js first.';return;}
 const client=createClient(url,key);
 form.addEventListener('submit',async e=>{e.preventDefault();msg.textContent='';btn.disabled=true;btn.textContent='Signing in…';
 try{const {data,error}=await client.auth.signInWithPassword({email:document.getElementById('email').value.trim(),password:document.getElementById('password').value});if(error)throw error;
 const {data:admin,error:adminError}=await client.from('restaurant_admins').select('id,full_name,role,is_active').eq('user_id',data.user.id).maybeSingle();
 if(adminError)throw adminError;if(!admin||!admin.is_active){await client.auth.signOut();throw new Error('This account is not authorized as an active restaurant administrator.');}
 location.href='dashboard.html';
 }catch(err){msg.textContent=err.message||'Login failed. Please try again.';btn.disabled=false;btn.textContent='Sign in';}});
})();
