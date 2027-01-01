// Canonical registry of the Top 18 Global Investment Institutions tracked by Global Startup:
// Y Combinator + a16z + 16 top venture capital firms (2024–2026 startup investments).

export type TopInvestor = {
  id: string
  name: string
  zhName: string
  short: string
  zhShort: string
  website: string
  portfolioSource: string
  country: string
  isNewVc: boolean
}

export const TOP18_INVESTORS: readonly TopInvestor[] = [
  {
    id: 'yc',
    name: 'Y Combinator',
    zhName: 'Y Combinator (YC)',
    short: 'YC',
    zhShort: 'YC',
    website: 'https://www.ycombinator.com',
    portfolioSource: 'https://www.ycombinator.com/companies',
    country: 'United States',
    isNewVc: false
  },
  {
    id: 'a16z',
    name: 'Andreessen Horowitz (a16z)',
    zhName: 'Andreessen Horowitz (a16z)',
    short: 'a16z',
    zhShort: 'a16z',
    website: 'https://a16z.com',
    portfolioSource: 'https://a16z.com/portfolio/',
    country: 'United States',
    isNewVc: false
  },
  {
    id: 'sequoia',
    name: 'Sequoia Capital',
    zhName: '红杉资本 (Sequoia Capital)',
    short: 'Sequoia',
    zhShort: '红杉 Sequoia',
    website: 'https://sequoiacap.com',
    portfolioSource: 'https://sequoiacap.com/our-companies/',
    country: 'United States',
    isNewVc: true
  },
  {
    id: 'benchmark',
    name: 'Benchmark',
    zhName: 'Benchmark',
    short: 'Benchmark',
    zhShort: 'Benchmark',
    website: 'https://www.benchmark.com',
    portfolioSource: 'https://www.benchmark.com/',
    country: 'United States',
    isNewVc: true
  },
  {
    id: 'founders-fund',
    name: 'Founders Fund',
    zhName: 'Founders Fund',
    short: 'Founders Fund',
    zhShort: 'Founders Fund',
    website: 'https://foundersfund.com',
    portfolioSource: 'https://foundersfund.com/portfolio/',
    country: 'United States',
    isNewVc: true
  },
  {
    id: 'khosla',
    name: 'Khosla Ventures',
    zhName: 'Khosla Ventures',
    short: 'Khosla',
    zhShort: 'Khosla',
    website: 'https://www.khoslaventures.com',
    portfolioSource: 'https://www.khoslaventures.com/portfolio',
    country: 'United States',
    isNewVc: true
  },
  {
    id: 'lightspeed',
    name: 'Lightspeed Venture Partners',
    zhName: '光速创投 (Lightspeed)',
    short: 'Lightspeed',
    zhShort: 'Lightspeed',
    website: 'https://www.lsvp.com',
    portfolioSource: 'https://www.lsvp.com/companies',
    country: 'United States',
    isNewVc: true
  },
  {
    id: 'accel',
    name: 'Accel',
    zhName: 'Accel',
    short: 'Accel',
    zhShort: 'Accel',
    website: 'https://www.accel.com',
    portfolioSource: 'https://www.accel.com/companies',
    country: 'United States',
    isNewVc: true
  },
  {
    id: 'index',
    name: 'Index Ventures',
    zhName: 'Index Ventures',
    short: 'Index',
    zhShort: 'Index',
    website: 'https://www.indexventures.com',
    portfolioSource: 'https://www.indexventures.com/companies/',
    country: 'United Kingdom / United States',
    isNewVc: true
  },
  {
    id: 'general-catalyst',
    name: 'General Catalyst',
    zhName: 'General Catalyst',
    short: 'General Catalyst',
    zhShort: 'General Catalyst',
    website: 'https://www.generalcatalyst.com',
    portfolioSource: 'https://www.generalcatalyst.com/portfolio',
    country: 'United States',
    isNewVc: true
  },
  {
    id: 'bessemer',
    name: 'Bessemer Venture Partners',
    zhName: 'Bessemer Venture Partners',
    short: 'Bessemer',
    zhShort: 'Bessemer',
    website: 'https://www.bvp.com',
    portfolioSource: 'https://www.bvp.com/portfolio',
    country: 'United States',
    isNewVc: true
  },
  {
    id: 'kleiner-perkins',
    name: 'Kleiner Perkins',
    zhName: '凯鹏华盈 (Kleiner Perkins)',
    short: 'Kleiner Perkins',
    zhShort: 'Kleiner Perkins',
    website: 'https://www.kleinerperkins.com',
    portfolioSource: 'https://www.kleinerperkins.com/partnerships/',
    country: 'United States',
    isNewVc: true
  },
  {
    id: 'greylock',
    name: 'Greylock',
    zhName: 'Greylock',
    short: 'Greylock',
    zhShort: 'Greylock',
    website: 'https://greylock.com',
    portfolioSource: 'https://greylock.com/portfolio/',
    country: 'United States',
    isNewVc: true
  },
  {
    id: 'thrive',
    name: 'Thrive Capital',
    zhName: 'Thrive Capital',
    short: 'Thrive',
    zhShort: 'Thrive Capital',
    website: 'https://thrivecap.com',
    portfolioSource: 'https://thrivecap.com/',
    country: 'United States',
    isNewVc: true
  },
  {
    id: 'coatue',
    name: 'Coatue',
    zhName: 'Coatue',
    short: 'Coatue',
    zhShort: 'Coatue',
    website: 'https://www.coatue.com',
    portfolioSource: 'https://www.coatue.com/portfolio',
    country: 'United States',
    isNewVc: true
  },
  {
    id: 'menlo',
    name: 'Menlo Ventures',
    zhName: 'Menlo Ventures',
    short: 'Menlo',
    zhShort: 'Menlo Ventures',
    website: 'https://menlovc.com',
    portfolioSource: 'https://menlovc.com/portfolio/',
    country: 'United States',
    isNewVc: true
  },
  {
    id: 'gv',
    name: 'GV',
    zhName: 'GV (Google Ventures)',
    short: 'GV',
    zhShort: 'GV',
    website: 'https://www.gv.com',
    portfolioSource: 'https://www.gv.com/portfolio/',
    country: 'United States',
    isNewVc: true
  },
  {
    id: 'nea',
    name: 'NEA',
    zhName: '恩颐投资 (NEA)',
    short: 'NEA',
    zhShort: 'NEA',
    website: 'https://www.nea.com',
    portfolioSource: 'https://www.nea.com/portfolio',
    country: 'United States',
    isNewVc: true
  }
] as const

export const TOP16_VCS = TOP18_INVESTORS.filter(x => x.isNewVc)
export const TOP16_VC_IDS = new Set(TOP16_VCS.map(x => x.id))
export const TOP16_VC_BY_ID = Object.fromEntries(TOP16_VCS.map(x => [x.id, x]))
