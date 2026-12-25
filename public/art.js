import land from './land.js'

// Decorative connections between cities, independent of company sample counts.
export function paint(canvas){
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(!w||!h)return
  const ratio=Math.min(devicePixelRatio||1,2)
  canvas.width=w*ratio
  canvas.height=h*ratio
  const ctx=canvas.getContext('2d')
  ctx.scale(ratio,ratio)
  const mobile=w<700
  const dx=Math.min(6,w/(mobile?226:316))
  const dy=Math.min(h/(mobile?119:138),dx*1.12)
  const y0=mobile?h*.33:h*.45
  const project=([lng,lat])=>[w/2+(lng-3)*dx,y0+(20-lat)*dy+Math.pow(lng/153,2)*13]
  const dot=(x,y,r,color)=>{
    ctx.fillStyle=color
    ctx.beginPath()
    ctx.arc(x,y,r,0,Math.PI*2)
    ctx.fill()
  }
  const blur=mobile?.52:1
  const fade=x=>Math.min(1,Math.pow(Math.max(0,Math.abs(x-w/2)/(w/2)),2.1)*1.68)
  for(const [i,row] of land.entries()){
    for(let j=0;j<row.length;j+=2){
      for(let lng=row[j];lng<row[j+1];lng++){
        const [x,y]=project([lng,85-i])
        if(x<0||x>w||y<0||y>h)continue
        const coverage=fade(x)*blur*Math.min(1,y/(h*.26),(h-y)/(h*.32))
        if(coverage<.04)continue
        const light=.76+Math.sin(i*.11+lng*.08)*.17+Math.sin(lng*.29-i*.16)*.07
        dot(x,y,Math.min(dx,dy)*.326,`rgba(${lng>0?'96,107,239':'131,91,238'},${coverage*light*.51})`)
      }
    }
  }
  const cities=[[-122,38],[-74,41],[-99,19],[-46,-23],[-123,49],[0,51],[77,29],[104,1],[139,36],[121,31],[151,-34],[116,40]]
  const circleColor=x=>x<w/2?'113,65,231':'61,94,237'
  for(const [start,end,bend] of [[0,1,33],[1,3,16],[4,2,24],[1,5,28],[8,9,11],[6,8,38],[7,10,31],[7,9,16],[8,10,28],[11,5,23]]){
    const [x,y]=project(cities[start]),[X,Y]=project(cities[end])
    const left=X<x
    ctx.beginPath()
    ctx.moveTo(x,y)
    const gradient=ctx.createLinearGradient(x,y,X,Y)
    gradient.addColorStop(0,`rgba(${circleColor(x)},${blur*fade(x)*.53})`)
    gradient.addColorStop(1,`rgba(${circleColor(X)},${blur*fade(X)*.38})`)
    ctx.strokeStyle=gradient
    ctx.lineWidth=1.05
    ctx.quadraticCurveTo((x+X)/2+(left?-1:1)*(Y-y)*.22,Math.min(y,Y)-bend*dy,X,Y)
    ctx.stroke()
  }
  for(const city of cities){
    const [x,y]=project(city),alpha=fade(x)*blur
    if(alpha<.23)continue
    const ink=circleColor(x),r=mobile?2:3.5
    dot(x,y,r*3,`rgba(${ink},${alpha*.15})`)
    dot(x,y,r*1.5,`rgba(255,255,255,${alpha*.9})`)
    dot(x,y,r,`rgba(${ink},${alpha})`)
  }
}
