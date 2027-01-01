// Copy only approved contracts from the shared foundation. Review new hashes before upgrading.
import {readFileSync,mkdirSync,writeFileSync,existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {dirname} from 'node:path'
const pinned={
 'sdk.mjs':'24168a384d837c9be9d8838481b9699738ce3112eb4d30665946b7fd85b3b7f9',
 'access-jwt/adapter.mjs':'18a8458ade577f4aa6901252cdfc4b6857a727e5f90af17521580ed39ffa2a05',
 'access-jwt/package.json':'5f84a465eeeac03584fa58daebc5cafde38eb975998b1312a03cc0075f275bd7',
 'access-jwt/package-lock.json':'0d8f361244638e83b3aaffda4bbb7e258886b5ec877d8e381e4909b2a19f31ab',
}
for(const [path,digest] of Object.entries(pinned)){
 const target='.local/gs-admin-v1/'+path
 const local=existsSync(target)
 const file=readFileSync(local?target:'../agent-nerve-center/integrations/admin-foundation/'+path)
 if(createHash('sha256').update(file).digest('hex')!==digest)throw Error('Foundation review needed for '+path)
 if(!local){
  mkdirSync(dirname(target),{recursive:true})
  writeFileSync(target,file,{flag:'wx'})
 }
}
console.log('4 shared dependency checks passed')

