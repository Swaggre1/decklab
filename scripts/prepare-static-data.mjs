// Run AFTER Vite build. Personal data never enters the public deployment by default.
import { readFile, writeFile, mkdir, rm, readdir, copyFile, stat } from 'node:fs/promises'
import { resolve, join } from 'node:path'
const mode=process.argv[2];if(!['--personal','--public'].includes(mode))throw Error('Use --personal (local preview only) or --public (CI).')
const personal=mode==='--personal';if(personal&&process.env.GITHUB_ACTIONS==='true')throw Error('Personal preview is forbidden in CI.')
const feed=personal||process.env.DECKLAB_PUBLISH_MDM==='true',art=personal||process.env.DECKLAB_PUBLISH_ARTWORK==='true';const dist=resolve('dist');await stat(join(dist,'index.html'))
const target=join(dist,'decklab-data'),artTarget=join(dist,'card-art.local');await rm(target,{recursive:true,force:true});await rm(artTarget,{recursive:true,force:true});await rm(join(dist,'.decklab-local'),{recursive:true,force:true});await rm(join(dist,'mdm-feed.json'),{force:true});
if(feed){
 const source=JSON.parse(await readFile('.decklab-local/mdm-feed.json','utf8'));if(!Array.isArray(source.records)||!source.records.length||source.records.length>5000||!Number.isFinite(Date.parse(source.fetchedAt)))throw Error('Invalid competitive snapshot');
 // Only fields consumed by the application; never publish raw author IDs, roles or notes.
 const rows=source.records.map(r=>{if(typeof r._id!=='string'||!Number.isFinite(Date.parse(r.created))||!Array.isArray(r.main)||!Array.isArray(r.extra)||typeof r.deckType?.name!=='string')throw Error('Invalid deck record');const zone=a=>a.map(e=>({card:{_id:e.card._id,name:e.card.name},amount:e.amount}));return {_id:r._id,created:r.created,author:typeof r.author==='string'?r.author:{username:r.author?.username},url:r.url,deckType:{name:r.deckType.name},rankedType:r.rankedType?{name:r.rankedType.name}:undefined,tournamentType:r.tournamentType?{name:r.tournamentType.name}:undefined,engines:(r.engines??[]).map(e=>({name:e.name})),main:zone(r.main),extra:zone(r.extra),side:zone(r.side??[]),urPrice:r.urPrice,srPrice:r.srPrice,illegal:r.illegal}})
 await mkdir(target,{recursive:true});await writeFile(join(target,'mdm-feed.json'),JSON.stringify({fetchedAt:source.fetchedAt,records:rows}));console.log(`Prepared ${rows.length} competitive records`)
}
if(art){
 const source=resolve('public/card-art.local');let files=[];try{files=await readdir(source)}catch(e){if(e.code!=='ENOENT')throw e}const catalog=JSON.parse(await readFile('public/card-library.local.json','utf8'));const valid=new Set(catalog.data.map(c=>c.id));const ids=[];let bytes=0;await mkdir(artTarget,{recursive:true});for(const f of files){if(!/^[1-9]\d*\.jpg$/.test(f))continue;const id=Number(f.slice(0,-4));if(!valid.has(id))continue;const path=join(source,f);const data=await readFile(path);if(data.length<4||data.length>2_000_000||data[0]!==255||data[1]!==216||data.at(-2)!==255||data.at(-1)!==217)continue;bytes+=data.length;if(bytes>650_000_000)throw Error('Artwork exceeds 650 MB deployment budget');await copyFile(path,join(artTarget,f));ids.push(id)}await writeFile(join(artTarget,'manifest.json'),JSON.stringify(ids));console.log(`Prepared ${ids.length} cached card images (${Math.round(bytes/1e6)} MB)`)
}
console.log(personal?'Personal preview prepared. Do not upload this dist directory.':'Public asset staging complete (only explicitly enabled sources included).')
