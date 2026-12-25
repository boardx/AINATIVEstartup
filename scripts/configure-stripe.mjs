import {spawnSync} from 'node:child_process'
import {existsSync,readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath,pathToFileURL} from 'node:url'
import Stripe from 'stripe'
import {events} from '../src/billing-contract.mjs'

const root=fileURLToPath(new URL('../',import.meta.url))
const local=new URL('../.dev.vars',import.meta.url)
const version='2026-12-16.endive'
const worker='venturescope-ai'
const endpoint='https://global-startup.org/venturescope/api/billing/webhook'
const returnURL='https://global-startup.org/#plans/return'
const app='global-startup.org'
const scope='global-startup-v1'
const metadata=resource=>({app,resource})
const request=resource=>({idempotencyKey:scope+'-'+resource})
const owned=(item,resource)=>item.metadata?.app===app && item.metadata.resource===resource
const validSecret=value=>/^whsec_[a-zA-Z0-9_-]{16,}$/.test(value||'')
const client=key=>new Stripe(key,{apiVersion:version,maxNetworkRetries:2,timeout:15_000,telemetry:false})
class SetupError extends Error {}
function ensure(ok,message) {
  if(!ok) throw new SetupError(message)
}

// Provisioning credentials never enter the Worker, Wrangler environment or argv.
function wrangler(args,input) {
  const env={WRANGLER_SEND_METRICS:'false',WRANGLER_HIDE_BANNER:'true',
    WRANGLER_WRITE_LOGS:'false',WRANGLER_LOG_SANITIZE:'true',CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV:'false'}
  for(const key of ['PATH','HOME','USERPROFILE','TMPDIR','XDG_CONFIG_HOME','CLOUDFLARE_API_TOKEN','CLOUDFLARE_ACCOUNT_ID'])
    if(process.env[key]) env[key]=process.env[key]
  const result=spawnSync(process.execPath,[
    'node_modules/wrangler/bin/wrangler.js','secret',...args,'--name',worker,'--config','wrangler.jsonc'
  ],{cwd:root,env,encoding:'utf8',input,timeout:90_000})
  ensure(result.status===0,'Wrangler 操作未确认。请核对 Cloudflare 登录、线上 Worker 和密钥清单，再重试。')
  return result.stdout
}
function preflight(live,replace) {
  if(!live) {
    ensure(!existsSync(local),'已有 .dev.vars，拒绝覆盖本地配置。')
    return
  }
  const config=JSON.parse(readFileSync(new URL('../wrangler.jsonc',import.meta.url),'utf8'))
  ensure(config.name===worker && config.routes.some(r=>r.pattern===app+'/venturescope/*'),'生产 Worker 或路由与预期不符。')
  const list=JSON.parse(wrangler(['list','--format','json']))
  const exists=list.some(s=>s.name==='STRIPE_CONFIG')
  ensure(exists===replace,exists?'已存在 STRIPE_CONFIG。确认要轮换后才可使用 --replace。':'尚无线上配置，请去掉 --replace。')
}
function store(config) {
  const value=JSON.stringify(config)
  if(config.mode==='test') {
    writeFileSync(local,"STRIPE_CONFIG='"+value+"'\n",{flag:'wx',mode:0o600})
  } else {
    ensure(config.mode==='live','禁止向线上写入测试配置。')
    wrangler(['put','STRIPE_CONFIG'],value)
  }
}

async function monthly(stripe,live,plan,title,cents) {
  const id='prod_GlobalStartup'+title+'V1'
  const name='Global Startup '+title
  const lookup='global_startup_'+plan+'_monthly_v1'
  let product
  try {
    product=await stripe.products.retrieve(id)
  } catch(e) {
    if(e.statusCode!==404 || e.code!=='resource_missing') throw e
    product=await stripe.products.create({id,name,metadata:metadata(plan)},request(plan))
  }
  ensure(product.active && product.id===id && product.name===name && owned(product,plan) &&
    product.livemode===live,'产品冲突或已停用，请核对 Global Startup 产品。')
  const prices=await stripe.prices.list({lookup_keys:[lookup],limit:2})
  ensure(prices.data.length<=1 && !prices.has_more,'价格不唯一。')
  const price=prices.data[0] || await stripe.prices.create({
    lookup_key:lookup,product:id,currency:'usd',unit_amount:cents,
    recurring:{interval:'month',interval_count:1,usage_type:'licensed'},metadata:metadata(lookup)
  },request(lookup))
  ensure(price.active && price.livemode===live && owned(price,lookup) && price.lookup_key===lookup &&
    price.product===id && price.unit_amount===cents && price.currency==='usd' &&
    price.recurring?.interval==='month' && price.recurring.interval_count===1 &&
    price.recurring.usage_type==='licensed' && !price.recurring.trial_period_days &&
    !price.transform_quantity && /^price_[A-Za-z0-9]+$/.test(price.id),'已有价格不符合套餐条件，未切换计费。')
  return price.id
}

async function unique(rows,match) {
  let result
  for await(const row of rows) {
    if(!match(row)) continue
    ensure(!result,'发现多个相同的 Stripe 配置，请先核对。')
    result=row
  }
  return result
}

async function portalID(stripe,live) {
  const resource='portal-v1'
  const api=stripe.billingPortal.configurations
  const existing=await unique(api.list({limit:100}),p=>owned(p,resource))
  const portal=existing || await api.create({
    name:'Global Startup',default_return_url:returnURL,metadata:metadata(resource),
    features:{
      browser_binding:{enabled:true},invoice_history:{enabled:true},
      payment_method_update:{enabled:true},subscription_cancel:{enabled:true,mode:'at_period_end'},
      subscription_update:{enabled:false}
    }
  },request(resource))
  const f=portal.features
  ensure(portal.active && portal.livemode===live && owned(portal,resource) &&
    portal.default_return_url===returnURL && f.invoice_history.enabled && f.browser_binding?.enabled &&
    f.payment_method_update.enabled && f.subscription_cancel.enabled && f.subscription_cancel.mode==='at_period_end' &&
    !f.subscription_update.enabled && !f.subscription_pause?.enabled && !portal.login_page?.enabled &&
    /^bpc_[A-Za-z0-9]+$/.test(portal.id),'客户门户配置不符，已停止。')
  return portal.id
}

async function webhookSecret(stripe,secret) {
  const resource='webhook-v1'
  const api=stripe.webhookEndpoints
  // Stripe only returns a signing secret on creation. Never make a second
  // endpoint to recover a lost response or silently rotate the active secret.
  const existing=await unique(api.list({limit:100}),h=>h.url===endpoint || owned(h,resource))
  if(existing) ensure(validSecret(secret),'Webhook 已存在。请从 Stripe 控制台安全注入该端点的 STRIPE_WEBHOOK_SECRET，再重试。')
  else ensure(!secret,'创建新端点时请勿提供旧的 Webhook 密钥。')
  const hook=existing || await api.create({
    api_version:version,url:endpoint,enabled_events:events,metadata:metadata(resource)
  },request(resource))
  ensure(hook.livemode===true && hook.status==='enabled' && hook.url===endpoint &&
    hook.api_version===version && owned(hook,resource) && hook.enabled_events.length===events.length &&
    events.every(e=>hook.enabled_events.includes(e)),'Webhook 路径、版本、标识或事件范围不符，请核对原端点。')
  const value=existing?secret:hook.secret
  ensure(validSecret(value),'Webhook 签名密钥不可用。')
  return value
}

export async function provision(args,env,{connect=client,check=preflight,save=store}={}) {
  const [mode,account,...flags]=args
  const live=mode==='live'
  ensure((live || mode==='test') && /^acct_[A-Za-z0-9]+$/.test(account||''),'请指定 live 或 test 及明确的 Stripe 账户 ID。')
  ensure(live?flags.includes('--enable-live') && flags.every(f=>['--enable-live','--replace'].includes(f)):!flags.length,
    '仅正式模式可使用 --enable-live 或 --replace，正式模式必须显式启用。')
  const {STRIPE_SETUP_KEY:setup,STRIPE_RUNTIME_KEY:key,STRIPE_WEBHOOK_SECRET:secret}=env
  const format=new RegExp('^rk_'+mode+'_[a-zA-Z0-9_-]{16,}$')
  ensure(format.test(key) && format.test(setup) && key!==setup,'请分别注入匹配环境的两把受限密钥。')
  if(!live) ensure(validSecret(secret),'本地测试需要 Stripe CLI 本次转发使用的签名密钥。')
  check(live,flags.includes('--replace'))
  const stripe=connect(setup)
  const merchant=await stripe.accounts.retrieveCurrent()
  ensure(merchant.id===account && (await connect(key).accounts.retrieveCurrent()).id===account,'收款账户不匹配。')
  if(live) ensure(merchant.charges_enabled && merchant.payouts_enabled,'该商户尚未同时开通正式收款及结算。')
  const team=await monthly(stripe,live,'team','Team',19900)
  const studio=await monthly(stripe,live,'studio','Studio',149000)
  ensure(team!==studio,'套餐价格标识重复。')
  const portal=await portalID(stripe,live)
  const webhook=live?await webhookSecret(stripe,secret):secret
  save({account,key,mode,team,studio,portal,webhook})
  return {account,mode,team,studio,portal}
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  try {
    const identifiers=await provision(process.argv.slice(2),process.env)
    console.log(identifiers.mode==='live'?'已提交 Worker 正式配置。':'测试配置已保存至本机 .dev.vars。',identifiers)
  } catch(e) {
    console.error(e instanceof SetupError?e.message:'配置未完成。请核对受限密钥权限、Stripe 请求记录和 Cloudflare 状态。')
    process.exitCode=1
  }
}
