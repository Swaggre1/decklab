import { useEffect, useMemo, useRef, useState } from 'react'
import {importPersonalArtwork,restorePersonalArtwork} from '../library/browserArtwork'
import { parseLibrary } from '../library/catalog'
import type { LibraryCard } from '../library/catalog'
export function useDiscoveryLibrary(){
  const [cards,setCards]=useState<LibraryCard[]>([]),[art,setArt]=useState<number[]>([]),[status,setStatus]=useState('Loading card catalog…')
  const [artEnabled,setArtEnabled]=useState(import.meta.env.DEV),[artStatus,setArtStatus]=useState(''),[artBusy,setArtBusy]=useState(false)
  const seen=useRef(new Set<number>()),busy=useRef(false)
  useEffect(()=>{const c=new AbortController();async function load(){try{const r=await fetch(`${import.meta.env.BASE_URL}card-library.local.json`,{signal:c.signal});if(!r.ok)throw Error(`HTTP ${r.status}`);const library=parseLibrary(await r.json());if(!c.signal.aborted){setCards(library.cards);setStatus('')}}catch(e){if(!c.signal.aborted)setStatus(`Card catalog unavailable: ${String(e)}`)}try{const r=await fetch(`${import.meta.env.BASE_URL}card-art.local/manifest.json`,{signal:c.signal});if(r.ok){const a:unknown=await r.json();if(Array.isArray(a)&&a.every(n=>Number.isSafeInteger(n))&&!c.signal.aborted)setArt(previous=>[...new Set([...previous,...a])])}}catch{/* optional artwork */}}void load();return()=>c.abort()},[])
  useEffect(()=>{if(import.meta.env.DEV)return;let cancelled=false;void restorePersonalArtwork().then(ids=>{if(!cancelled)setArt(previous=>[...new Set([...previous,...ids])])}).catch(()=>{if(!cancelled)setArtStatus('Personal artwork storage unavailable')});return()=>{cancelled=true}},[])
  async function importArtwork(files:File[]){setArtStatus('Importing artwork into this browser…');try{const result=await importPersonalArtwork(files);setArt(previous=>[...new Set([...previous,...result.ids])]);setArtStatus(`${result.imported.toLocaleString()} images imported`)}catch(e){setArtStatus(String(e));throw e}}
  async function loadArtwork(ids:readonly number[],automatic=false){
    if(!import.meta.env.DEV||busy.current)return
    const wanted=[...new Set(ids)].filter(id=>!art.includes(id)&&(!automatic||!seen.current.has(id))).slice(0,automatic?6:75)
    if(!wanted.length)return
    busy.current=true;wanted.forEach(id=>seen.current.add(id));setArtBusy(true);setArtStatus(`Caching ${wanted.length} card images…`)
    try{const r=await fetch(`${import.meta.env.BASE_URL}__decklab/artwork`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ids:wanted})});if(!r.ok)throw Error(`HTTP ${r.status}`);const result=await r.json() as {cached:number[];failed?:{id:number;reason:string}[]};if(!Array.isArray(result.cached)||!result.cached.every(Number.isSafeInteger))throw Error('Invalid artwork manifest');setArt(previous=>[...new Set([...previous,...result.cached])]);const failed=result.failed??[];setArtStatus(failed.length?`${failed.length} images unavailable · cache retained`:'Artwork cached');if(failed.some(f=>/403|429|provider limit/i.test(f.reason)))setArtEnabled(false)}catch(e){setArtStatus(`Artwork cache unavailable: ${String(e)}. Existing images retained.`);setArtEnabled(false)}finally{busy.current=false;setArtBusy(false)}
  }
  const artSet=useMemo(()=>new Set(art),[art]);return {cards,art:artSet,importArtwork,status,artEnabled,setArtEnabled,artStatus,artBusy,loadArtwork}
}
