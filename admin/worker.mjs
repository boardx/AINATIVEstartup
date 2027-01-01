import {createPanel} from './panel.mjs'
// No bindings to any customer/transaction store. First stage verifies identity only.
export default {async fetch(request,env){
 return createPanel({
   host:'global-startup.org',project:'global-startup',role:'owner',
   active:env.GS_ADMIN_ENABLED==='identity-only',
   validUntil:Number(env.GS_ADMIN_UNTIL_MS),
   owner:env.GS_ADMIN_OWNER,issuer:env.GS_ADMIN_ISSUER,audience:env.GS_ADMIN_AUD
 }).fetch(request)
}}

