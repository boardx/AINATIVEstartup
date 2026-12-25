import fs from 'node:fs'
const ui='sparkles chart-no-axes-combined database building-2 bookmark history arrow-up-right arrow-up arrow-right arrow-left chevron-right chevron-left chevron-down chevrons-up-down focus scale headphones refresh-cw code-xml briefcase-business compass globe search x panel-right open-in-new external-link plus trash-2 download copy check clock-3 info thumbs-up thumbs-down loader-circle list-filter menu file-text circle-help mail shield-check wand-sparkles activity lightbulb target flask-conical workflow git-branch stethoscope audio-lines book-open layers radar check-check pen-line settings-2 panel-top play funnel folders mouse-pointer-2 send messages-square scan-search binoculars circle-plus bolt'.split(' ').filter(x=>x!=='open-in-new')
const logos='deepgram elevenlabs replit cursor n8n perplexity langchain mistralai'.split(' ')
const symbol=(name,isLogo=false)=>{
 const path='node_modules/'+(isLogo?'simple-icons':'lucide-static')+'/icons/'+name+'.svg'
 const content=fs.readFileSync(path,'utf8').split(/<svg[^>]+>/).pop().split('</svg>')[0].replace(/<title>.*?<\/title>/,'')
 return '<symbol id="'+name+'" viewBox="0 0 24 24">'+content+'</symbol>'
}
fs.writeFileSync('public/icons.svg','<svg xmlns="http://www.w3.org/2000/svg">'+ui.map(i=>symbol(i)).join('')+logos.map(i=>symbol(i,true)).join('')+'</svg>')
fs.copyFileSync('node_modules/lucide-static/LICENSE','public/lucide-license.txt')
