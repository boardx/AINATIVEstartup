import test from 'node:test'
import assert from 'node:assert/strict'
import {classify} from '../src/demand.ts'
import {ask} from '../src/requests.ts'

const now=Date.parse('2026-12-26T05:28:00Z')/1000, day=86400
const question=(title,excerpt='')=>({
  url:'https://news.ycombinator.com/item?id=11',date:now-60,title,excerpt
})
const positive=(row)=>{
  const item=classify(row,now)
  assert.equal(item?.topic,'market',row.title+' '+row.excerpt)
  assert.equal(item.channel,0)
  assert.equal(item.expires,row.date+14*day)
  assert.equal(item.deadline,null)
  assert.deepEqual(Object.keys(item).sort(),['channel','date','deadline','expires','score','topic','url'])
}

// Public title + two short, non-contiguous original fragments. No author or
// contact fields. A request for advice is not a commercial invitation.
test('saved Ask HN #51045045 survives the existing index sanitiser and stays a research signal',async t=>{
  const original={
    title:'Ask HN: Tips to distribute AI agent product',
    story_text:'I&#x27;m building an OSS AI agent.<p>Did I target to wrong audience ?',
    objectID:'51045045',created_at_i:1798161950
  }
  const fetch=t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.equal(url.origin,'https://hn.algolia.com')
    assert.equal(url.searchParams.get('tags'),'ask_hn')
    assert.equal(url.searchParams.get('hitsPerPage'),'100')
    assert.equal(options.redirect,'error')
    return Response.json({hits:[original]})
  })
  const [row]=await ask(now)
  assert.equal(fetch.mock.callCount(),1)
  assert.equal(row.url,'https://news.ycombinator.com/item?id=51045045')
  positive(row)
  assert.equal(classify(row,row.date+14*day),null)
})

// The remaining examples are synthetic counterfactuals, not buyer posts.
const requests=[
  ['Ask HN: Which market should we enter first?', 'We are building an AI assistant for local clinics and pharmacies.'],
  ['Ask HN: Advice on go-to-market for our AI startup?', 'We need to choose a launch segment.'],
  ['Ask HN: How should we position our LLM product for legal teams?'],
  ['Which customer segment should we target first?', 'I am a co-founder of an AI company serving scheduling teams.'],
  ['Ask HN: How can I differentiate my AI tool from existing competitors?'],
  ['Ask HN: Competitor research for my startup', 'I built an AI transcription tool. I need help mapping our competitors before launch.'],
  ['Ask HN: Need independent feedback on our technical roadmap', 'We are building a generative AI app.'],
  ['Ask HN: Should we fine-tune or use RAG?', 'We’re a two-person team building an LLM product for insurers.'],
  ['Ask HN: How do we compare self-hosting and a hosted API?', 'We run an AI startup for medical records.'],
  ['Ask HN: Can anyone evaluate our market entry strategy?', 'Our AI platform needs an independent assessment this month.']
]
test('synthetic founder questions require a strategic decision as well as product ownership',()=>{
  for(const pair of requests)positive(question(...pair))
})

const exclusions=[
  ['Ask HN: How do you stay motivated at an AI startup?'],
  ['Ask HN: What do you think about AI startups?'],
  ['What is the best advice for AI founders?'],
  ['Ask HN: How can we position our product for restaurants?', 'We are building a scheduling app.'],
  ['Ask HN: How should we position this AI tool?', 'For my college marketing assignment.'],
  ['Ask HN: How do you run your AI agents?', 'Just curious about hosting.'],
  ['We are building an AI product. We have a market entry strategy. How do you manage your time?'],
  ['Ask HN: We are building an LLM product. Any feedback?'],
  ['What are you using at your AI startup?', 'My team works in insurance.'],
  ['Ask HN: I built a new AI service', 'Try it free and leave feedback on my positioning.'],
  ['Show HN: How to distribute an AI product', 'We are building an AI agent.'],
  ['Tell HN: How to position our AI startup'],
  ['Ask HN: Who is hiring?', 'We need help with competitive research for our AI startup.'],
  ['Ask HN: Looking for a co-founder to run go-to-market for our AI startup'],
  ['Ask HN: We need a growth marketer for our AI startup', 'Our focus is competitive research.'],
  ['Looking for founders interested in competitor research', 'We offer a positioning audit for your AI startup.'],
  ['Ask HN: Need help with competitor research?', 'We help AI startups enter new markets. Book a demo.'],
  ['Ask HN: How do we position our AI product?', 'Join our waitlist for beta access.'],
  ['Ask HN: Competitor analysis for our AI startup', 'We are not looking for advice on positioning.'],
  ['Ask HN: How do we position our AI product?', 'No pitches.'],
  ['Ask HN: Need help with market entry for our AI startup', 'Consulting services only.'],
  ['How should we position our AI startup?', 'We already found a provider.'],
  ['Ask HN: Should we deploy a patch?', 'We are building an AI agent. A Python test fails.'],
  ['Looking for a startup database job', 'Can anyone recommend AI startups?']
]
test('synthetic recruitment, promotion, closed requests and general discussion stay out',()=>{
  for(const pair of exclusions)assert.equal(classify(question(...pair),now),null,pair.join(' '))
})

test('nearby synthetic terms do not turn infrastructure support, a tutorial or a refusal into a strategy request',()=>{
  const intro='We are building an AI assistant for pharmacies.'
  for(const title of [
    'Ask HN: RAG vs. fine-tuning?',
    'Ask HN: Can anyone review our market-entry plan?',
    'Which niche should we target first?'
  ])positive(question(title,intro))
  for(const title of [
    'How do we distribute inference across GPUs?',
    'Which market data API would you use?',
    'Is RAG or retrieval augmented generation the correct spelling?',
    'I wrote a guide on how to position our product',
    'We no longer need advice on positioning',
    'We don t need help with our go-to-market plan'
  ])assert.equal(classify(question(title,intro),now),null,title)
})

test('the founder branch never widens age, source, deadline or procurement rules',()=>{
  const row=question(...requests.at(-1))
  positive({...row,date:now-14*day+1})
  for(const patch of [
    {date:now-14*day},{date:now+1},{closed:true},{deadline:now+day},{procurementId:'ocds-abcdef-id'},
    {url:row.url+'&extra=1'},{url:row.url.replace('.com','.com.invalid')},
    {url:'https://www.find-tender.service.gov.uk/Notice/123456-2026',deadline:now+day,
      title:'We are building an AI agent. How should we position our product?'}
  ])assert.equal(classify({...row,...patch},now),null,JSON.stringify(patch))
  assert.equal(classify(question('Ask HN: What do you use for startup discovery?'),now)?.topic,'research')
  assert.equal(classify(question('Ask HN: Looking for a competitor monitoring tool'),now)?.topic,'market')
})

test('early customer interviews and conversion are research-only signals for explicit AI maker questions',()=>{
  for(const title of ['Which trial users should we interview first?', 'How do we define our ICP?', 'How do we convert free users to paying customers?', 'How do I improve trial-to-paid conversion?']){
    positive(question(title,'We are building an AI scheduling assistant.'))
    for(const text of ['I am writing a paper about conversion.','We built an AI app. Sign up for our free trial.', 'We are building an AI app. No vendors please.'])
      assert.equal(classify(question(title,text),now),null)
  }
  assert.equal(classify(question('We improved trial-to-paid conversion','We are building an AI assistant.'),now),null)
})
