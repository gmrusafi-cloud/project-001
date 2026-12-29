import {create} from 'zustand'
import type {CareerState,MatchResult,NewsItem,Player,Tx} from './types'
import {buildWorld,FORMATIONS,STAFF_POOL} from './data/world'
import {genFixtures,simulateMatch,bestXI,calcTable,levelForXp} from './engine/sim'
import {aiTactic,aiTransfers,developPlayer,genNewgen} from './engine/ai'
import {seeded,clamp} from './engine/rng'
import {saveToIDB,loadFromIDB,listSaves,deleteSave} from './persistence'

export const ACH=[
 {id:'first_win',name:'First Victory',desc:'Win your first match'},
 {id:'first_transfer',name:'First Signing',desc:'Complete a transfer'},
 {id:'first_cleansheet',name:'First Clean Sheet',desc:'Keep a clean sheet'},
 {id:'first_trophy',name:'First Trophy',desc:'Win a competition'},
 {id:'league_champ',name:'League Champion',desc:'Win your league'},
 {id:'unbeaten',name:'Unbeaten Season',desc:'Finish a season unbeaten'},
 {id:'youth_master',name:'Youth Academy Master',desc:'Promote 3 academy players'},
 {id:'financial',name:'Financial Genius',desc:'Reach a €100M balance'},
 {id:'wonderkid',name:'Wonderkid Developer',desc:'Develop a player to 85+ OVR through training'},
 {id:'dynasty',name:'Football Dynasty',desc:'Win 3 trophies'},
 {id:'relegation_survivor',name:'Relegation Survivor',desc:'Survive a relegation battle (available when relegation is implemented)'},
 {id:'legend',name:'Club Legend',desc:'Reach Level 50'},
]
const uid=()=>Math.random().toString(36).slice(2,10)
const money=(n:number)=>Math.round(Number.isFinite(n)?n:0)
function persist(s:CareerState){if(s.settings.autosave) void saveToIDB(s.careerName,s).catch(()=>undefined)}
function objectivesFor(rep:number,challenge?:string):string[]{
 if(challenge==='Win a league title') return ['Win the league title']
 if(challenge==='Avoid relegation') return ['Avoid a relegation battle','Stabilise finances']
 if(rep>=90) return ['Win the league title','Compete for European honours']
 if(rep>=85) return ['Top 4 finish','Develop youth players']
 if(rep>=82) return ['Top-half finish','Develop youth players']
 return ['Avoid the bottom places','Develop youth players']
}
function healthyUserXI(s:CareerState):Player[]{
 const clubPlayers=s.players.filter(p=>p.clubId===s.clubId&&p.injuredWeeks<=0&&!p.loanFromClubId)
 const slots=(FORMATIONS[s.tactic.formation]||FORMATIONS['4-3-3']).length
 let ids=s.xi.filter(id=>clubPlayers.some(p=>p.id===id))
 ids=[...new Set(ids)].slice(0,slots)
 if(ids.length<slots) ids=bestXI(clubPlayers,s.tactic.formation)
 s.xi=ids
 s.bench=clubPlayers.filter(p=>!ids.includes(p.id)).sort((a,b)=>b.attrs.OVR-a.attrs.OVR).slice(0,7).map(p=>p.id)
 if(!ids.includes(s.captain)) s.captain=ids[0]||''
 return ids.map(id=>s.players.find(p=>p.id===id)!).filter(Boolean)
}
function applyMatchStats(s:CareerState,homeXI:Player[],awayXI:Player[],res:MatchResult){
 const draw=res.hs===res.as, homeWon=res.hs>res.as, awayWon=res.as>res.hs
 const applyTeam=(xi:Player[],won:boolean)=>{
  xi.forEach(p=>{
   p.apps++; p.fitness=clamp(p.fitness-11,45,100); p.sharpness=clamp(p.sharpness+7,0,100)
   const rating=res.ratings[p.id]||6.4; p.ratingSum+=rating; p.form=clamp(p.form*0.72+rating*0.28,4,10)
   p.morale=clamp(p.morale+(won?4:draw?1:-3),5,100)
   if(p.clubId===s.clubId){/* user morale already handled above */}
  })
 }
 applyTeam(homeXI,homeWon); applyTeam(awayXI,awayWon)
 const everyone=[...homeXI,...awayXI]
 res.events.filter(e=>e.type==='goal').forEach(e=>{
  const xi=e.team==='home'?homeXI:awayXI
  const scorer=xi.find(p=>p.name===e.player)||everyone.find(p=>p.name===e.player)
  if(scorer) scorer.goals++
  if(e.assist){const a=xi.find(p=>p.name===e.assist); if(a&&a.id!==scorer?.id) a.assists++}
 })
 res.events.filter(e=>e.type==='save').forEach(e=>{const gk=everyone.find(p=>p.name===e.player); if(gk) gk.saves++})
 if(res.as===0) homeXI.filter(p=>p.pos==='GK').forEach(p=>p.cleanSheets++)
 if(res.hs===0) awayXI.filter(p=>p.pos==='GK').forEach(p=>p.cleanSheets++)
 res.injuries.forEach(inj=>{const p=everyone.find(x=>x.name===inj.player); if(p) p.injuredWeeks=Math.max(p.injuredWeeks,inj.weeks)})
}
function simulateFixture(s:CareerState,f:CareerState['fixtures'][number],financial=false):MatchResult{
 const hc=s.clubs.find(c=>c.id===f.home)!, ac=s.clubs.find(c=>c.id===f.away)!
 const homeTactic=f.home===s.clubId?s.tactic:aiTactic(hc,s.players)
 const awayTactic=f.away===s.clubId?s.tactic:aiTactic(ac,s.players)
 const homeIds=f.home===s.clubId?healthyUserXI(s).map(p=>p.id):bestXI(s.players.filter(p=>p.clubId===f.home&&p.injuredWeeks<=0),homeTactic.formation)
 const awayIds=f.away===s.clubId?healthyUserXI(s).map(p=>p.id):bestXI(s.players.filter(p=>p.clubId===f.away&&p.injuredWeeks<=0),awayTactic.formation)
 const homeXI=homeIds.map(id=>s.players.find(p=>p.id===id)!).filter(Boolean)
 const awayXI=awayIds.map(id=>s.players.find(p=>p.id===id)!).filter(Boolean)
 const involvesUser=f.home===s.clubId||f.away===s.clubId
 const homeAiDiff=involvesUser&&f.home!==s.clubId?s.settings.aiDiff:1
 const awayAiDiff=involvesUser&&f.away!==s.clubId?s.settings.aiDiff:1
 const res=simulateMatch(homeXI,awayXI,homeTactic,awayTactic,`${f.id}-${s.season}-${s.careerName}`,s.settings.injuryFreq,hc.name,ac.name,homeAiDiff,awayAiDiff)
 f.played=true; f.hs=res.hs; f.as=res.as; f.date=s.date
 applyMatchStats(s,homeXI,awayXI,res)
 if(financial&&involvesUser){
  const userWon=f.home===s.clubId?res.hs>res.as:res.as>res.hs
  const prize=userWon?2500000:res.hs===res.as?900000:250000
  const myClub=s.clubs.find(c=>c.id===s.clubId)!
  myClub.balance+=prize
  s.tx.unshift({id:uid(),date:s.date,label:`Matchday ${f.round}: ${hc.short} ${res.hs}-${res.as} ${ac.short}`,amount:prize,cat:'Prize money'})
 }
 return res
}
function simOutstandingUpToRound(s:CareerState,round:number){
 s.fixtures.filter(f=>!f.played&&f.round<=round).sort((a,b)=>a.round-b.round||a.id.localeCompare(b.id)).forEach(f=>simulateFixture(s,f))
}
function normalizeState(raw:any):CareerState|null{
 if(!raw||typeof raw!=='object') return null
 if(!Array.isArray(raw.players)||!Array.isArray(raw.clubs)||!Array.isArray(raw.fixtures)||!raw.clubId) return null
 if(!raw.clubs.some((c:any)=>c.id===raw.clubId)) return null
 const s=raw as CareerState
 s.version=2; s.careerName=String(s.careerName||'Imported Career'); s.date=String(s.date||`${s.season||2025}-08-01`)
 s.news=Array.isArray(s.news)?s.news:[]; s.tx=Array.isArray(s.tx)?s.tx:[]; s.staff=Array.isArray(s.staff)?s.staff:[]
 s.trophies=Array.isArray(s.trophies)?s.trophies:[]; s.achievements=Array.isArray(s.achievements)?s.achievements:[]
 s.scouted=Array.isArray(s.scouted)?s.scouted:[]; s.history=Array.isArray(s.history)?s.history:[]
 s.objectives=Array.isArray(s.objectives)&&s.objectives.length?s.objectives:['Top 4 finish']
 s.settings=Object.assign({theme:'dark' as const,autosave:true,injuryFreq:1,transferActivity:0.4,aiDiff:1},s.settings||{})
 s.tactic=Object.assign({formation:'4-3-3',mentality:'Balanced' as const,tempo:50,press:55,line:50,width:50,directness:50,counter:false,possession:false,setPiece:50,penalties:[] as string[],corners:''},s.tactic||{})
 s.training=Object.assign({focus:'Balanced',intensity:60},s.training||{})
 s.xi=Array.isArray(s.xi)?s.xi:[]; s.bench=Array.isArray(s.bench)?s.bench:[]; s.numbers=s.numbers||{}
 s.players.forEach((p:Player)=>{p.history=Array.isArray(p.history)?p.history:[];p.alt=Array.isArray(p.alt)?p.alt:[];p.attrs=p.attrs||{OVR:p.baseRating||70,PAC:70,SHO:70,PAS:70,DRI:70,DEF:70,PHY:70};p.injuredWeeks=p.injuredWeeks||0;p.apps=p.apps||0;p.goals=p.goals||0;p.assists=p.assists||0;p.cleanSheets=p.cleanSheets||0;p.saves=p.saves||0;p.ratingSum=p.ratingSum||0})
 return s
}

interface Store{
 state:CareerState|null; screen:string; setScreen:(s:string)=>void;
 createCareer:(cfg:any)=>void; load:(key:string)=>Promise<void>; saves:string[]; refreshSaves:()=>void; delSave:(k:string)=>void;
 playNext:()=>MatchResult|null; simRound:()=>void; advanceDate:(days:number)=>void; endSeason:()=>void;
 buyPlayer:(pid:string,fee:number,wage:number)=>{ok:boolean;msg:string}; sellPlayer:(pid:string)=>void; renew:(pid:string)=>void; loanOut:(pid:string)=>void;
 train:()=>void; setTraining:(t:Partial<CareerState['training']>)=>void; hireStaff:(i:number)=>void; upgrade:(k:string)=>void; addNews:(n:NewsItem)=>void; addTx:(t:Tx)=>void;
 setTactic:(t:any)=>void; setXI:(xi:string[],bench:string[])=>void; setCaptain:(id:string)=>void; promoteYouth:(pid:string)=>void; scout:(pid:string)=>void; generateYouthIntake:()=>void;
 importData:(text:string)=>string; exportSave:()=>string; importSave:(text:string)=>boolean; addXp:(n:number)=>void; checkAch:()=>void;
 lastResult:MatchResult|null; live:boolean; setLive:(b:boolean)=>void; selectedPlayer:string|null; setSelected:(id:string|null)=>void;
}

export const useStore=create<Store>((set,get)=>({
 state:null,screen:'dashboard',setScreen:(s)=>set({screen:s}),lastResult:null,live:false,setLive:(b)=>set({live:b}),selectedPlayer:null,setSelected:(id)=>set({selectedPlayer:id}),
 saves:[],refreshSaves:async()=>{set({saves:await listSaves()})},delSave:async(k)=>{await deleteSave(k);get().refreshSaves()},
 load:async(key)=>{const raw=await loadFromIDB(key);const s=normalizeState(raw);if(s){set({state:s,screen:'dashboard',lastResult:null});get().refreshSaves()}},
 createCareer:(cfg)=>{
  const {clubs,players}=buildWorld()
  const club=clubs.find(c=>c.id===cfg.clubId)
  if(!club) return
  club.isAI=false
  const startBalance=money(cfg.balance)>0?money(cfg.balance):club.balance
  club.balance=startBalance
  const difficultyAiDiff:Record<string,number>={Beginner:0.82,Easy:0.92,Normal:1,Hard:1.1,Expert:1.22,Legendary:1.38,'Realistic Simulation':1}
  const objectives=objectivesFor(club.rep,cfg.challenge)
  const st:CareerState={version:2,careerName:String(cfg.careerName||'My Empire').trim()||'My Empire',managerName:String(cfg.managerName||'Alex Manager').trim()||'Alex Manager',nat:cfg.nat||'England',age:cfg.age||35,lang:cfg.lang||'English',style:cfg.style||'Balanced',mode:cfg.mode||'Manager Career',difficulty:cfg.difficulty||'Normal',clubId:cfg.clubId,season:cfg.season||2025,date:`${cfg.season||2025}-08-01`,round:1,xp:0,level:1,careerScore:0,players,clubs,fixtures:genFixtures(clubs,cfg.season||2025),news:[{id:uid(),date:`${cfg.season||2025}-08-01`,cat:'Club',title:`${cfg.managerName} appointed at ${club.name}`,body:`The board has confirmed ${cfg.managerName} as manager. Expectations: ${objectives.join(', ')}.`}],tx:[{id:uid(),date:`${cfg.season||2025}-08-01`,label:'Opening balance',amount:club.balance,cat:'Opening'}],staff:[],tactic:{formation:'4-3-3',mentality:'Balanced',tempo:52,press:55,line:50,width:52,directness:50,counter:false,possession:false,setPiece:50,penalties:[],corners:''},xi:[],bench:[],captain:'',vice:'',numbers:{},training:{focus:'Balanced',intensity:60},objectives,trophies:[],achievements:[],settings:{theme:'dark',autosave:true,injuryFreq:cfg.injuryFreq||1,transferActivity:cfg.transferActivity??0.4,aiDiff:cfg.aiDiff||difficultyAiDiff[cfg.difficulty||'Normal']||1},challenge:cfg.challenge||undefined,scouted:[],youthIntake:0,history:[]}
  st.xi=bestXI(players.filter(p=>p.clubId===cfg.clubId),st.tactic.formation)
  st.bench=players.filter(p=>p.clubId===cfg.clubId&&!st.xi.includes(p.id)).slice(0,7).map(p=>p.id)
  st.captain=st.xi[0]||''
  set({state:st,screen:'dashboard',lastResult:null}); persist(st); get().refreshSaves()
 },
 playNext:()=>{
  const s=get().state; if(!s) return null
  const next=s.fixtures.filter(f=>!f.played&&(f.home===s.clubId||f.away===s.clubId)).sort((a,b)=>a.round-b.round||a.date.localeCompare(b.date))[0]
  if(!next) return null
  simOutstandingUpToRound(s,next.round-1)
  const myClub=s.clubs.find(c=>c.id===s.clubId)!
  const res=simulateFixture(s,next,true)
  const userWon=next.home===s.clubId?res.hs>res.as:res.as>res.hs
  const draw=res.hs===res.as
  myClub.boardConf=clamp(myClub.boardConf+(userWon?2:draw?0:-3),5,100)
  myClub.fanConf=clamp(myClub.fanConf+(userWon?3:draw?0:-4),5,100)
  const hc=s.clubs.find(c=>c.id===next.home)!, ac=s.clubs.find(c=>c.id===next.away)!
  s.news.unshift({id:uid(),date:s.date,cat:'Match',title:`${hc.name} ${res.hs}-${res.as} ${ac.name}`,body:userWon?'A valuable victory for your side — momentum builds.':draw?'Points shared after a hard-fought contest.':'Defeat — regroup, review selection and tactics, then respond.'})
  get().addXp(userWon?120:draw?40:10)
  // week's wages + recovery + loan/injury countdowns
  const wageBill=s.players.filter(p=>p.clubId===s.clubId).reduce((a,p)=>a+p.wage,0)
  myClub.balance-=wageBill; s.tx.unshift({id:uid(),date:s.date,label:'Weekly wages',amount:-wageBill,cat:'Wages'})
  s.players.forEach(p=>{
   if(p.injuredWeeks>0) p.injuredWeeks=Math.max(0,p.injuredWeeks-1)
   else if(p.clubId===s.clubId&&!s.xi.includes(p.id)) p.fitness=clamp(p.fitness+7,30,100)
   if(p.loanFromClubId===s.clubId&&p.loanWeeks!==undefined){
    p.loanWeeks--
    if(p.loanWeeks<=0){p.clubId=s.clubId;delete p.loanFromClubId;delete p.loanWeeks;p.morale=clamp(p.morale+5,0,100);s.news.unshift({id:uid(),date:s.date,cat:'Loan',title:`${p.name} returns from loan`,body:`${p.name} is back available for selection.`})}
   }
  })
  // synchronise the rest of this matchweek, then let AI clubs trade occasionally
  simOutstandingUpToRound(s,next.round)
  aiTransfers(s.clubs,s.players,s.settings.transferActivity,s.clubId,`${s.date}-${next.round}-${s.season}`).slice(0,3).forEach(body=>s.news.unshift({id:uid(),date:s.date,cat:'Transfer',title:'AI market move',body}))
  const d=new Date(`${s.date}T00:00:00Z`); d.setUTCDate(d.getUTCDate()+7); s.date=d.toISOString().slice(0,10)
  s.round=next.round+1
  get().checkAch()
  persist(s)
  set({state:{...s},lastResult:res})
  return res
 },
 simRound:()=>{
  const s=get().state; if(!s) return
  const next=s.fixtures.filter(f=>!f.played&&(f.home===s.clubId||f.away===s.clubId)).sort((a,b)=>a.round-b.round)[0]
  if(next) simOutstandingUpToRound(s,next.round-1)
  else s.fixtures.filter(f=>!f.played).forEach(f=>simulateFixture(s,f))
  persist(s); set({state:{...s}})
 },
 advanceDate:(days:number)=>{
  const s=get().state; if(!s||!Number.isFinite(days)) return
  const d=new Date(`${s.date}T00:00:00Z`); d.setUTCDate(d.getUTCDate()+Math.round(days)); s.date=d.toISOString().slice(0,10)
  s.players.forEach(p=>{if(p.injuredWeeks>0&&days>=7)p.injuredWeeks=Math.max(0,p.injuredWeeks-Math.floor(days/7))})
  persist(s); set({state:{...s}})
 },
 endSeason:()=>{
  const s=get().state; if(!s) return
  const club=s.clubs.find(c=>c.id===s.clubId)!
  // Complete every outstanding fixture first so the final table is real.
  s.fixtures.filter(f=>!f.played).sort((a,b)=>a.round-b.round||a.id.localeCompare(b.id)).forEach(f=>simulateFixture(s,f))
  const table=calcTable(s.fixtures,club.league)
  const mine=table.find(t=>t.club===s.clubId)!
  const pos=table.findIndex(t=>t.club===s.clubId)+1
  const won=pos===1
  const trophy=`${s.season} ${club.league}`
  if(won&&!s.trophies.includes(trophy)) s.trophies.push(trophy)
  const record={season:s.season,pos,won:won?'League Title':'—',unbeaten:mine.l===0}
  s.history.push(record)
  s.news.unshift({id:uid(),date:s.date,cat:won?'Trophy':'Season',title:won?`Champions! ${club.name} win the ${club.league}`:`${s.season} season complete — finished ${pos}${pos===1?'st':pos===2?'nd':pos===3?'rd':'th'}`,body:`Final record: ${mine.w}W ${mine.d}D ${mine.l}L · ${mine.gf} goals scored, ${mine.ga} conceded · ${mine.pts} points.`})
  const prize=won?20000000:pos<=2?12000000:pos<=4?8000000:pos<=6?4000000:1500000
  club.balance+=prize; s.tx.unshift({id:uid(),date:s.date,label:`Season prize money (${pos}th)`,amount:prize,cat:'Prize money'})
  const oldSeason=s.season
  s.players.forEach(p=>{
   const fromName=s.clubs.find(c=>c.id===p.clubId)?.name||'Free agent'
   p.history.push({season:String(oldSeason),club:fromName,apps:p.apps,goals:p.goals,assists:p.assists})
   p.age++
   if(p.age>=35){const drop=p.age>=38?2:1;p.attrs.OVR=clamp(Math.round((p.attrs.OVR-drop)*10)/10,40,99)}
   p.apps=0;p.goals=0;p.assists=0;p.cleanSheets=0;p.saves=0;p.ratingSum=0
   p.injuredWeeks=0;p.fitness=clamp(p.fitness+22,72,100);p.sharpness=clamp(p.sharpness,55,85);p.form=clamp(p.form,5.2,7.4)
  })
  const retired=s.players.filter(p=>p.age>=37&&seeded(p.id+'retire'+oldSeason)()<0.42)
  retired.forEach(p=>s.news.unshift({id:uid(),date:s.date,cat:'Retirement',title:`${p.name} retires`,body:`The ${p.age}-year-old hangs up his boots after a long career.`}))
  if(retired.length) s.players=s.players.filter(p=>!retired.includes(p))
  // Replenish every club: AI clubs refill to 18; the user also gains an academy intake.
  s.clubs.forEach(c=>{
   const count=s.players.filter(p=>p.clubId===c.id).length
   const target=c.id===s.clubId?count+2+c.facilities.youth:18
   for(let i=count;i<target;i++) s.players.push(genNewgen(c,i,c.facilities.youth,String(oldSeason)))
  })
  s.youthIntake=oldSeason
  // Challenge evaluation (only conditions that are measurable in this build).
  if(s.challenge&&!s.challengeDone){
   const promoted=s.players.filter(p=>p.isNewgen&&!p.isYouth).length
   const done=(s.challenge==='Win a league title'&&won)||(s.challenge==='Rebuild a fallen giant'&&won&&club.rep>=85)||(s.challenge==='Develop five academy players'&&promoted>=5)||(s.challenge==='Avoid relegation'&&pos<table.length)
   if(done){s.challengeDone=true;s.news.unshift({id:uid(),date:s.date,cat:'Challenge',title:'Challenge complete!',body:`You completed: ${s.challenge}.`});get().addXp(500)}
  }
  s.season++; s.date=`${s.season}-08-01`; s.round=1
  s.fixtures=genFixtures(s.clubs,s.season)
  s.xi=bestXI(s.players.filter(p=>p.clubId===s.clubId),s.tactic.formation)
  s.bench=s.players.filter(p=>p.clubId===s.clubId&&!s.xi.includes(p.id)).sort((a,b)=>b.attrs.OVR-a.attrs.OVR).slice(0,7).map(p=>p.id)
  if(!s.xi.includes(s.captain)) s.captain=s.xi[0]||''
  get().addXp(won?1000:200); get().checkAch()
  persist(s); set({state:{...s},lastResult:null})
 },
 buyPlayer:(pid,fee,wage)=>{
  const s=get().state; if(!s) return {ok:false,msg:'No career loaded'}
  const p=s.players.find(x=>x.id===pid); if(!p) return {ok:false,msg:'Player not found'}
  const club=s.clubs.find(c=>c.id===s.clubId)!; const seller=s.clubs.find(c=>c.id===p.clubId)
  const offer=money(fee), offerWage=money(wage)
  if(p.clubId===s.clubId) return {ok:false,msg:'That player is already at your club'}
  if(p.loanFromClubId===s.clubId) return {ok:false,msg:`${p.name} is on loan from your club and will return automatically`}
  if(!Number.isFinite(offer)||offer<=0||!Number.isFinite(offerWage)||offerWage<0||offerWage>500000) return {ok:false,msg:'Enter a valid fee and weekly wage'}
  const agentFee=Math.round(offer*0.03), total=offer+agentFee
  if(club.balance<total) return {ok:false,msg:`Insufficient funds — including the 3% agent fee you need ${fmt(total)}`}
  if(offer<p.value) return {ok:false,msg:`Bid rejected. ${seller?.name||'The selling club'} counter at around ${fmt(Math.round(p.value))} — meet the asking value to complete the deal.`}
  club.balance-=total; if(seller) seller.balance+=offer
  p.clubId=s.clubId; p.wage=offerWage; p.contract=s.season+4; p.morale=86; p.role=p.attrs.OVR>=84?'First Team':p.role
  s.tx.unshift({id:uid(),date:s.date,label:`Signed ${p.name} (€${fmt(offer)} + €${fmt(agentFee)} agent fee)`,amount:-total,cat:'Transfers'})
  s.news.unshift({id:uid(),date:s.date,cat:'Transfer',title:`${club.name} sign ${p.name}`,body:`${p.name} joins from ${seller?.name||'free agency'} for ${fmt(offer)} on ${fmt(offerWage)}/week until ${p.contract}.`})
  if(!s.xi.includes(p.id)) s.bench=[p.id,...s.bench.filter(id=>id!==p.id)].slice(0,7)
  get().addXp(80); get().checkAch(); persist(s); set({state:{...s}})
  return {ok:true,msg:`${p.name} signed for ${fmt(offer)}!`}
 },
 sellPlayer:(pid)=>{
  const s=get().state; if(!s) return
  const p=s.players.find(x=>x.id===pid); if(!p||p.clubId!==s.clubId) return
  const club=s.clubs.find(c=>c.id===s.clubId)!
  const fee=Math.round(p.value*0.9); club.balance+=fee
  const affordable=s.clubs.filter(c=>c.id!==s.clubId&&c.league===club.league&&c.balance>=fee)
  const allAffordable=s.clubs.filter(c=>c.id!==s.clubId&&c.balance>=fee)
  const destinations=affordable.length?affordable:allAffordable
  const dest=destinations.length?destinations[Math.floor(seeded(p.id+s.date)()*destinations.length)]:null
  if(dest) dest.balance-=fee
  s.tx.unshift({id:uid(),date:s.date,label:`Sold ${p.name} to ${dest?.name||'free agency'}`,amount:fee,cat:'Transfers'})
  s.news.unshift({id:uid(),date:s.date,cat:'Transfer',title:`${p.name} sold`,body:`${p.name} leaves for ${fmt(fee)}${dest?` to ${dest.name}`:''}.`})
  p.clubId=dest?.id||''; p.morale=clamp(p.morale-8,5,100)
  s.xi=s.xi.filter(id=>id!==pid); s.bench=s.bench.filter(id=>id!==pid)
  if(s.captain===pid) s.captain=s.xi[0]||''
  persist(s); set({state:{...s}})
 },
 renew:(pid)=>{
  const s=get().state; if(!s) return
  const p=s.players.find(x=>x.id===pid); if(!p||p.clubId!==s.clubId) return
  p.contract=Math.max(p.contract,s.season+4); p.wage=Math.round(p.wage*1.12); p.morale=clamp(p.morale+10,0,100)
  s.news.unshift({id:uid(),date:s.date,cat:'Contract',title:`${p.name} renews`,body:`New deal until ${p.contract} at ${fmt(p.wage)}/week.`})
  persist(s); set({state:{...s}})
 },
 loanOut:(pid)=>{
  const s=get().state; if(!s) return
  const p=s.players.find(x=>x.id===pid); if(!p||p.clubId!==s.clubId||p.loanFromClubId) return
  const club=s.clubs.find(c=>c.id===s.clubId)!
  const destinations=s.clubs.filter(c=>c.id!==s.clubId)
  const dest=destinations[Math.floor(seeded(p.id+'loan'+s.date)()*destinations.length)]
  const fee=Math.round(p.wage*12)
  club.balance+=fee; if(dest) dest.balance-=fee
  s.tx.unshift({id:uid(),date:s.date,label:`Loan fee: ${p.name} to ${dest?.name}`,amount:fee,cat:'Transfers'})
  s.news.unshift({id:uid(),date:s.date,cat:'Loan',title:`${p.name} loaned out`,body:`${p.name} joins ${dest?.name} for 12 matchweeks. Loan fee ${fmt(fee)}; he returns automatically.`})
  p.loanFromClubId=s.clubId; p.loanWeeks=12; p.clubId=dest?.id||''
  s.xi=s.xi.filter(id=>id!==pid); s.bench=s.bench.filter(id=>id!==pid)
  if(s.captain===pid) s.captain=s.xi[0]||''
  persist(s); set({state:{...s}})
 },
 train:()=>{
  const s=get().state; if(!s) return
  const club=s.clubs.find(c=>c.id===s.clubId)!
  const staffBonus=s.staff.length?s.staff.reduce((a,x)=>a+x.attr,0)/s.staff.length:0
  let best:{name:string;delta:number}|null=null
  s.players.filter(p=>p.clubId===s.clubId).forEach(p=>{const before=p.attrs.OVR;const d=developPlayer(p,s.training.focus,s.training.intensity,club.facilities.training,staffBonus);if(!best||d>best.delta)best={name:p.name,delta:d};void before})
  const improved=best as {name:string;delta:number}|null; const bestText=improved&&improved.delta>0?` Biggest improver: ${improved.name} (+${improved.delta} OVR).`:''
  s.news.unshift({id:uid(),date:s.date,cat:'Training',title:'Training week complete',body:`Focus: ${s.training.focus} at ${s.training.intensity}% intensity.${bestText}`})
  get().addXp(25); persist(s); set({state:{...s}})
 },
 setTraining:(t)=>{const s=get().state; if(!s) return; s.training={...s.training,...t,intensity:clamp(Math.round(t.intensity??s.training.intensity),20,100)}; set({state:{...s}})},
 hireStaff:(i)=>{
  const s=get().state; if(!s) return
  const pool=STAFF_POOL[i]; if(!pool) return
  if(s.staff.some(x=>x.name===pool.name&&x.role===pool.role)) return
  const club=s.clubs.find(c=>c.id===s.clubId)!; const cost=pool.salary*4
  if(club.balance<cost) return
  club.balance-=cost
  s.staff.push({id:uid(),name:pool.name,role:pool.role,attr:pool.attr,salary:pool.salary,rep:pool.attr,exp:5+Math.floor(seeded(pool.name)()*12),contract:s.season+2})
  s.tx.unshift({id:uid(),date:s.date,label:`Hired ${pool.name} (${pool.role})`,amount:-cost,cat:'Staff'})
  s.news.unshift({id:uid(),date:s.date,cat:'Staff',title:`${pool.name} hired as ${pool.role}`,body:`${pool.role} joins on ${fmt(pool.salary)}/week (signing cost ${fmt(cost)}).`})
  persist(s); set({state:{...s}})
 },
 upgrade:(k)=>{
  const s=get().state; if(!s) return
  const club=s.clubs.find(c=>c.id===s.clubId)!
  const level=(club.facilities as any)[k]; if(typeof level!=='number'||level>=10) return
  const cost=5000000*level; if(club.balance<cost) return
  club.balance-=cost; (club.facilities as any)[k]++
  s.tx.unshift({id:uid(),date:s.date,label:`Upgrade ${k} facilities to level ${level+1}`,amount:-cost,cat:'Facilities'})
  persist(s); set({state:{...s}})
 },
 addNews:(n)=>{const s=get().state; if(!s) return; s.news.unshift(n); persist(s); set({state:{...s}})},
 addTx:(t)=>{const s=get().state; if(!s) return; s.tx.unshift(t); persist(s); set({state:{...s}})},
 setTactic:(t)=>{
  const s=get().state; if(!s) return
  const formationChanged=t.formation&&t.formation!==s.tactic.formation
  s.tactic={...s.tactic,...t}
  if(formationChanged){s.xi=bestXI(s.players.filter(p=>p.clubId===s.clubId),s.tactic.formation);s.bench=s.players.filter(p=>p.clubId===s.clubId&&!s.xi.includes(p.id)).sort((a,b)=>b.attrs.OVR-a.attrs.OVR).slice(0,7).map(p=>p.id);if(!s.xi.includes(s.captain))s.captain=s.xi[0]||''}
  set({state:{...s}})
 },
 setXI:(xi,bench)=>{
  const s=get().state; if(!s) return
  const slots=(FORMATIONS[s.tactic.formation]||FORMATIONS['4-3-3']).length
  const valid=(ids:string[])=>[...new Set(ids)].filter(id=>s.players.some(p=>p.id===id&&p.clubId===s.clubId&&!p.loanFromClubId))
  s.xi=valid(xi).slice(0,slots); s.bench=valid(bench).filter(id=>!s.xi.includes(id)).slice(0,7)
  if(!s.xi.includes(s.captain)) s.captain=s.xi[0]||''
  persist(s); set({state:{...s}})
 },
 setCaptain:(id)=>{const s=get().state; if(!s) return; if(!s.players.some(p=>p.id===id&&p.clubId===s.clubId)) return; s.captain=id; s.players.filter(p=>p.clubId===s.clubId).forEach(p=>{if(p.id===id)p.morale=clamp(p.morale+5,0,100)}); set({state:{...s}})},
 promoteYouth:(pid)=>{
  const s=get().state; if(!s) return
  const p=s.players.find(x=>x.id===pid); if(!p||p.clubId!==s.clubId) return
  p.isYouth=false; p.role='Rotation'
  s.news.unshift({id:uid(),date:s.date,cat:'Youth',title:`${p.name} promoted to first team`,body:`The youngster earns a first-team place. Keep developing him.`})
  get().addXp(50); get().checkAch(); persist(s); set({state:{...s}})
 },
 scout:(pid)=>{const s=get().state; if(!s) return; if(!s.scouted.includes(pid)) s.scouted.push(pid); persist(s); set({state:{...s}})},
 generateYouthIntake:()=>{
  const s=get().state; if(!s) return
  if(s.youthIntake===s.season) return
  const club=s.clubs.find(c=>c.id===s.clubId)!
  const existing=s.players.filter(p=>p.clubId===s.clubId).length
  for(let i=0;i<3;i++) s.players.push(genNewgen(club,existing+i,club.facilities.youth,String(s.season)+s.date))
  s.youthIntake=s.season
  s.news.unshift({id:uid(),date:s.date,cat:'Youth',title:'Academy intake',body:'Three new prospects joined the academy. They are fictional generated players.'})
  get().addXp(20); persist(s); set({state:{...s}})
 },
 importData:(text)=>{
  const s=get().state; if(!s) return 'No career loaded'
  const allowed=new Set(['GK','LB','CB','RB','CDM','CM','CAM','LM','RM','LW','RW','ST','LWB','RWB'])
  const seen=new Set(s.players.map(p=>`${p.name.toLowerCase()}|${p.pos}|${p.nat.toLowerCase()}`))
  let added=0, skipped=0
  const add=(nameRaw:any,posRaw:any,ovrRaw:any,ageRaw:any,natRaw:any)=>{
   const name=String(nameRaw||'').trim(); const pos=String(posRaw||'').trim().toUpperCase(); const nat=String(natRaw||'Unknown').trim()||'Unknown'
   const ovrRawNum=parseInt(String(ovrRaw),10); const ageRawNum=parseInt(String(ageRaw),10)
   if(!name||!allowed.has(pos)||!Number.isFinite(ovrRawNum)){skipped++;return}
   const key=`${name.toLowerCase()}|${pos}|${nat.toLowerCase()}`
   if(seen.has(key)){skipped++;return}
   seen.add(key)
   const ovr=clamp(ovrRawNum,40,99); const age=Number.isFinite(ageRawNum)?clamp(ageRawNum,15,50):20
   s.players.push({id:uid(),name,age,dob:`${s.season-age}-01-01`,nat,clubId:s.clubId,pos:pos as Player['pos'],alt:[],foot:'Right',attrs:{OVR:ovr,PAC:ovr,SHO:ovr,PAS:ovr,DRI:ovr,DEF:ovr,PHY:ovr},pot:clamp(ovr+5,ovr,99),value:Math.round(Math.pow(Math.max(1,ovr-54),2)*35000),wage:5000,contract:s.season+3,role:'Rotation',fitness:90,sharpness:70,morale:70,form:6,injuredWeeks:0,goals:0,assists:0,apps:0,cleanSheets:0,saves:0,ratingSum:0,baseRating:ovr,ratingSource:'User-supplied CSV/JSON import (not independently verified)',ratingEdition:'User import',verifiedAt:s.date,status:'Estimated',history:[]})
   added++
  }
  try{
   const trimmed=String(text||'').trim()
   if(!trimmed) return 'Paste CSV or JSON player data first.'
   if(trimmed.startsWith('[')||trimmed.startsWith('{')){
    const parsed=JSON.parse(trimmed); const arr=Array.isArray(parsed)?parsed:(parsed.players||[])
    if(!Array.isArray(arr)) return 'JSON import failed: expected an array or an object with a players array.'
    arr.forEach((r:any)=>add(r?.name,r?.pos||r?.position,r?.ovr??r?.OVR??r?.overall??r?.rating,r?.age,r?.nat||r?.nationality))
   }else{
    const lines=trimmed.split(/\r?\n/).filter(Boolean)
    const first=lines[0]?.toLowerCase()
    const start=first&&(`${first.includes('name')&&first.includes('ovr')}`)?1:0
    lines.slice(start).forEach(line=>{const [name,pos,ovr,age,nat]=line.split(',').map(x=>x.trim());add(name,pos,ovr,age,nat)})
   }
  }catch(e:any){return `Import failed: ${e?.message||'invalid data'}`}
  if(added) s.news.unshift({id:uid(),date:s.date,cat:'Data',title:`${added} players imported`,body:'Imported players were added to your club. Their ratings are user-supplied and labelled Estimated — not official EA FC 27 data.'})
  persist(s); set({state:{...s}})
  return `Imported ${added} players${skipped?` (${skipped} skipped as invalid/duplicate)`:''}.`
 },
 exportSave:()=>{const s=get().state; return s?JSON.stringify(s):''},
 importSave:(text)=>{try{const s=normalizeState(JSON.parse(text)); if(!s) return false; set({state:s,screen:'dashboard',lastResult:null}); persist(s); get().refreshSaves(); return true}catch{return false}},
 addXp:(n)=>{const s=get().state; if(!s||!Number.isFinite(n)) return; s.xp=Math.max(0,Math.round(s.xp+n)); s.careerScore=Math.max(0,s.careerScore+Math.round(n)); const nl=levelForXp(s.xp); if(nl>s.level){s.level=nl; s.news.unshift({id:uid(),date:s.date,cat:'Career',title:`Level up! You are now Level ${nl}`,body:'Your managerial reputation grows with your achievements.'})} set({state:{...s}})},
 checkAch:()=>{
  const s=get().state; if(!s) return
  const has=(id:string)=>s.achievements.some(a=>a.id===id)
  const unlock=(id:string)=>{if(!has(id)) s.achievements.push({id,date:s.date})}
  const myFixtures=s.fixtures.filter(f=>(f.home===s.clubId||f.away===s.clubId)&&f.played)
  const wonAny=myFixtures.some(f=>f.home===s.clubId?(f.hs||0)>(f.as||0):(f.as||0)>(f.hs||0))
  if(wonAny) unlock('first_win')
  if(s.tx.some(t=>t.cat==='Transfers'&&t.amount<0)) unlock('first_transfer')
  if(s.players.some(p=>p.clubId===s.clubId&&p.cleanSheets>0)) unlock('first_cleansheet')
  if(s.trophies.length>0) unlock('first_trophy')
  if(s.history.some(h=>h.won==='League Title')) unlock('league_champ')
  if(s.history.some(h=>h.unbeaten)) unlock('unbeaten')
  if(s.trophies.length>=3) unlock('dynasty')
  const club=s.clubs.find(c=>c.id===s.clubId)!
  if(club.balance>=100000000) unlock('financial')
  if(s.players.some(p=>p.developedTo85)) unlock('wonderkid')
  if(s.players.filter(p=>p.isNewgen&&!p.isYouth&&p.clubId===s.clubId).length>=3) unlock('youth_master')
  if(s.level>=50) unlock('legend')
  set({state:{...s}})
 },
}))

function fmt(n:number){return `€${Math.round(n).toLocaleString()}`}
