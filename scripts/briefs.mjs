import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
const base=process.argv[2]||'https://global-startup.org'
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
  const page=await browser.newPage({locale:'zh-CN'})
  await page.goto(base+'/#insights',{waitUntil:'networkidle'})
  await page.waitForSelector('.ix-brief')
  assert.equal(await page.locator('.ix-brief').count(),3)
  await page.evaluate(()=>{
    for(const link of document.querySelectorAll('a[href^="#"]'))link.href='https://global-startup.org/'+link.getAttribute('href')
    document.title='Global Startup · Startup Insights'
  })
  const dir='output/pdf'
  await mkdir(dir,{recursive:true})
  const path=dir+'/Global-Startup-Insights.pdf'
  await page.pdf({path,format:'A4',preferCSSPageSize:true,printBackground:true,tagged:true,
    displayHeaderFooter:true,headerTemplate:'<div></div>',
    footerTemplate:'<div style="font:10px Arial;color:#67677a;width:100%;margin:0 15mm;display:flex;justify-content:space-between"><span>global-startup.org　 /　 Startup Insights</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>'})
  console.log(path)
}finally{await browser.close()}
