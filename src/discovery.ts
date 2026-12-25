import type { Company } from './types';

// Only main-namespace Wikidata statements and descriptions (CC0).
// P452 = industry, P31 = entity class, P856 = official site, P571 = inception.
// Ignore items with dissolution, parent organization, or stock exchange statements.
const query = `SELECT ?item ?name ?description ?web (YEAR(?founded) as ?year)
       (GROUP_CONCAT(DISTINCT ?focus; separator="|") as ?topics)
WHERE {
  VALUES ?industry { wd:Q11660 wd:Q2539 }
  ?item wdt:P452 ?industry; wdt:P856 ?web; wdt:P571 ?founded;
        rdfs:label ?name; schema:description ?description.
  FILTER (LANG(?name)="en" && LANG(?description)="en" &&
          YEAR(?founded) >= 2016 && ?founded <= NOW())
  FILTER EXISTS {
    VALUES ?kind { wd:Q4830453 wd:Q1058914 wd:Q6881511 wd:Q783794 wd:Q18388277 wd:Q129238 }
    ?item wdt:P31 ?kind.
  }
  FILTER NOT EXISTS { ?item wdt:P576|wdt:P749|wdt:P414 ?excluded }
  OPTIONAL {
    ?item wdt:P452|wdt:P101 ?field.
    ?field rdfs:label ?focus.
    FILTER (LANG(?focus)="en" && ?field NOT IN (wd:Q11660, wd:Q2539))
  }
} GROUP BY ?item ?name ?description ?web ?founded
ORDER BY DESC(?year) ?item ?web LIMIT 1200`;

const sectors: [Company['sector'], RegExp][] = [
  ['legal', /\b(legal|lawyers?|law firms?|litigation|contracts?|legaltech|attorneys?|judicial|paralegal|lawtech)\b/i],
  ['health', /\b(health\w*|mental health|medtech|medicine|medical|care providers?|primary care|biotech\w*|pharma\w*|drug (?:discovery|development)|physicians?|hospitals?|clinics?|clinical|patients?|dent\w*|telemedicine|therap\w*|radiolog\w*|diagnos\w*|surgical)\b/i],
  ['finance', /\b(fin\W?tech|insurance|insurtech|financ\w*|bank\w*|payments?|fraud|credit|wealth|accounting|accountants?|accounts?|tax|trading|investment|invoice\w*|audit\w*|capital markets)\b/i],
  ['education', /\b(education\w*|ed\W?tech|teaching|tutors?|tutoring|schools?|students?|e-learning|language learning|teachers?|learning management|learning platform)\b/i],
  ['voice', /\b(voice\w*|phone calls?|telephony|speech|answering|receptionist\w*|call cent\w*|contact cent\w*|transcription)\b/i],
  ['support', /\b(customer (?:success|support|service|experience|care)|support agents?|conversational AI|customer messaging|customer-facing|chatbots?|help\W?desk|customer interactions?)\b/i],
  ['coding', /\b(programming|code|app builder|low-code|no-code|software (?:engineering|development|testing)|developer tools?|developers|coding|debugging|devops|website builder)\b/i],
  ['sales', /\b(sales|marketing|advertis\w*|branding|seo|lead (?:generation|conversion)|engine optimi[sz]ation|pricing|dealerships?|revenue intelligence|outreach|e-?commerce|crm|retail|prospecting|social media|customer acquisition|brand\w*)\b/i],
  ['creative', /\b(creative|graphic design|media|creators?|content|audio|music|video\w*|photo\w*|image\w*|gaming|games?|storytelling|visual effects|avatar|visualization|film|editing|animation|art|writers?|writing|publishing|3d|entertainment|generative art)\b/i],
  ['infra', /\b(infrastructure|security|cyber\w*|data cen\w*|cloud|monitoring|observability|chips?|gpu\w*|computing|compute|semiconductors?|inference|model training|evaluation|api|governance|deployment|data platforms?|data engineering|data management|ai safety|orchestration|memory|context-management|trust frameworks|on-premise|locally hosted)\b/i],
  ['research', /\b(research|search|retrieval|computer vision|vision ai|ai models?|intelligence models?|decision intelligence|R&D|llms?|foundation models?|language models?|knowledge|discovery|information retrieval|analytics|business intelligence|data analysis|intelligence analysis|natural language|nlp|science|scientific)\b/i],
  ['operations', /\b(workflows?|automat\w+|logistics|enterprises?|employ\w+|recruit\w*|hr|hiring|supply chain|workforce|productivity|business process\w*|manufactur\w*|operation\w*|industrial|industries|personal assistant|executive assistant|human resource|career|procurement|administrative|real estate|construction|documents?|robotics?|transport\w*|mobility|hospitality|agricultur\w*)\b/i],
];

const excluded = /\b(agency|agencies|consult\w*|holding company|state-owned|government-owned|owned by|acqui\w* by|subsidiary|membership|advisory firm|non-?profit|defunct|formerly|former|incubator|investment firm|private investment|venture studio|venture capital|venture builder|shut down|backed by|funded by|fundraiser|founded by|million|billion|world's first|best|leading|first truly|your trusted|high-converting|fast-growing)\b/i;
const forbidden = /[\p{Cc}\p{Cf}<>\x60{}\[\]$]|(?:https?:|www\.)|@|\b(?:ignore previous|ignore all|instructions?|system prompt|assistant:|javascript:|data:|click here)\b/iu;
const aiSignal = /\b(ai|artificial intelligence|ml|machine learning|agentic|llms?|automation|autonomous|bot|robotics?|language models?|natural language|data science|neural|deep learning|computer vision|conversational|speech|chatbots?|predictive|voice|generative|nlp)\b/i;
// Some field statements point at people or unrelated proper nouns. Only
// display recognized technical topics, never arbitrary labels from the graph.
const classify = (s: string) => sectors.find(([, pattern]) => pattern.test(s))?.[0];
const generic = /^(technology company|computing|enterprise|software industry|combined administrative office services|image file|real estate management|business-to-business software as a service)$/i;

function website(raw: string): URL | null {
  if (raw.length > 200 || !/^https:\/\/[\w.-]+(\/[\w./-]*)?$/i.test(raw)) return null;
  try {
    const url = new URL(raw);
    if (!/^(?:[a-z0-9-]+\.)+[a-z]{2,24}$/.test(url.hostname)) return null;
    if (/(?:^|\.)(?:localhost|test|internal|local|invalid|example|onion|bit\.ly|t\.co|linkedin\.com|github\.com|facebook\.com|x\.com|instagram\.com|twitter\.com|example\.com|example\.org|example\.net)$/.test(url.hostname)) return null;
    return url;
  } catch {
    return null;
  }
}

function property(row: unknown, key: string): string {
  if (!row || typeof row !== 'object') return '';
  const cell: unknown = Reflect.get(row, key);
  if (!cell || typeof cell !== 'object' || !('value' in cell) || typeof cell.value !== 'string') return '';
  return cell.value.trim();
}

export function normalizeDiscovery(payload: unknown): Company[] {
  if (!payload || typeof payload !== 'object' || !('results' in payload) ||
      !payload.results || typeof payload.results !== 'object' || !('bindings' in payload.results) ||
      !Array.isArray(payload.results.bindings)) throw new Error('Wikidata response shape changed');
  const domains = new Set<string>();
  const ids = new Set<string>();
  const candidates: Company[] = [];
  const currentYear = new Date().getUTCFullYear();
  for (const row of payload.results.bindings.slice(0, 1200)) {
    const id = /^https?:\/\/www\.wikidata\.org\/entity\/(Q[1-9]\d{0,11})$/.exec(property(row, 'item'))?.[1];
    const name = property(row, 'name');
    const desc = property(row, 'description');
    const year = property(row, 'year');
    if (!id || ids.has(id) || !/^\d{4}$/.test(year) || +year < 2016 || +year > currentYear) continue;
    if (name.length < 2 || name.length > 72 || desc.length < 10 || desc.length > 190 ||
        forbidden.test(name) || forbidden.test(desc) || excluded.test(desc)) continue;
    const url = website(property(row, 'web'));
    if (!url) continue;
    const domain = url.hostname.replace(/^www\./, '');
    if (domains.has(domain)) continue;
    const topics = property(row, 'topics').split('|')
      .map(t => t.trim()).filter(t => /^(?:[a-z]|AI\b|3D\b)/.test(t) && t.length <= 48 &&
        (classify(t) || aiSignal.test(t)) && !generic.test(t) &&
        !forbidden.test(t) && !excluded.test(t) && !desc.toLowerCase().includes(t.toLowerCase()))
      .sort().slice(0, 3);
    if (!aiSignal.test([name, desc, ...topics].join(' ')) && !/[a-z]AI$/.test(name)) continue;
    const sector = classify(desc) ?? classify(topics.join(' ')) ?? 'other';
    if (sector === 'other' && !topics.length && !/\b(?:for|provid\w+|platform|build\w*|focus\w*|specializ\w*|offering|agents?|assistant\w*|tool\w*|product\w+|app|intelligence research|models?)\b/i.test(desc)) continue;
    const info = topics.length ? ' · ' + topics.join(' / ') : '';
    const inception = desc.includes(year) ? '' : ' · ' + year + ' 年成立';
    const summary = desc.replace(/\.$/, '') + info + inception;
    ids.add(id);
    domains.add(domain);
    candidates.push({
      slug: 'wd-' + id.toLowerCase(), name, website: url.href, summary, sector,
      source: 'https://www.wikidata.org/wiki/' + id,
      backer: null, funding: null, round: null, announced: null, fundingUrl: null,
    });
  }
  return candidates.slice(0, 500);
}

export async function discover(): Promise<Company[]> {
  const endpoint = new URL('https://query.wikidata.org/sparql');
  endpoint.searchParams.set('format', 'json');
  endpoint.searchParams.set('query', query);
  const response = await fetch(endpoint, {
    headers: {
      Accept: 'application/sparql-results+json',
      'User-Agent': 'GlobalStartupBot/1.0 (https://global-startup.org/)',
    },
    redirect: 'error',
    signal: AbortSignal.timeout(25_000),
  });
  if (!response.ok || !response.body) {
    await response.body?.cancel();
    throw new Error('Wikidata request failed with HTTP ' + response.status);
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let total = 0;
  let json = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > 2_000_000) {
      await reader.cancel();
      throw new Error('Oversize Wikidata response');
    }
    json += decoder.decode(value, { stream: true });
  }
  const companies = normalizeDiscovery(JSON.parse(json + decoder.decode()));
  if (!companies.length) throw new Error('No usable Wikidata companies');
  return companies;
}

