import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
test('Google selection is only exposed in the original entry screen',()=>{
 const html=read('../index.html'),firebase=read('../src/firebase-login.js'),main=read('../src/main.js');
 assert.doesNotMatch(html,/id="loading-google(?:-status)?"/);
 assert.match(html,/<main id="entry"[\s\S]*?data-google-login/);
 const prime=firebase.slice(firebase.indexOf('export function primeGoogleLogin'));
 assert.match(prime,/await prepareFirebase\(config\)/);
 assert.doesNotMatch(prime,/signInWithGoogle\(|\.onclick|loading-google|takeGoogleChoice/);
 assert.doesNotMatch(main,/takeGoogleChoice/);
 assert.match(main,/assetsReady=true;ui\.ready\(\);[\s\S]*?void initializeGoogleAuth\(\)/);
 assert.match(main,/ui\.addEventListener\('firebase-login',[\s\S]*?ui\.firebaseIdToken\|\|await signInWithGoogle\(\)/);
});
