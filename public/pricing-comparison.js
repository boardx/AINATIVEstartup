const $=s=>document.querySelector(s)
const money=(value,digits=2)=>value.toLocaleString('en-US',{style:'currency',currency:'USD',minimumFractionDigits:digits,maximumFractionDigits:digits})
const labels=['Monthly base fee ($)','Included tasks','Extra cost per task ($)']
$('#plans').innerHTML=[[49,500,.09],[149,2500,.05],[249,10000,.02]].map((row,index)=>
  `<section class="card"><h2>Plan ${'ABC'[index]}</h2>${row.map((n,i)=>`<label>${labels[i]}<input type="number" required value="${n}" min="0" max="10000000" step="${[.01,1,.0001][i]}"></label>`).join('')}<output></output></section>`).join('')
function update(){
  const cards=[...document.querySelectorAll('#plans section')],qty=$('#units').valueAsNumber
  const valid=[...document.querySelectorAll('input')].every(el=>el.validity.valid)
  const values=cards.map(card=>{
    const [base,included,unit]=[...card.querySelectorAll('input')].map(el=>el.valueAsNumber)
    return Math.round((base+Math.max(qty-included,0)*unit)*100)/100
  })
  const min=Math.min(...values)
  const best=[]
  cards.forEach((card,i)=>{
    const selected=valid&&min===values[i]
    if(selected)best.push('Plan '+'ABC'[i])
    card.classList.toggle('best',selected)
    card.querySelector('output').innerHTML=valid?money(values[i])+'<small>Per month · '+money(values[i]/qty,4)+' per task</small>':'—'
  })
  $('#summary').textContent=valid?best.join(' and ')+' · '+money(min)+' per month':'Check the volume and prices before comparing.'
}
document.addEventListener('input',update)
$('#print').addEventListener('click',()=>window.print())
update()
