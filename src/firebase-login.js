// Firebase Authentication, Google-only. No Firebase Admin credentials in the browser.
// The public project configuration is returned by the existing Cloudflare Worker.
// Lazy CDN loading keeps the game/WebGL bootstrap independent of external Auth.
const CDN='https://www.gstatic.com/firebasejs/13.3.0/';
let pending=null,auth=null,authModule=null;
const completeConfig=cfg=>!!(cfg?.apiKey&&cfg?.appId&&cfg?.projectId&&cfg?.authDomain);

export function firebaseConfigured(config){return completeConfig(config);}
export async function prepareFirebase(config){
 if(!completeConfig(config))throw Error('Firebase project configuration is incomplete');
 if(pending)return pending;
 pending=(async()=>{
  const [{initializeApp,getApps,getApp},module]=await Promise.all([
   import(CDN+'firebase-app.js'),import(CDN+'firebase-auth.js')
  ]);
  const app=getApps().length?getApp():initializeApp({
   apiKey:config.apiKey,authDomain:config.authDomain,
   projectId:config.projectId,appId:config.appId
  });
  auth=module.getAuth(app);
  authModule=module;
  // A cached Firebase session is *not* a gameplay login. The entry screen
  // always requires a deliberate click and Google's account chooser.
  // Do not migrate authentication persistence or sign out during SDK setup:
  // doing so can break the popup/redirect hand-off (especially iOS Safari).
  await auth.authStateReady();
  return auth;
 })().catch(error=>{pending=null;throw error;});
 return pending;
}
export async function existingGoogleToken(){
 if(!pending)return null;
 await pending;
 const user=auth?.currentUser;
 // Automatic reuse only for verified Google identities (not Firebase anonymous,
 // email/password or a different provider).
 if(!user||!user.providerData.some(p=>p.providerId==='google.com'))return null;
 return user.getIdToken();
}
export async function signInWithGoogle(){
 // prepareFirebase must finish before a click is offered so popup open keeps
 // the caller's direct user-gesture authorization on mobile Safari.
 if(!auth||!authModule)throw Error('Google sign-in is not ready');
 const provider=new authModule.GoogleAuthProvider();
 provider.setCustomParameters({prompt:'select_account'});
 const result=await authModule.signInWithPopup(auth,provider);
 if(!result.user.providerData.some(p=>p.providerId==='google.com'))
  throw Error('Sign in with a Google account');
 return result.user.getIdToken();
}
export async function signOutGoogle(){
 if(auth&&authModule)await authModule.signOut(auth);
}

// Start independently of gallery downloads, model decoding and GPU warm-up.
// Only a click opens a popup. The loading and entry screens share one SDK.
let setup=null,choice=null;
export function primeGoogleLogin(cfg){
 if(!cfg?.backendUrl||cfg.preview)return null;
 if(setup)return setup;
 setup=(async()=>{
  const response=await fetch(cfg.backendUrl.replace(/\/$/,'')+'/api/firebase/config',{signal:AbortSignal.timeout(12000)});
  if(!response.ok)throw Error('Authentication unavailable');
  const config=await response.json();
  if(!config.enabled)return config;
  // Warm the popup origin while the SDK initialises, without signing in.
  const hint=document.createElement('link');
  hint.rel='preconnect';hint.href='https://'+config.authDomain;
  document.head.append(hint);
  await prepareFirebase(config);
  const button=document.getElementById('loading-google'),status=document.getElementById('loading-google-status');
  if(!button||document.body.classList.contains('ready'))return config;
  button.hidden=false;
  button.onclick=()=>{
   if(choice||document.body.classList.contains('ready'))return;
   const attempt=choice=signInWithGoogle();
   status.hidden=false;status.textContent='正在開啟 Google 帳號選擇視窗…';
   attempt.then(()=>{
    button.hidden=true;status.textContent='已選擇帳號，遊戲載入中…';
   },()=>{
    if(choice===attempt)choice=null;
    status.textContent='尚未登入，請重試並允許彈出視窗。';
   });
  };
  return config;
 })().catch(()=>{setup=null;return null;});
 return setup;
}
export function takeGoogleChoice(){
 const result=choice;choice=null;
 return result;
}
