import {chromium} from 'playwright'
import {mkdirSync} from 'node:fs'
const base=process.argv[2]||'http://127.0.0.1:8794'
const browser=await chromium.launch({channel:'chrome',headless:true})
mkdirSync('.local',{recursive:true})
try{
  for (const [width,height] of [[1440,960],[390,844]]) {
    const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1,locale:'zh-CN'})
    page.on('pageerror',e=>console.error(e.message))
    page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,220))})
    await page.goto(base,{waitUntil:'networkidle'})
    await page.screenshot({path:'.local/home'+width+'.png'})
    if(!await page.locator('#idea').count())continue
    if(await page.locator('nav [href="#cohorts"]').count()) {
      await page.locator('nav [href="#cohorts"]').click()
      await page.waitForSelector('#program')
      await page.screenshot({path:'.local/programs'+width+'.png'})
    }
  }
} finally {await browser.close()}
