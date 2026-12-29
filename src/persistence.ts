import type {CareerState} from './types'
const DB='football-empire';const STORE='saves'
function hasIDB(){try{return typeof indexedDB!=='undefined'}catch{return false}}
function hasLS(){try{return typeof localStorage!=='undefined'}catch{return false}}
function openDB():Promise<IDBDatabase>{return new Promise((res,rej)=>{const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains(STORE))r.result.createObjectStore(STORE)};r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}
export async function saveToIDB(key:string,data:CareerState){
 if(hasIDB()){try{const db=await openDB();await new Promise<void>((res,rej)=>{const tx=db.transaction(STORE,'readwrite');tx.objectStore(STORE).put(data,key);tx.oncomplete=()=>res();tx.onerror=()=>rej(tx.error)});return}catch{/* fall through */}}
 if(hasLS()){try{localStorage.setItem('fe-'+key,JSON.stringify(data))}catch{/* storage unavailable (tests/private mode) */}}
}
export async function loadFromIDB(key:string):Promise<CareerState|null>{
 if(hasIDB()){try{const db=await openDB();return await new Promise((res,rej)=>{const rq=db.transaction(STORE).objectStore(STORE).get(key);rq.onsuccess=()=>res((rq.result as CareerState|undefined)||null);rq.onerror=()=>rej(rq.error)})}catch{/* fall through */}}
 if(hasLS()){try{const raw=localStorage.getItem('fe-'+key);return raw?JSON.parse(raw) as CareerState:null}catch{return null}}
 return null
}
export async function listSaves():Promise<string[]>{
 if(hasIDB()){try{const db=await openDB();return await new Promise((res,rej)=>{const rq=db.transaction(STORE).objectStore(STORE).getAllKeys();rq.onsuccess=()=>res((rq.result||[]).map(String));rq.onerror=()=>rej(rq.error)})}catch{/* fall through */}}
 if(hasLS()){try{return Object.keys(localStorage).filter(k=>k.startsWith('fe-')).map(k=>k.slice(3))}catch{return[]}}
 return[]
}
export async function deleteSave(key:string){
 if(hasIDB()){try{const db=await openDB();await new Promise<void>((res,rej)=>{const tx=db.transaction(STORE,'readwrite');tx.objectStore(STORE).delete(key);tx.oncomplete=()=>res();tx.onerror=()=>rej(tx.error)});return}catch{/* fall through */}}
 if(hasLS()){try{localStorage.removeItem('fe-'+key)}catch{/* ignore */}}
}
