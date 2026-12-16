import { useEffect, useRef, useState } from 'react'
import { normalizeMdm } from './mdmFeed'
import type { FeedReference } from './mdmFeed'
import {readSnapshot,writeSnapshot} from './browserSnapshot'
function parseSnapshot(value:unknown){const obj=value&&typeof value==='object'&&!Array.isArray(value)?value as {fetchedAt?:unknown;records?:unknown}:null;const records=Array.isArray(value)?value:obj?.records;const stamp=typeof obj?.fetchedAt==='string'&&Number.isFinite(Date.parse(obj.fetchedAt))?obj.fetchedAt:'';if(!Array.isArray(records)||records.length>5000)throw Error('Choose a valid MDM array or snapshot of up to 5,000 lists.');const parsed=normalizeMdm(records);if(!parsed.references.length)throw Error('No valid competitive decks');return {parsed,stamp,records}}
export function useMdmFeed(){
 const [references,setReferences]=useState<FeedReference[]>([]),[status,setStatus]=useState('Loading competitive decks…'),[fetchedAt,setFetchedAt]=useState('')
 const manual=useRef(false)
 async function importSnapshot(file:File){if(file.size>80_000_000)throw Error('Snapshot exceeds 80 MB');const value=parseSnapshot(JSON.parse((await file.text()).replace(/^\uFEFF/,'')));const stamp=value.stamp||new Date().toISOString();await writeSnapshot({fetchedAt:stamp,records:value.records});manual.current=true;setReferences(value.parsed.references);setFetchedAt(stamp);setStatus(`${value.parsed.references.length} lists in your browser snapshot${value.parsed.rejected.length?` · ${value.parsed.rejected.length} rejected`:''}`)}
 useEffect(()=>{const controller=new AbortController();let previous='',busy=false;async function load(){if(busy||manual.current)return;busy=true;try{
   let data:unknown, label='Master Duel Meta'
   if(import.meta.env.DEV){const r=await fetch(`${import.meta.env.BASE_URL}__decklab/mdm-feed`,{signal:controller.signal,cache:'no-store'});if(!r.ok)throw Error(`HTTP ${r.status}`);data=await r.json()}
   else{
     // Static assets are same-origin and work under a Pages project base path.
     const candidates=await Promise.allSettled([fetch(`${import.meta.env.BASE_URL}decklab-data/mdm-feed.json`,{signal:controller.signal,cache:'no-cache'}).then(async r=>{if(!r.ok)throw Error(`HTTP ${r.status}`);return parseSnapshot(await r.json())}),readSnapshot().then(v=>parseSnapshot(v))]);
     const published=candidates[0].status==='fulfilled'?candidates[0].value:null,personal=candidates[1].status==='fulfilled'?candidates[1].value:null;
     const chosen=published&&(!personal||published.stamp>=personal.stamp)?published:personal;
     if(!chosen){if(!controller.signal.aborted&&!manual.current)setStatus('No competitive feed published yet. A personal snapshot can be loaded in Data settings.');return}
     data={fetchedAt:chosen.stamp,records:chosen.records};label=chosen===published?'Master Duel Meta · site snapshot':'Personal snapshot';
   }
   const {parsed,stamp}=parseSnapshot(data);if(stamp&&stamp===previous)return;if(!controller.signal.aborted&&!manual.current){previous=stamp;setReferences(parsed.references);setFetchedAt(stamp);setStatus(`${parsed.references.length} lists · ${label}${parsed.rejected.length?` · ${parsed.rejected.length} rejected`:''}`)}
 }catch(e){if(!controller.signal.aborted&&!manual.current)setStatus(`Competitive snapshot unavailable: ${String(e)}${previous?' · Last loaded data retained':''}`)}finally{busy=false}}void load();const interval=import.meta.env.DEV?window.setInterval(()=>void load(),30000):undefined;return()=>{controller.abort();if(interval!==undefined)window.clearInterval(interval)}},[])
 return {references,status,fetchedAt,importSnapshot}
}
