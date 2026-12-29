import type {Player,Club,Fixture,Tactic,MatchResult,MatchEvent} from '../types'
import {seeded,clamp} from './rng'
import {FORMATIONS} from '../data/world'

function isoDateUTC(base:Date,addDays:number){const d=new Date(base);d.setUTCDate(d.getUTCDate()+addDays);return d.toISOString().slice(0,10)}

/** Double round-robin per league using the circle method. Every ordered
 * home/away pairing occurs exactly once; rounds are shared by all clubs. */
export function genFixtures(clubs:Club[],season:number):Fixture[]{
 const byLeague:Record<string,Club[]>={}
 clubs.forEach(c=>{(byLeague[c.league]??=[]).push(c)})
 const fx:Fixture[]=[]
 Object.values(byLeague).forEach(list=>{
  const n=list.length
  if(n<2) return
  const start=new Date(Date.UTC(season,7,8)) // early August
  let arr=list.map(c=>c.id)
  const firstLeg:Fixture[]=[]
  for(let r=0;r<n-1;r++){
   for(let i=0;i<Math.floor(n/2);i++){
    const a=arr[i],b=arr[n-1-i]
    const home=r%2===0?a:b, away=r%2===0?b:a
    firstLeg.push({id:`${season}-${list[0].league}-${home}-${away}`,league:list[0].league,home,away,date:isoDateUTC(start,r*7),played:false,round:r+1})
   }
   arr=[arr[0],arr[n-1],...arr.slice(1,n-1)]
  }
  fx.push(...firstLeg)
  firstLeg.forEach(f=>{
   fx.push({id:`${season}b-${list[0].league}-${f.away}-${f.home}`,league:f.league,home:f.away,away:f.home,date:isoDateUTC(start,(f.round-1+(n-1))*7),played:false,round:f.round+(n-1)})
  })
 })
 return fx.sort((a,b)=>a.round-b.round||a.date.localeCompare(b.date)||a.id.localeCompare(b.id))
}

export function teamStrength(xi:Player[],tactic:Tactic,home:boolean,aiDiff=1){
 if(!xi.length) return 50
 const avg=xi.reduce((s,p)=>s+p.attrs.OVR,0)/xi.length
 const form=xi.reduce((s,p)=>s+(p.form-6.5)*1.2,0)/xi.length
 const fit=xi.reduce((s,p)=>s+(p.fitness-85)*0.15,0)/xi.length
 const mor=xi.reduce((s,p)=>s+(p.morale-70)*0.08,0)/xi.length
 const sharp=xi.reduce((s,p)=>s+(p.sharpness-70)*0.03,0)/xi.length
 const mentality=tactic.mentality==='Very Attacking'?2.2:tactic.mentality==='Attacking'?1.3:tactic.mentality==='Defensive'?-0.8:0
 const tempoBonus=(tactic.tempo-50)*0.012
 const pressBonus=(tactic.press-50)*0.012
 const counterBonus=tactic.counter?0.9:0
 const possessionBonus=tactic.possession?0.5:0
 const directnessRisk=tactic.directness>70&&!tactic.counter?-0.4:0
 return (avg+form+fit+mor+sharp+mentality+tempoBonus+pressBonus+counterBonus+possessionBonus+directnessRisk+(home?3:0))*aiDiff
}

export function simulateMatch(home:Player[],away:Player[],ht:Tactic,at:Tactic,seedStr:string,injuryFreq=1,homeName='Home',awayName='Away',homeAiDiff=1,awayAiDiff=1):MatchResult{
 const r=seeded(seedStr)
 const hs=teamStrength(home,ht,true,homeAiDiff), as=teamStrength(away,at,false,awayAiDiff)
 const events:MatchEvent[]=[]; const ratings:Record<string,number>={}
 ;[...home,...away].forEach(p=>ratings[p.id]=6.2+r()*0.6)
 let hGoals=0,aGoals=0,hShots=0,aShots=0,hOn=0,aOn=0
 const hPoss=clamp(Math.round(50+(hs-as)*1.15+(r()*6-3)),25,75)
 const injuries:{player:string;weeks:number}[]=[];const cards:{player:string;card:string}[]=[]
 const sentOff=new Set<string>(); const hurt=new Set<string>()
 let foulCount=0
 const available=(arr:Player[])=>{const a=arr.filter(p=>!sentOff.has(p.id)&&!hurt.has(p.id));return a.length?a:arr}
 const pick=(arr:Player[])=>{const a=available(arr);return a[Math.floor(r()*a.length)]}
 const scorer=(team:Player[])=>{
  const pool=available(team)
  const weights=pool.map(p=>p.pos==='ST'?10:p.pos==='LW'||p.pos==='RW'||p.pos==='CAM'?6:p.pos==='CM'||p.pos==='CDM'?3:p.pos==='LB'||p.pos==='RB'||p.pos==='LWB'||p.pos==='RWB'?2:1)
  let tot=weights.reduce((a,b)=>a+b,0),x=r()*tot
  for(let i=0;i<pool.length;i++){x-=weights[i];if(x<=0)return pool[i]}
  return pool[0]
 }
 const assister=(team:Player[],exclude:string)=>{const c=available(team).filter(p=>p.id!==exclude);return c.length?pick(c):team[0]}
 events.push({min:0,type:'info',text:`Kick-off at ${homeName} v ${awayName}. ${homeName} line up in a ${ht.formation}; ${awayName} in a ${at.formation}.`})
 let hXg=0,aXg=0
 for(let min=1;min<=90;min++){
  const homeAttack=r()<(0.5+(hs-as)/200)
  const team=homeAttack?home:away; const opp=homeAttack?away:home
  const strDiff=homeAttack?hs-as:as-hs
  if(r()<clamp(0.11+strDiff*0.004,0.02,0.155)){
   const sc=scorer(team); const asst=assister(team,sc.id)
   const xg=clamp(0.12+r()*0.55+(strDiff>5?0.08:0),0.02,0.95)
   if(homeAttack){hShots++;hXg+=xg}else{aShots++;aXg+=xg}
   const on=r()<clamp(0.42+strDiff*0.01,0.08,0.55)
   if(on){
    if(homeAttack)hOn++;else aOn++
    const gk=opp.find(p=>p.pos==='GK'&&!sentOff.has(p.id))||opp[0]
    const saveChance=clamp(0.58+(gk.attrs.OVR-80)*0.02-xg*0.22,0.2,0.88)
    if(r()<saveChance){
     events.push({min,type:'save',team:homeAttack?'away':'home',player:gk.name,text:`${min}' — ${gk.name} makes a crucial save from ${sc.name}!`})
     ratings[gk.id]=(ratings[gk.id]||6.2)+0.4; ratings[sc.id]=(ratings[sc.id]||6.2)-0.1
    }else{
     if(homeAttack)hGoals++;else aGoals++
     events.push({min,type:'goal',team:homeAttack?'home':'away',player:sc.name,assist:asst.name,text:`${min}' — GOAL! ${sc.name} (${homeAttack?homeName:awayName}) finishes clinically (assist ${asst.name}).`})
     ratings[sc.id]=(ratings[sc.id]||6.2)+1.2; ratings[asst.id]=(ratings[asst.id]||6.2)+0.7
    }
   }else{
    events.push({min,type:'chance',team:homeAttack?'home':'away',player:sc.name,text:`${min}' — ${sc.name} drags a shot wide. A warning for the defence.`})
    ratings[sc.id]=(ratings[sc.id]||6.2)-0.05
   }
  }else if(r()<0.06){
   const p=pick(team)
   events.push({min,type:'info',team:homeAttack?'home':'away',player:p.name,text:`${min}' — ${p.name} is dictating play in midfield.`})
  }
  if(r()<0.045){
   const p=pick(team); foulCount++
   const roll=r(); const isRed=roll<0.07; const isYel=!isRed&&roll<0.62
   if(isRed){sentOff.add(p.id);cards.push({player:p.name,card:'Red'});events.push({min,type:'red',team:homeAttack?'home':'away',player:p.name,text:`${min}' — RED CARD! ${p.name} (${homeAttack?homeName:awayName}) is sent off for a reckless challenge.`});ratings[p.id]=(ratings[p.id]||6.2)-1}
   else if(isYel){cards.push({player:p.name,card:'Yellow'});events.push({min,type:'yellow',team:homeAttack?'home':'away',player:p.name,text:`${min}' — Yellow card for ${p.name} after a tactical foul.`});ratings[p.id]=(ratings[p.id]||6.2)-0.2}
   else events.push({min,type:'foul',team:homeAttack?'home':'away',player:p.name,text:`${min}' — Foul by ${p.name} in midfield.`})
  }
  if(r()<0.011*injuryFreq){const p=pick(team);const w=1+Math.floor(r()*8);hurt.add(p.id);injuries.push({player:p.name,weeks:w});events.push({min,type:'injury',team:homeAttack?'home':'away',player:p.name,text:`${min}' — Injury blow: ${p.name} is forced off (${w} weeks).`})}
  if(min===45) events.push({min:45,type:'info',text:`HT — ${homeName} ${hGoals}–${aGoals} ${awayName}. Possession ${hPoss}% to the hosts.`})
  if(min===60){const p=pick(team);events.push({min,type:'tactic',team:homeAttack?'home':'away',player:p.name,text:`${min}' — ${homeAttack?homeName:awayName} reshuffle: ${p.name} is pushed into a more advanced role.`})}
  if(min===75){const inc=pick(team);events.push({min,type:'tactic',team:homeAttack?'home':'away',player:inc.name,text:`${min}' — Tempo lifted by ${homeAttack?homeName:awayName}; ${inc.name} drives the late pressure.`})}
 }
 events.push({min:90,type:'info',text:`FT — ${homeName} ${hGoals}–${aGoals} ${awayName}.`})
 const stats:Record<string,number>={}
 stats.Possession=hPoss
 stats.Shots=hShots+aShots;stats.OnTarget=hOn+aOn;stats.xG=Math.round((hXg+aXg)*100)/100
 stats.HomeXG=Math.round(hXg*100)/100;stats.AwayXG=Math.round(aXg*100)/100
 stats.Passes=Math.round(650+r()*350);stats.PassAcc=Math.round(78+r()*12)
 stats.Tackles=Math.round(10+r()*14);stats.Interceptions=Math.round(8+r()*12);stats.Fouls=foulCount
 stats.Yellows=cards.filter(c=>c.card==='Yellow').length;stats.Reds=cards.filter(c=>c.card==='Red').length
 stats.Corners=Math.round(4+r()*8)
 stats.Saves=events.filter(e=>e.type==='save').length
 Object.keys(ratings).forEach(k=>ratings[k]=clamp(Math.round(ratings[k]*10)/10,4,10))
 return {hs:hGoals,as:aGoals,homeName,awayName,events,stats,ratings,injuries,cards}
}

export function bestXI(players:Player[],formation:string):string[]{
 const slots=FORMATIONS[formation]||FORMATIONS['4-3-3']
 const avail=players.filter(p=>p.injuredWeeks<=0&&!p.loanFromClubId)
 const used=new Set<string>(); const xi:string[]=[]
 slots.forEach(s=>{
  const cands=avail.filter(p=>!used.has(p.id)&&(p.pos===s.pos||p.alt.includes(s.pos)))
  const pool=(cands.length?cands:avail.filter(p=>!used.has(p.id))).sort((a,b)=>b.attrs.OVR-a.attrs.OVR)
  const pick=pool[0]||avail.find(p=>!used.has(p.id))
  if(pick){used.add(pick.id);xi.push(pick.id)}
 })
 return xi
}

export function calcTable(fixtures:Fixture[],league:string){
 const map:Record<string,{club:string;p:number;w:number;d:number;l:number;gf:number;ga:number;pts:number}>={}
 fixtures.filter(f=>f.league===league).forEach(f=>{[f.home,f.away].forEach(id=>{map[id]??={club:id,p:0,w:0,d:0,l:0,gf:0,ga:0,pts:0}})})
 fixtures.filter(f=>f.league===league&&f.played).forEach(f=>{
  const h=map[f.home],a=map[f.away]; if(!h||!a)return
  h.p++;a.p++;h.gf+=f.hs||0;h.ga+=f.as||0;a.gf+=f.as||0;a.ga+=f.hs||0
  if((f.hs||0)>(f.as||0)){h.w++;a.l++;h.pts+=3}else if((f.hs||0)<(f.as||0)){a.w++;h.l++;a.pts+=3}else{h.d++;a.d++;h.pts++;a.pts++}
 })
 return Object.values(map).sort((x,y)=>y.pts-x.pts||(y.gf-y.ga)-(x.gf-x.ga)||y.gf-x.gf)
}
export function xpForLevel(l:number){return Math.round(500*Math.pow(l,1.6))}
export function levelForXp(xp:number){let l=1;while(xp>=xpForLevel(l+1))l++;if(l>100)l=100;return l}
export function levelTitle(l:number){return l>=100?'Football Empire Legend':l>=75?'Global Football Icon':l>=50?'Football Legend':l>=30?'World-Class Manager':l>=20?'Elite Manager':l>=10?'Established Manager':l>=5?'Professional Coach':'Amateur Manager'}
