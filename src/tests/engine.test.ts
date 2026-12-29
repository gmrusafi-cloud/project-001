import {describe,it,expect} from 'vitest'
import {seeded,clamp} from '../engine/rng'
import {genFixtures,calcTable,xpForLevel,levelForXp,levelTitle,teamStrength,simulateMatch,bestXI} from '../engine/sim'
import {buildWorld,FORMATIONS} from '../data/world'
import {developPlayer,aiTransfers,genNewgen} from '../engine/ai'
import {useStore} from '../store'
import type {Player,Tactic,Club} from '../types'

const tactic=(over:Partial<Tactic>={}):Tactic=>({formation:'4-3-3',mentality:'Balanced',tempo:50,press:50,line:50,width:50,directness:50,counter:false,possession:false,setPiece:50,penalties:[],corners:'',...over})
function makePlayer(id:string,ovr:number,pos:Player['pos']='CM',over:Partial<Player>={}):Player{
 return {id,name:id,age:24,dob:'2001-01-01',nat:'Testland',clubId:'x',pos,alt:[],foot:'Right',attrs:{OVR:ovr,PAC:ovr,SHO:ovr,PAS:ovr,DRI:ovr,DEF:ovr,PHY:ovr},pot:ovr,value:1000000,wage:10000,contract:2028,role:'First Team',fitness:92,sharpness:80,morale:75,form:6.8,injuredWeeks:0,goals:0,assists:0,apps:0,cleanSheets:0,saves:0,ratingSum:0,baseRating:ovr,ratingSource:'test',ratingEdition:'test',verifiedAt:'2025-01-01',status:'Estimated',history:[],...over}
}
function makeXI(prefix:string,ovr:number):Player[]{
 const poss:Player['pos'][]=['GK','LB','CB','RB','CB','CDM','CM','CAM','LW','ST','RW']
 return poss.map((pos,i)=>makePlayer(`${prefix}${i}`,ovr,pos,{clubId:prefix.startsWith('strong')?'strong':'weak'}))
}

describe('seeded RNG',()=>{
 it('is deterministic for the same seed string',()=>{
  const a=seeded('football-empire'); const b=seeded('football-empire')
  expect([a(),a(),a()]).toEqual([b(),b(),b()])
 })
 it('clamps values',()=>{expect(clamp(120,40,99)).toBe(99);expect(clamp(3,40,99)).toBe(40)})
})

describe('world database',()=>{
 it('builds 22 clubs and 396 estimated players with honest labelling',()=>{
  const {clubs,players}=buildWorld()
  expect(clubs).toHaveLength(22)
  expect(players).toHaveLength(396)
  expect(new Set(clubs.map(c=>c.league))).toEqual(new Set(['Premier League','La Liga','Bundesliga','Serie A','Ligue 1']))
  expect(players.every(p=>p.status==='Estimated')).toBe(true)
  expect(players.every(p=>p.ratingSource.includes('not official EA FC 27'))).toBe(true)
  expect(players.every(p=>p.baseRating>=40&&p.baseRating<=99)).toBe(true)
 })
 it('every formation has 11 slots',()=>{
  Object.values(FORMATIONS).forEach(slots=>expect(slots).toHaveLength(11))
 })
})

describe('fixtures and standings',()=>{
 it('generates a complete double round-robin per league with no duplicate ordered pairings',()=>{
  const {clubs}=buildWorld()
  const fx=genFixtures(clubs,2025)
  expect(fx).toHaveLength(78)
  const keys=fx.map(f=>`${f.league}|${f.home}|${f.away}`)
  expect(new Set(keys).size).toBe(keys.length)
  ;['Premier League','La Liga','Bundesliga','Serie A','Ligue 1'].forEach(league=>{
   const lf=fx.filter(f=>f.league===league)
   const pairs=new Set(lf.map(f=>`${f.home}|${f.away}`))
   lf.forEach(f=>expect(pairs.has(`${f.away}|${f.home}`)).toBe(true))
   // no club plays twice in one round
   const byRound=new Map<string,string[]>()
   lf.forEach(f=>{const k=String(f.round);byRound.set(k,[...(byRound.get(k)||[]),f.home,f.away])})
   byRound.forEach(ids=>expect(new Set(ids).size).toBe(ids.length))
  })
 })
 it('calculates a league table correctly',()=>{
  const {clubs}=buildWorld(); const pl=clubs.filter(c=>c.league==='Premier League').slice(0,2)
  const fx=genFixtures(pl,2025).map((f,i)=>i<2?{...f,played:true,hs:i===0?2:1,as:i===0?0:1}:f)
  const table=calcTable(fx,'Premier League')
  expect(table).toHaveLength(2)
  expect(table.reduce((a,t)=>a+t.pts,0)).toBeGreaterThan(0)
  expect(table[0].p).toBe(2)
 })
})

describe('XP and levels',()=>{
 it('uses a rising curve and the specified titles',()=>{
  expect(xpForLevel(2)).toBeGreaterThan(xpForLevel(1))
  expect(xpForLevel(50)).toBeGreaterThan(xpForLevel(10))
  expect(levelForXp(0)).toBe(1)
  expect(levelForXp(xpForLevel(10))).toBe(10)
  expect(levelTitle(1)).toBe('Amateur Manager')
  expect(levelTitle(5)).toBe('Professional Coach')
  expect(levelTitle(50)).toBe('Football Legend')
  expect(levelTitle(100)).toBe('Football Empire Legend')
 })
})

describe('match engine',()=>{
 it('is deterministic for a seed and keeps events consistent with the score',()=>{
  const home=makeXI('strong',86), away=makeXI('weak',78)
  const r1=simulateMatch(home,away,tactic(),tactic(),'seed-A',1,'Strong FC','Weak FC')
  const r2=simulateMatch(home,away,tactic(),tactic(),'seed-A',1,'Strong FC','Weak FC')
  expect(r2).toEqual(r1)
  expect(r1.events.filter(e=>e.type==='goal')).toHaveLength(r1.hs+r1.as)
  expect(r1.events.filter(e=>e.type==='goal').every(e=>Boolean(e.assist))).toBe(true)
  expect(r1.stats.OnTarget).toBeGreaterThanOrEqual(r1.hs+r1.as)
  expect(r1.stats.Shots).toBeGreaterThanOrEqual(r1.stats.OnTarget)
  expect(Object.values(r1.ratings).every(v=>v>=4&&v<=10)).toBe(true)
  expect(r1.events.some(e=>e.text.includes('HT — Strong FC'))).toBe(true)
  expect(r1.events.some(e=>e.text.includes(`FT — Strong FC ${r1.hs}–${r1.as} Weak FC`))).toBe(true)
 })
 it('stronger teams win more often than weaker teams over a batch',()=>{
  let strongWins=0,weakWins=0,draws=0,goals=0
  for(let i=0;i<200;i++){
   const r=simulateMatch(makeXI('strong',88),makeXI('weak',72),tactic(),tactic(),'batch-'+i,1,'Strong','Weak')
   goals+=r.hs+r.as
   if(r.hs>r.as)strongWins++; else if(r.as>r.hs)weakWins++; else draws++
  }
  expect(strongWins).toBeGreaterThan(weakWins*1.8)
  expect(goals/200).toBeGreaterThan(1.4)
  expect(goals/200).toBeLessThan(4.2)
  expect(draws).toBeGreaterThanOrEqual(5)
 })
 it('tactics change team strength',()=>{
  const xi=makeXI('strong',84)
  expect(teamStrength(xi,tactic({mentality:'Very Attacking'}),false)).toBeGreaterThan(teamStrength(xi,tactic({mentality:'Defensive'}),false))
  expect(teamStrength(xi,tactic(),true)).toBeGreaterThan(teamStrength(xi,tactic(),false))
 })
 it('bestXI picks a full available eleven',()=>{
  const {players}=buildWorld()
  const arsenal=players.filter(p=>p.clubId==='arsenal')
  expect(bestXI(arsenal,'4-3-3')).toHaveLength(11)
  expect(bestXI(arsenal,'3-5-2')).toHaveLength(11)
 })
})

describe('development and AI market',()=>{
 it('training never overwrites the base rating and cannot pass potential while young',()=>{
  const p=makePlayer('dev1',84,'ST',{age:20,pot:86,baseRating:84})
  for(let i=0;i<10;i++) developPlayer(p,'Technical',100,10,100)
  expect(p.attrs.OVR).toBeLessThanOrEqual(86)
  expect(p.baseRating).toBe(84)
 })
 it('older players decline',()=>{
  const p=makePlayer('old1',82,'CM',{age:36,pot:82})
  const before=p.attrs.OVR
  developPlayer(p,'Balanced',60,5,50)
  expect(p.attrs.OVR).toBeLessThan(before)
 })
 it('AI transfers pay the selling club and never poach the user club silently',()=>{
  const buyer={id:'buy',name:'Buyer',isAI:true,balance:50000000} as unknown as Club
  const seller={id:'sell',name:'Seller',isAI:true,balance:0} as unknown as Club
  const user={id:'user',name:'User Club',isAI:false,balance:0} as unknown as Club
  const weak=makePlayer('w1',60,'CB',{clubId:'buy',value:1000000})
  const star=makePlayer('s1',90,'ST',{clubId:'sell',value:10000000})
  const userStar=makePlayer('u1',95,'ST',{clubId:'user',value:10000000})
  const news=aiTransfers([buyer,seller,user],[weak,star,userStar],1,'user','fixed-seed')
  expect(star.clubId).toBe('buy')
  expect(userStar.clubId).toBe('user')
  expect(seller.balance).toBe(10200000)
  expect(buyer.balance).toBe(50000000-10200000)
  expect(news.join(' ')).toContain('Seller')
 })
 it('newgens are fictional, labelled and within sane bounds',()=>{
  const {clubs}=buildWorld()
  const p=genNewgen(clubs[0],0,5,'test')
  expect(p.isNewgen).toBe(true)
  expect(p.status).toBe('Estimated')
  expect(p.ratingSource).toContain('fictional')
  expect(p.pot).toBeGreaterThanOrEqual(p.attrs.OVR)
  expect(p.age).toBeGreaterThanOrEqual(15)
 })
})

function createCareer(balance=500000000){
 useStore.setState({state:null,lastResult:null,screen:'dashboard'})
 useStore.getState().createCareer({careerName:'Test Career',managerName:'Test Manager',nat:'England',age:40,lang:'English',style:'Balanced',mode:'Manager Career',clubId:'arsenal',difficulty:'Normal',season:2025,balance,injuryFreq:1,transferActivity:0,aiDiff:1})
 const s=useStore.getState().state
 if(!s) throw new Error('career not created')
 return s
}

describe('career loop (store integration)',()=>{
 it('creates a career with a valid starting XI',()=>{
  const s=createCareer()
  expect(s.players).toHaveLength(396)
  expect(s.xi).toHaveLength(11)
  expect(new Set(s.xi).size).toBe(11)
  expect(s.xi.every(id=>s.players.some(p=>p.id===id&&p.clubId==='arsenal'))).toBe(true)
  expect(s.fixtures.length).toBeGreaterThan(0)
 })
 it('rejects a low transfer bid without moving money or the player',()=>{
  const s=createCareer()
  const target=s.players.find(p=>p.name==='Erling Haaland')!
  const before=s.clubs.find(c=>c.id==='arsenal')!.balance
  const res=useStore.getState().buyPlayer(target.id,target.value-1,target.wage)
  expect(res.ok).toBe(false)
  expect(res.msg).toContain('counter')
  expect(target.clubId).toBe('mancity')
  expect(s.clubs.find(c=>c.id==='arsenal')!.balance).toBe(before)
 })
 it('completes a signing at asking value including agent fee',()=>{
  const s=createCareer()
  const target=s.players.find(p=>p.name==='Erling Haaland')!
  const sellerBefore=s.clubs.find(c=>c.id==='mancity')!.balance
  const buyerBefore=s.clubs.find(c=>c.id==='arsenal')!.balance
  const res=useStore.getState().buyPlayer(target.id,target.value,target.wage)
  expect(res.ok).toBe(true)
  expect(target.clubId).toBe('arsenal')
  expect(s.clubs.find(c=>c.id==='mancity')!.balance).toBe(sellerBefore+target.value)
  expect(s.clubs.find(c=>c.id==='arsenal')!.balance).toBeLessThan(buyerBefore)
  expect(s.tx.some(t=>t.cat==='Transfers'&&t.amount<0)).toBe(true)
 })
 it('playing a match updates the fixture, ratings and XP',()=>{
  const s=createCareer()
  const xpBefore=s.xp
  const res=useStore.getState().playNext()
  expect(res).not.toBeNull()
  expect(res!.events.filter(e=>e.type==='goal')).toHaveLength(res!.hs+res!.as)
  expect(s.fixtures.some(f=>f.played&&(f.home==='arsenal'||f.away==='arsenal'))).toBe(true)
  expect(s.xp).toBeGreaterThanOrEqual(xpBefore)
  expect(s.players.filter(p=>p.clubId==='arsenal').some(p=>p.apps>0)).toBe(true)
 })
 it('training preserves every base rating',()=>{
  const s=createCareer()
  const before=new Map(s.players.map(p=>[p.id,p.baseRating]))
  useStore.getState().train()
  s.players.forEach(p=>expect(p.baseRating).toBe(before.get(p.id)))
 })
 it('CSV import skips duplicates and invalid rows',()=>{
  const s=createCareer()
  const existing=s.players.find(p=>p.clubId==='arsenal')!
  const msg=useStore.getState().importData(`name,pos,ovr,age,nat\nImported Wonderkid,ST,88,19,England\n${existing.name},${existing.pos},${existing.attrs.OVR},${existing.age},${existing.nat}\nBad Row,XX,90,20,Nowhere`)
  expect(msg).toContain('Imported 1 players')
  expect(msg).toContain('skipped')
  expect(s.players.some(p=>p.name==='Imported Wonderkid'&&p.status==='Estimated')).toBe(true)
 })
 it('exports and re-imports a save; invalid saves are rejected',()=>{
  createCareer()
  const exported=useStore.getState().exportSave()
  useStore.setState({state:null})
  expect(useStore.getState().importSave(exported)).toBe(true)
  expect(useStore.getState().state?.clubId).toBe('arsenal')
  expect(useStore.getState().importSave('{"nope":true}')).toBe(false)
  expect(useStore.getState().state?.clubId).toBe('arsenal')
 })
 it('completing a season rolls into the next season with history recorded',()=>{
  const s=createCareer()
  useStore.getState().endSeason()
  expect(s.season).toBe(2026)
  expect(s.history).toHaveLength(1)
  expect(s.history[0].season).toBe(2025)
  expect(s.fixtures.every(f=>!f.played)).toBe(true)
  expect(s.xi).toHaveLength(11)
 },20000)
})
