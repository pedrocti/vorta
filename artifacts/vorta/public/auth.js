// Sign-in and sign-up against the app's API. The dashboard reads the token from 'vorta_token'.
const errorBox=document.getElementById('authError');
function showError(message){errorBox.textContent=message;errorBox.hidden=!message}
async function send(path,body,token){
 const headers={'Content-Type':'application/json'};
 if(token)headers.Authorization='Bearer '+token;
 const res=await fetch('/api/auth/'+path,{method:'POST',headers,body:JSON.stringify(body)});
 const data=await res.json().catch(()=>({}));
 if(!res.ok)throw new Error(data.error||'Something went wrong. Please try again.');
 return data;
}
function signIn(data){
 localStorage.setItem('vorta_token',data.token);
 const admin=['ADMIN','SUPER_ADMIN'].includes(data.user.role);
 location.assign(admin?'/admin':'/dashboard');
}
function onSubmit(form,handler){
 if(!form)return;
 form.addEventListener('submit',async event=>{
  event.preventDefault();showError('');
  const button=form.querySelector('button[type=submit]');button.disabled=true;
  try{await handler(Object.fromEntries(new FormData(form)))}
  catch(error){showError(error.message)}
  finally{button.disabled=false}
 });
}
// Held in memory only until the 2FA code is accepted.
let pendingToken=null;
const loginForm=document.getElementById('loginForm'),codeForm=document.getElementById('codeForm');
onSubmit(loginForm,async values=>{
 const data=await send('login',values);
 if(!data.requiresTwoFactor)return signIn(data);
 pendingToken=data.tempToken;loginForm.hidden=true;codeForm.hidden=false;codeForm.elements.code.focus();
});
onSubmit(codeForm,async values=>signIn(await send('2fa/verify',values,pendingToken)));
onSubmit(document.getElementById('registerForm'),async({confirmPassword,...values})=>{
 if(values.password!==confirmPassword)throw new Error('Passwords must match');
 signIn(await send('register',values));
});
