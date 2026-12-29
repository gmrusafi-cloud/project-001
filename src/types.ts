export type Pos='GK'|'LB'|'CB'|'RB'|'CDM'|'CM'|'CAM'|'LM'|'RM'|'LW'|'RW'|'ST'|'LWB'|'RWB'
export type RatingStatus='Officially verified'|'Imported from verified data'|'Estimated'|'Unavailable'
export interface Attrs{OVR:number;PAC:number;SHO:number;PAS:number;DRI:number;DEF:number;PHY:number}
export interface Player{
 id:string;name:string;age:number;dob:string;nat:string;clubId:string;pos:Pos;alt:Pos[];foot:'Left'|'Right'|'Both';
 attrs:Attrs;gk?:{DIV:number;HAN:number;KIC:number;REF:number;SPD:number;POS:number};
 pot:number;value:number;wage:number;contract:number;role:string;fitness:number;sharpness:number;morale:number;form:number;
 injuredWeeks:number;goals:number;assists:number;apps:number;cleanSheets:number;saves:number;ratingSum:number;
 baseRating:number;ratingSource:string;ratingEdition:string;verifiedAt:string;status:RatingStatus;
 isNewgen?:boolean;isYouth?:boolean;developedTo85?:boolean;loanFromClubId?:string;loanWeeks?:number;history:{season:string;club:string;apps:number;goals:number;assists:number}[];
}
export interface Club{id:string;name:string;short:string;country:string;league:string;founded:number;rep:number;stadium:string;cap:number;value:number;balance:number;wageBudget:number;transferBudget:number;boardConf:number;fanConf:number;facilities:{training:number;youth:number;stadium:number};sponsor:string;manager:string;rival?:string;achievements:string[];isAI:boolean}
export interface Tactic{formation:string;mentality:'Defensive'|'Balanced'|'Attacking'|'Very Attacking';tempo:number;press:number;line:number;width:number;directness:number;counter:boolean;possession:boolean;setPiece:number;penalties:string[];corners:string}
export interface Fixture{id:string;league:string;home:string;away:string;date:string;played:boolean;hs?:number;as?:number;round:number}
export interface NewsItem{id:string;date:string;cat:string;title:string;body:string;ref?:string}
export interface Tx{id:string;date:string;label:string;amount:number;cat:string}
export interface StaffMember{id:string;name:string;role:string;attr:number;salary:number;rep:number;exp:number;contract:number}
export interface CareerState{
 version:number;careerName:string;managerName:string;nat:string;age:number;lang:string;style:string;mode:string;difficulty:string;
 clubId:string;season:number;date:string;round:number;xp:number;level:number;careerScore:number;
 players:Player[];clubs:Club[];fixtures:Fixture[];news:NewsItem[];tx:Tx[];staff:StaffMember[];
 tactic:Tactic;xi:string[];bench:string[];captain:string;vice:string;numbers:Record<string,number>;
 training:{focus:string;intensity:number};objectives:string[];trophies:string[];achievements:{id:string;date:string}[];
 settings:{theme:'dark'|'light';autosave:boolean;injuryFreq:number;transferActivity:number;aiDiff:number};
 challenge?:string;challengeDone?:boolean;scouted:string[];youthIntake:number;history:{season:number;pos:number;won:string;unbeaten?:boolean}[];
}
export interface MatchEvent{min:number;type:string;text:string;team?:string;player?:string;assist?:string}
export interface MatchResult{hs:number;as:number;homeName?:string;awayName?:string;events:MatchEvent[];stats:Record<string,number>;ratings:Record<string,number>;injuries:{player:string;weeks:number}[];cards:{player:string;card:string}[]}
