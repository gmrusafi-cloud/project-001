import type {Player,Club,Tactic} from '../types'
import {seeded,clamp} from './rng'
import {bestXI} from './sim'

export function aiTactic(club:Club,_players:Player[]):Tactic{
 const r=seeded(club.id+club.league)
 const profiles=['possession','counter','defensive','balanced','attacking']
 const p=profiles[Math.floor(r()*profiles.length)]
 return {formation:['4-3-3','4-4-2','4-2-3-1','3-5-2'][Math.floor(r()*4)],mentality:p==='defensive'?'Defensive':p==='attacking'?'Attacking':'Balanced',tempo:45+Math.floor(r()*25),press:p==='counter'?70+Math.floor(r()*15):45+Math.floor(r()*20),line:p==='defensive'?35:50+Math.floor(r()*15),width:45+Math.floor(r()*20),directness:p==='counter'?75+Math.floor(r()*15):45+Math.floor(r()*15),counter:p==='counter',possession:p==='possession',setPiece:50,penalties:[],corners:''}
}

/**
 * AI-to-AI transfers. The buying club pays the selling club (money is credited,
 * never created or destroyed). Players owned by `excludeClubId` (the user's
 * club) are never poached silently. `seedStr` keeps the market deterministic
 * for a given week when supplied.
 */
export function aiTransfers(clubs:Club[],players:Player[],activity:number,excludeClubId?:string,seedStr='ai-market'):string[]{
 const r=seeded(seedStr)
 const news:string[]=[]
 clubs.filter(c=>c.isAI).forEach(c=>{
  if(r()>activity) return
  const squad=players.filter(p=>p.clubId===c.id)
  if(!squad.length) return
  const weakest=[...squad].sort((a,b)=>a.attrs.OVR-b.attrs.OVR)[0]
  const targets=players.filter(p=>p.clubId!==c.id&&p.clubId!==excludeClubId&&!p.loanFromClubId&&p.attrs.OVR>weakest.attrs.OVR+4&&p.value<c.balance*0.4&&p.value<=c.balance)
  if(targets.length&&weakest){
   const t=targets[Math.floor(r()*targets.length)]
   const seller=clubs.find(x=>x.id===t.clubId)
   const fee=Math.round(t.value*1.02)
   if(c.balance>=fee){
    c.balance-=fee
    if(seller) seller.balance+=fee
    const fromName=seller?.name||'another club'
    t.clubId=c.id; t.contract=Math.max(t.contract,2028); t.morale=clamp(t.morale+8,0,100)
    news.push(`${c.name} sign ${t.name} from ${fromName} for €${(fee/1e6).toFixed(1)}M.`)
   }
  }
 })
 return news
}

export function developPlayer(p:Player,trainingFocus:string,intensity:number,facilities:number,staffBonus:number):number{
 const before=p.attrs.OVR
 let growth=0
 if(p.age<24) growth=(intensity/100)*2.2+(facilities*0.15)+staffBonus*0.02
 else if(p.age<30) growth=(intensity/100)*0.8
 else growth=-(p.age-30)*0.22-(intensity>80?0.4:0)
 if(trainingFocus==='Technical') growth+=0.3
 if(trainingFocus==='Physical') growth+=0.2
 if(trainingFocus==='Tactical') growth+=0.15
 const delta=Math.round(clamp(growth,-3,4)*10)/10
 // Current (simulation) rating only — the base rating is never overwritten.
 // Players aged 32+ can only decline; younger players cannot pass potential.
 const cap=p.age>=32?99:Math.max(p.pot,p.attrs.OVR)
 p.attrs.OVR=clamp(Math.round((p.attrs.OVR+delta)*10)/10,40,cap)
 const applied=p.attrs.OVR-before
 const bump=(v:number,amount:number)=>clamp(Math.round((v+amount)*10)/10,35,99)
 if(applied>0){
  if(trainingFocus==='Technical'){p.attrs.PAS=bump(p.attrs.PAS,applied);p.attrs.DRI=bump(p.attrs.DRI,applied);p.attrs.SHO=bump(p.attrs.SHO,applied*0.6)}
  else if(trainingFocus==='Physical'){p.attrs.PAC=bump(p.attrs.PAC,applied);p.attrs.PHY=bump(p.attrs.PHY,applied)}
  else if(trainingFocus==='Tactical'){p.attrs.DEF=bump(p.attrs.DEF,applied);p.attrs.PAS=bump(p.attrs.PAS,applied*0.7)}
  else {p.attrs.PAC=bump(p.attrs.PAC,applied*0.5);p.attrs.PAS=bump(p.attrs.PAS,applied*0.5);p.attrs.DRI=bump(p.attrs.DRI,applied*0.5)}
 }
 if(applied>=0&&p.attrs.OVR>=85&&before<85) p.developedTo85=true
 if(p.attrs.OVR>=85&&before>=85&&applied>0) p.developedTo85=true
 p.fitness=clamp(p.fitness+(intensity>75?-5:intensity>55?1:4),40,100)
 p.sharpness=clamp(p.sharpness+2,0,100)
 p.morale=clamp(p.morale+(applied>0?1:applied<0?-1:0),5,100)
 return applied
}

const FIRST=['Mateo','Lucas','Ethan','Noah','Liam','Oliver','James','Benjamin','Henry','Leo','Gabriel','Rafael','Thiago','Enzo','Luca','Marco','Felix','Jonas','Oscar','Hugo']
const LAST=['Silva','Santos','Rossi','Bianchi','Muller','Weber','Dubois','Martin','Garcia','Lopez','Khan','Ali','Okafor','Mensah','Novak','Petrov','Larsen','Berg','Costa','Ferreira']

export function genNewgen(club:Club,idx:number,quality:number,seedExtra=''):Player{
 const r=seeded(club.id+'newgen'+idx+seedExtra)
 const poss:Player['pos'][]=['GK','CB','CM','CAM','LW','RW','ST','RB','LB']
 const pos=poss[Math.floor(r()*poss.length)]
 const ovr=Math.round(56+r()*Math.min(30,10+quality*4))
 const name=`${FIRST[Math.floor(r()*FIRST.length)]} ${LAST[Math.floor(r()*LAST.length)]}`
 const age=15+Math.floor(r()*4)
 return {id:`newgen-${club.id}-${idx}-${Math.floor(r()*999999)}`,name,age,dob:`${2025-age}-01-01`,nat:club.country,clubId:club.id,pos,alt:[],foot:r()>0.7?'Left':'Right',attrs:{OVR:ovr,PAC:ovr,SHO:ovr,PAS:ovr,DRI:ovr,DEF:ovr,PHY:ovr},gk:pos==='GK'?{DIV:ovr,HAN:ovr,KIC:ovr,REF:ovr,SPD:Math.max(30,ovr-20),POS:ovr}:undefined,pot:clamp(ovr+8+Math.floor(r()*16),ovr,99),value:Math.round(400000+r()*4500000),wage:1500+Math.floor(r()*4000),contract:2029,role:'Youth',fitness:95,sharpness:50,morale:72,form:6,injuredWeeks:0,goals:0,assists:0,apps:0,cleanSheets:0,saves:0,ratingSum:0,baseRating:ovr,ratingSource:'Generated newgen (fictional player)',ratingEdition:'Simulation',verifiedAt:'2025-12-28',status:'Estimated',isNewgen:true,isYouth:true,history:[]}
}

export function aiBestXI(club:Club,players:Player[]):string[]{
 return bestXI(players.filter(p=>p.clubId===club.id),aiTactic(club,players).formation)
}
