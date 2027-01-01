import { existsSync, readFileSync, writeFileSync } from 'node:fs'
const cfg = JSON.parse(readFileSync('wrangler.jsonc','utf8'))
delete cfg.ai
delete cfg.services
delete cfg.routes
cfg.workers_dev = false
const fixture=process.argv.includes('--checkout-test')
if(fixture) {
  if(['STRIPE_CONFIG','STRIPE_WEBHOOK_CONFIG','STRIPE_RUNTIME_KEY'].some(k=>process.env[k]) ||
    ['.dev.vars','.env'].some(file=>existsSync(file)))throw Error('请使用未注入真实密钥的本地测试环境。')
  cfg.vars={STRIPE_WEBHOOK_CONFIG:JSON.stringify({
    mode:'test',account:'acct_fixture',team:'price_team',studio:'price_studio',
    webhook:['whsec','localonlyofflinefixture'].join('_'),portal:'bpc_fixture',
    links:{team:{id:'plink_team',url:'https://buy.stripe.com/team'},
      studio:{id:'plink_studio',url:'https://buy.stripe.com/studio'},
      portal:'https://billing.stripe.com/p/login/test'}
  })}
}
writeFileSync(fixture?'wrangler.checkout.local.jsonc':'wrangler.local.jsonc', JSON.stringify(cfg,null,2)+'\n')
