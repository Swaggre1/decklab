import { mkdir, readFile, readdir, writeFile, rename, rm } from 'node:fs/promises'
const root = new URL('../public/card-art.local/', import.meta.url)
const snapshot = new URL('../public/card-library.local.json', import.meta.url)
const args = process.argv.slice(2).map(x=>x.trim().toLowerCase()).filter(Boolean)
async function main(){
  if(!args.length) throw new Error('Specify card names, search terms or passcodes; e.g. node scripts/cache-card-images.mjs Droll Fuwalos')
  const {data} = JSON.parse(await readFile(snapshot,'utf8'))
  const cards = data.filter(c=>args.some(q=>String(c.id)===q||c.name.toLowerCase().includes(q)))
  if(!cards.length||cards.length>24)throw new Error(`Matched ${cards.length} cards. Choose between 1 and 24 cards per run.`)
  await mkdir(root,{recursive:true})
  let failures=0
  for(const c of cards){
    if(!Number.isSafeInteger(c.id)||c.id<=0)throw new Error('Invalid card ID')
    const destination=new URL(`${c.id}.jpg`,root),temp=new URL(`${c.id}.jpg.tmp`,root)
    try {await readFile(destination);console.log(`Cached: ${c.name}`);continue}catch(e){if(e.code!=='ENOENT')throw e}
    try{
      const response=await fetch(`https://images.ygoprodeck.com/images/cards_small/${c.id}.jpg`,{signal:AbortSignal.timeout(30000)})
      if(!response.ok)throw new Error(`HTTP ${response.status}`)
      const bytes=new Uint8Array(await response.arrayBuffer())
      if(bytes.length<4||bytes[0]!==255||bytes[1]!==216)throw new Error('Response is not a JPEG')
      await writeFile(temp,bytes);await rename(temp,destination);console.log(`Saved: ${c.name}`)
    }catch(e){failures++;console.warn(`${c.name}: ${e.message}`)}finally{await rm(temp,{force:true})}
    await new Promise(resolve=>setTimeout(resolve,750))
  }
  const ids=(await readdir(root)).filter(s=>/^\d+\.jpg$/.test(s)).map(s=>Number(s.slice(0,-4)))
  await writeFile(new URL('manifest.json',root),JSON.stringify(ids))
  console.log(`${ids.length} cached images. ${failures} failed downloads.`)
  if(failures)process.exitCode=1
}
main().catch(e=>{console.error(e.message);process.exitCode=1})
