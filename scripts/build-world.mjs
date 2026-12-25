// Generate run lengths for dotted land silhouettes from Natural Earth public domain data.
// https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_110m_land.geojson
import {readFileSync,writeFileSync} from 'node:fs'
const {features}=JSON.parse(readFileSync(process.argv[2]||'.local/continents.geojson','utf8'))
const rows=[]
const rings=features.flatMap(f=>f.geometry.type==='Polygon'?f.geometry.coordinates:f.geometry.coordinates.flat())
for(let lat=85;lat>=-60;lat--){
  const crossings=[]
  for(const ring of rings){
    for(let j=1;j<ring.length;j++){
      const [a,b]=ring[j-1],[c,d]=ring[j]
      if((b>lat)!==(d>lat))crossings.push(Math.round(a+(lat-b)*(c-a)/(d-b)))
    }
  }
  const sorted=crossings.sort((a,b)=>a-b)
  if(sorted.length%2)throw Error('Unpaired intersection')
  rows.push(sorted)
}
writeFileSync('public/land.js','// Land silhouettes derived from Natural Earth 1:110m.\nexport default '+JSON.stringify(rows)+'\n')
