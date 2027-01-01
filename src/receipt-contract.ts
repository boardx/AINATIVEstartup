export type Receipt={kind:'payment'|'report',locale:'en'|'zh',plan:'team'|'studio',to:string,mode:'live'|'test'}
export type Result='accepted'|'suppressed'|'failed'|'uncertain'|'limited'
export const sink='mailcheck@global-startup.org'
export function recipient(input:unknown,mode:Receipt['mode']){
  if(typeof input!=='string'||input.length>254||input.includes('..')||
      !/^[a-z0-9_+%-][a-z0-9._+%-]{0,63}@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,63}$/i.test(input)||/\s/.test(input))return null
  const address=input.toLowerCase()
  if(mode==='test')return address===sink?sink:null
  if(mode!=='live'||address.endsWith('@global-startup.org')||address.endsWith('.global-startup.org')||
    /^(?:no-?reply|postmaster|mailer-daemon|bounce)@/.test(address))return null
  return input
}
