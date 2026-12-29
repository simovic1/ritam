import {libraryId,type LibraryItem} from './catalog'
export type Profile = 'personal' | 'demo'
export type Kind = 'snaga' | 'kardio' | 'BJJ' | 'šetnja'
export type Equipment = 'šipka' | 'bučice' | 'sprava' | 'vlastita težina' | 'ostalo'
export type Variant = 'Cijeli' | 'Skraćeni' | '10 min'
export interface Exercise {
  id: string
  catalogId?: string
  name: string
  equipment: Equipment
  sets: number
  min: number
  max: number
  kg: number
  rpe?: number
  rest: number // seconds
  warmup: number // count
  short?: number // work set count, 0 to omit
  quick?: number
  note?: string
  muscle?: string
  main?: boolean
  superset?: string
}
export interface Template {
  id: string
  name: string
  label: string
  kind: Kind
  days: number[] // Monday = 1 ... Sunday = 7
  exercises: Exercise[]
  before?: string
  after?: string
  instructions?: string
}
export interface Period { id:string; name:string; start:string; templates:Template[] }
export interface Change { id:string; templateId:string; from:string; to?:string; template:Template } // omitted to = skipped
export interface LiftSet {
  id:string
  kg:number
  reps:number
  rpe?:number
  warmup:boolean
  done:boolean
  touched?:boolean
  skipped?:boolean
}
export interface Lift extends Exercise { entries:LiftSet[] }
export interface Session {
  id:string
  date:string
  startedAt:number // UTC ms
  timezone:string
  endedAt?:number // existence = complete
  minutes?:number
  effort?:number
  note?:string
  variant:Variant
  plan:Template // snapshot, original template id
  scheduled?:string // scheduled slot key
  lifts:Lift[]
  current:number // lift index
  restUntil?:number
  activeAt?:number // last confirmed set, UTC ms
  source?:string
}
export interface Measurement {
  id:string
  date:string
  steps?:number
  mass?:number
  waist?:number
  sleep?:number
  pulse?:number
  wakes?:number
  pain?:number
  ongoing?:boolean
  rested?:boolean
  illness?:boolean
  source?:string
}
export const mealKinds=['Doručak','Ručak','Večera','Međuobrok','Ostalo'] as const
export type MealKind=typeof mealKinds[number]
export interface Meal {
  id:string
  kind:MealKind
  name?:string
  kcal:number
  protein?:number
}
export interface FoodDay {
  id:string // Local YYYY-MM-DD
  meals:Meal[]
  complete:boolean
}
export interface Preferences {
  theme:'auto'|'light'|'dark'
  bar:number
  pairs:Record<string,number>
  step:number
  rest:boolean
  restSignal?:boolean // omitted = on
  awake?:boolean
  massGoal?:number
  waistGoal?:number
  kcalGoal?:number
  proteinGoal?:number
}
export interface Data {
  version:1
  library:LibraryItem[]
  favorites:string[]
  periods:Period[]
  sessions:Session[]
  measurements:Measurement[]
  nutrition:FoodDay[]
  changes:Change[]
  settings:Preferences
}
export function emptyData():Data {
  return {version:1,library:[],favorites:[],periods:[],sessions:[],measurements:[],nutrition:[],changes:[],settings:{
    theme:'auto',bar:20,pairs:{25:2,20:4,15:1,10:1,5:1,'2.5':1,'1.25':1},step:2.5,rest:true
  }}
}
export const uid = () => crypto.randomUUID() as string
const formatters=new Map<number,Intl.NumberFormat>()
export function fmt(n:number, decimals=2){
  let formatter=formatters.get(decimals)
  if(!formatter){
    formatter=new Intl.NumberFormat('hr-HR',{maximumFractionDigits:decimals})
    formatters.set(decimals,formatter)
  }
  return formatter.format(n)
}
export const iso = (d=new Date()) => [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
export const at = (date:string) => new Date(date+'T12:00:00')
export function addDays(date:string,n:number){const d=at(date);d.setDate(d.getDate()+n);return iso(d)}
export const weekday = (date:string)=>at(date).getDay()||7
export const monday = (date:string)=>addDays(date,1-weekday(date))
const shortDate = new Intl.DateTimeFormat('hr-HR',{day:'numeric',month:'short'})
export const niceDate = (date:string) => shortDate.format(at(date))
export const exerciseKey = (e:Pick<Exercise,'name'|'equipment'|'catalogId'>)=>libraryId(e)+'|'+e.equipment
export const volume = (s:Session)=>s.lifts.reduce((sum,lift)=>sum+lift.entries.reduce((v,set)=>v+(set.done&&!set.warmup?set.reps*set.kg:0),0),0)
