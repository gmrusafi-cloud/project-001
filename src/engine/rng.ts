export function mulberry32(seed:number){return function(){let t=seed+=0x6D2B79F5;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296}}
export function hashSeed(s:string){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0}
export function seeded(s:string){return mulberry32(hashSeed(s))}
export const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v))
export const fmtM=(n:number)=> n>=1e6?`€${(n/1e6).toFixed(1)}M`: n>=1e3?`€${(n/1e3).toFixed(0)}K`:`€${n}`
export const fmtFull=(n:number)=>`€${n.toLocaleString()}`
