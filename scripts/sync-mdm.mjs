import { readFile, mkdir, writeFile, rename, rm } from 'node:fs/promises'
import { resolve } from 'node:path'
const args=process.argv.slice(2),fromFile=args[0]==='--file',limit=Number(args[0]??100),pages=fromFile?1:Number(args[1]??1),archetype=fromFile?'':args.slice(2).join(' ').trim()
if(!fromFile&&(!Number.isInteger(pages)||pages<1||pages>10))throw Error('Choose 1–10 pages')
if(!fromFile&&(!Number.isInteger(limit)||limit<1||limit>100))throw Error('Choose a page size from 1 to 100')
if(fromFile&&args.length!==2)throw Error('Usage: node scripts/sync-mdm.mjs --file <path>')
const validRecord=r=>r&&typeof r._id==='string'&&Number.isFinite(Date.parse(r.created))&&Array.isArray(r.main)&&Array.isArray(r.extra)&&typeof r.deckType?.name==='string'
let records
if(fromFile)records=JSON.parse((await readFile(args[1],'utf8')).replace(/^\uFEFF/,''))
else{
 let typeId='';if(archetype){const previous=JSON.parse(await readFile('.decklab-local/mdm-feed.json','utf8'));typeId=previous.records.find(r=>r.deckType?.name?.toLowerCase()===archetype.toLowerCase())?.deckType?._id;if(!typeId)throw Error('Archetype not found in local feed. Sync recent decks first.');}
 records=[];const seen=new Set();let offset=0;for(let page=0;page<pages;page++){const q=new URLSearchParams({sort:'-created',limit:String(limit),skip:String(offset)});if(typeId)q.set('deckType',typeId);const r=await fetch(`https://www.masterduelmeta.com/api/v1/top-decks?${q}`,{signal:AbortSignal.timeout(30000),headers:{Accept:'application/json'}});if(!r.ok)throw Error(`MDM returned HTTP ${r.status}; existing cache unchanged`);const batch=await r.json();if(!Array.isArray(batch)||batch.some(row=>!validRecord(row)||typeId&&row.deckType._id!==typeId))throw Error('Unexpected or unfiltered response; existing cache unchanged');if(!batch.length)break;const fresh=batch.filter(row=>!seen.has(row._id));if(!fresh.length){console.warn('Pagination returned repeated records; stopping.');break}for(const row of fresh){seen.add(row._id);records.push(row)}offset+=batch.length;console.log(`Page ${page+1}: ${fresh.length} new records`);if(fresh.length!==batch.length){console.warn('Overlapping pages; stopping to avoid incomplete counts.');break}if(page+1<pages)await new Promise(r=>setTimeout(r,1500))}
}
if(!Array.isArray(records)||!records.length||records.length>1000||records.some(r=>!validRecord(r)))throw Error('Unexpected API response; existing cache unchanged')
const dir=resolve('.decklab-local');await mkdir(dir,{recursive:true});const path=resolve(dir,'mdm-feed.json')
let old=[];try{const existing=JSON.parse(await readFile(path,'utf8'));if(!Array.isArray(existing.records)||existing.records.some(r=>!validRecord(r)))throw Error('Invalid existing snapshot. Back it up before retrying.');old=existing.records}catch(e){if(e.code!=='ENOENT')throw e}
const rows=new Map(old.map(r=>[r._id,r]));for(const r of records)rows.set(r._id,r)
const merged=[...rows.values()].sort((a,b)=>Date.parse(b.created)-Date.parse(a.created)).slice(0,5000)
try{await writeFile(path+'.tmp',JSON.stringify({fetchedAt:new Date().toISOString(),records:merged}));await rename(path+'.tmp',path)}finally{await rm(path+'.tmp',{force:true})}
console.log(`Received ${records.length} records. Local archive: ${merged.length} unique decks (maximum 5,000). Newest: ${merged[0].created}.`)
