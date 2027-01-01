import PostalMime, {type Email} from 'postal-mime'
import {answer} from './answers.ts'
import {consult} from './consultation.ts'
import {acceptTest} from './receipts.ts'

// Only Cloudflare Email Routing and the retention Cron can invoke this Worker.
// This handler never invokes the separate subscription notification binding.
const domain='global-startup.org'
const sink='mailcheck@'+domain
const hello='hello@'+domain
const support='support@'+domain
const maxBytes=512*1024
const textEncoder=new TextEncoder()
async function digest(value:string) {
  const bytes=await crypto.subtle.digest('SHA-256',textEncoder.encode(value))
  return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')
}

function plain(value:string,max:number) {
  return value.slice(0,max).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'')
    .replace(/(?:\d[ -]?){13,19}/g,'[redacted]')
    .replace(/(?:bearer|password|passcode|verification code|验证码|密码)\s*[:：=]?\s*\S+/gi,'[redacted]')
    .replace(/(?:sk|rk)_(?:test|live)_\w+|whsec_\w+/g,'[redacted]')
}
function hold(mail:Email, sender:string, envelope:string, to:string) {
  const fields=(key:string)=>mail.headers.filter(h=>h.key===key)
  if (!envelope || envelope==='<>') return 'bounce'
  if (!sender || fields('from').length!==1 || !/^[^\s<>@,]{1,64}@[a-z0-9.-]{1,189}$/.test(sender)) return 'from'
  if (mail.to?.length!==1 || mail.to[0].address?.toLowerCase()!==to ||
      fields('to').length!==1 || mail.cc?.length || mail.bcc?.length) return 'group'
  if (fields('message-id').length!==1 || !/^<[^<>\s]{1,480}>$/.test(mail.messageId??'')) return 'missing_id'
  if (fields('auto-submitted').some(x=>x.value.trim().toLowerCase()!=='no') ||
    ['list-id','list-unsubscribe','x-auto-response-suppress','x-autoreply','x-autorespond','x-autoreply-from'].some(k=>fields(k).length) ||
    fields('precedence').some(x=>/\b(bulk|list|junk|auto_reply)\b/i.test(x.value)) ||
    fields('content-type').some(x=>/multipart\/report|delivery-status/i.test(x.value)) ||
    /^(?:no[._-]?reply|do[._-]?not[._-]?reply|postmaster|mailer-daemon|bounce)(?:[+@.-]|$)/i.test(sender) ||
    /^(?:out of office|automatic reply|auto.?reply|delivery status notification|undeliverable|自动回复|退信)/i.test((mail.subject??'').trim())
  ) return 'automated'
  if (mail.references || mail.inReplyTo || /\[GS-[A-Z0-9]{10}\]/.test(mail.subject??'')) return 'followup'
  if (sender.endsWith('@'+domain) || envelope.endsWith('@'+domain)) return 'internal'
  if (envelope!==sender) return 'address_mismatch'
  if (mail.replyTo?.some(x=>x.address?.toLowerCase()!==sender)) return 'alternate_reply'
  return null
}

async function confirmReturn(db:D1Database, mail:Email) {
  if(mail.subject?.startsWith('[TEST] Global Startup | ')&&mail.from?.address===support&&mail.text)
    return acceptTest(db,mail.subject,mail.text)
  const ticket=mail.subject?.match(/\[(GS-[A-Z0-9]{10})\]$/)?.[1]
  if (!ticket || !mail.text?.includes(ticket) || !mail.text.includes('Global Startup')) return
  const ticketRow=await db.prepare(`SELECT fingerprint,recipient,draft_subject,draft_text FROM inbox
    WHERE ticket=? AND source='probe' AND attempted IS NOT NULL`).bind(ticket)
    .first<{fingerprint:string,recipient:string,draft_subject:string,draft_text:string}>()
  if (!ticketRow || mail.from?.address?.toLowerCase()!==ticketRow.recipient+'@'+domain ||
    mail.subject!==ticketRow.draft_subject ||
    mail.text.replace(/\r\n/g,'\n').trim()!==ticketRow.draft_text.trim()) return
  const threaded=mail.inReplyTo && await digest(sink+'\n'+mail.inReplyTo)===ticketRow.fingerprint?1:0
  await db.prepare(`UPDATE probes SET returned=unixepoch(),threaded=?
    WHERE ticket=? AND started>=unixepoch()-1800 AND returned IS NULL`).bind(threaded,ticket).run()
}

async function receive(message:ForwardableEmailMessage,env:Env) {
  const db=env.MAIL
  const to=message.to.toLowerCase()
  if (![hello,support,sink].includes(to)) return message.setReject('Unknown service address')
  if (!Number.isSafeInteger(message.rawSize) || message.rawSize<=0 || message.rawSize>maxBytes)
    return message.setReject('Please send a plain text request under 512 KiB')
  let mail:Email
  try {
    mail=await PostalMime.parse(message.raw,{forceRfc822Attachments:true,maxNestingDepth:12,
      maxHeadersSize:49152,maxPartCount:40,maxRfc822NestingDepth:1})
  } catch {return message.setReject('Could not read your message. Please use plain text.')}
  if (to===sink) return confirmReturn(db,mail)
  const sender=(mail.from?.address??'').trim().toLowerCase().slice(0,254)
  const envelope=message.from.trim().toLowerCase()
  const subject=mail.subject??'', text=mail.text??''
  const ticket='GS-'+crypto.randomUUID().replaceAll('-','').slice(0,10).toUpperCase()
  const fingerprint=await digest(sender+'\n'+(mail.messageId||subject+'\n'+text))
  const key=await digest('stop\n'+sender)
  let response=answer(subject,text,ticket)
  // Only a pre-armed, single-use challenge between our two own addresses can
  // run when public responses are off. Never use a caller-supplied recipient.
  const probe=sender===sink && (envelope===sink || envelope.endsWith('@cf-bounce.'+domain))
    ? /^GS-CHECK ([a-f0-9]{32})$/.exec(subject)?.[1] : undefined
  const reason=hold(mail,sender,envelope,to)
  const allowedProbe=probe && reason==='internal' && !response.stop
    ? await db.prepare(`UPDATE probes SET ticket=?,inbound=unixepoch()
      WHERE nonce=? AND ticket IS NULL AND started>=unixepoch()-900 RETURNING ticket`).bind(ticket,probe).first() : null
  // Pre-armed owner test. Same guardrails and native reply as a customer,
  // separate evidence. An arbitrary subject cannot bypass a single control.
  const marker=/^\[GS-VERIFY ([A-F0-9]{24})\] /.exec(subject)
  const externalTest=marker && !reason && !response.stop && !allowedProbe
    ? await db.prepare(`UPDATE probes SET ticket=?,inbound=unixepoch()
      WHERE nonce=? AND ticket IS NULL AND started>=unixepoch()-900 RETURNING ticket`)
      .bind(ticket,await digest('external-test\n'+sender+'\n'+marker[1])).first():null
  const source=allowedProbe||externalTest?'probe':'customer'
  const stop=response.stop && !!sender && sender===envelope && !sender.endsWith('@'+domain)
  const held=allowedProbe?null:reason
  const state=stop?'stopped':held||response.stop?'held':'draft'
  const insert=db.prepare(`INSERT OR IGNORE INTO inbox
    (ticket,fingerprint,recipient,source,sender,subject,body,topic,draft_subject,draft_text,state,reason)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?) RETURNING ticket`)
    .bind(ticket,fingerprint,to===hello?'hello':'support',source,sender,plain(subject,300),plain(text,8192),
      response.topic,response.subject,response.text,state,held)
  if (stop) {
    await db.batch([insert,db.prepare('INSERT OR IGNORE INTO suppressions(sender_key) VALUES(?)').bind(key)])
    return
  }
  if (!await insert.first() || held || response.stop) return

  // Serialize the decision and quota consumption in D1. Never retry an
  // ambiguous reply: the sender can already have received it.
  const claimed=await db.prepare(`UPDATE inbox SET state='sending', attempted=unixepoch()
    WHERE ticket=? AND state='draft' AND (
      (source='probe' AND ?=1) OR (
        (SELECT service_replies FROM controls WHERE id=1)=1
        AND NOT EXISTS(SELECT 1 FROM suppressions WHERE sender_key=?)
        AND NOT EXISTS(SELECT 1 FROM inbox WHERE sender=? AND attempted>unixepoch()-600)
        AND (SELECT count(*) FROM inbox WHERE source='customer'
          AND attempted>=unixepoch('now','start of day')) < (SELECT daily_limit FROM controls WHERE id=1)
      )
    ) RETURNING ticket`).bind(ticket,allowedProbe?1:0,key,sender).first()
  if (!claimed) {
    await db.prepare(`UPDATE inbox SET
      state=CASE WHEN EXISTS(SELECT 1 FROM suppressions WHERE sender_key=?) THEN 'stopped' ELSE 'draft' END,
      reason=CASE WHEN EXISTS(SELECT 1 FROM suppressions WHERE sender_key=?) THEN 'suppressed'
      WHEN (SELECT service_replies FROM controls WHERE id=1)=1 THEN 'rate_limit' ELSE 'disabled' END
      WHERE ticket=? AND state='draft'`).bind(key,key,ticket).run()
    return
  }
  if (env.CATALOG && env.AI) {
    const cleanSubject=allowedProbe?'':marker?subject.slice(marker[0].length):subject
    let timer:ReturnType<typeof setTimeout>|undefined
    try {
      const limited=new Promise<null>(resolve=>{timer=setTimeout(()=>resolve(null),12500)})
      const advice=await Promise.race([limited,consult(env,plain(cleanSubject,300),plain(text,4096),response,ticket)])
      if (advice) {
        await db.batch([
          db.prepare("UPDATE inbox SET topic=?,draft_subject=?,draft_text=? WHERE ticket=? AND state='sending'")
            .bind(advice.topic,advice.subject,advice.text,ticket),
          db.prepare("INSERT INTO agent_consultations(ticket,matched,model,plan,external_test) VALUES(?,?,?,?,?)")
            .bind(ticket,advice.matched,Number(advice.model),advice.plan,Number(!!externalTest))
        ])
        response=advice
      }
    } catch { /* keep the original safe service response if research fails */ }
    finally {if(timer!==undefined)clearTimeout(timer)}
    if (!allowedProbe && !await db.prepare(`SELECT 1 FROM controls WHERE id=1 AND service_replies=1
        AND NOT EXISTS(SELECT 1 FROM suppressions WHERE sender_key=?)`).bind(key).first()) {
      await db.prepare("UPDATE inbox SET state='held',reason='paused' WHERE ticket=?").bind(ticket).run()
      return
    }
  }
  let result:EmailSendResult
  try {
    const payload={from:to,subject:response.subject,text:response.text,headers:{'Auto-Submitted':'auto-replied'}}
    if (allowedProbe && envelope.endsWith('@cf-bounce.'+domain)) {
      // The managed return path only accepts DSNs. A separate binding can send
      // to our receipt sink ONLY, and only after claiming a one-use challenge.
      result=await env.PROBE_REPLY.send({...payload,to:sink,headers:{...payload.headers,
        'In-Reply-To':mail.messageId!,References:mail.messageId!}})
    } else {
      // Cloudflare verifies DMARC and enforces the original sender. No fallback.
      result=await message.reply(payload)
    }
  } catch (error) {
    const code=error instanceof Error?error.message:''
    const failure=/managed DSN/i.test(code)?'managed_return_path':/dmarc|authentication/i.test(code)?'authentication':
      /header/i.test(code)?'header':/quota|limit/i.test(code)?'quota':
      /verif|allow|plan/i.test(code)?'restricted':'not_confirmed'
    await db.prepare("UPDATE inbox SET state='failed',reason=? WHERE ticket=?").bind(failure,ticket).run()
    return
  }
  await db.prepare(`UPDATE inbox SET state='accepted',replied=unixepoch(),receipt=? WHERE ticket=?`)
    .bind(result?.messageId?await digest(result.messageId):null,ticket).run()
}

export default {
  async email(message,env) {await receive(message,env)},
  async scheduled(_controller,env) {
    await env.MAIL.batch([
      env.MAIL.prepare("UPDATE inbox SET state='uncertain' WHERE state='sending' AND attempted<unixepoch()-600"),
      env.MAIL.prepare("DELETE FROM inbox WHERE created<unixepoch()-2592000 OR (source='probe' AND created<unixepoch()-604800)"),
      env.MAIL.prepare("DELETE FROM probes WHERE started<unixepoch()-604800")
    ])
  }
} satisfies ExportedHandler<Env>
