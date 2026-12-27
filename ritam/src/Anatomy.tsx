import { memo, useId, useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { Muscle } from './catalog'
import './anatomy.css'

// Coordinates describe the right half of each pose, measured from the spine.
// The same paths drive the visual anatomy, pointer targets and library icons.
type Region = [Muscle, ...string[]]

const figure = `M0 39 L15 38 Q13 52 17 58 C22 63 36 65 44 68
  C58 68 67 74 71 86 Q74 94 73 105 C76 115 79 123 78 137
  L80 144 C86 150 88 159 90 170 L97 196 Q101 199 103 205
  L110 214 Q111 219 107 216 L101 210 L104 221 L107 232
  Q106 236 103 233 L98 220 L101 236 Q99 240 97 237 L92 221
  L94 235 Q92 239 90 235 L87 221 L87 231 Q85 234 84 230
  L82 215 Q81 207 84 200 L69 176 Q62 164 62 153 L55 140
  C51 134 50 125 48 117 C45 129 36 140 35 154 Q34 164 39 177
  C44 193 48 206 48 220 C52 244 47 263 43 279
  Q39 293 41 304 L42 316 C47 327 48 341 46 353
  C44 368 38 387 38 403 L39 414 Q42 424 52 436
  Q54 443 46 443 L31 443 Q25 443 25 438 L26 427
  Q24 422 25 417 L26 406 C26 388 22 374 17 361
  Q12 344 16 328 L18 313 Q15 305 16 294
  L14 281 C8 261 3 247 3 222 L0 215 Z`

const head = `M0 3 C-14 3 -20 11 -19 27 C-23 23 -21 36 -17 36
  L-15 44 L-6 52 Q0 55 6 52 L15 44 L17 36
  C21 36 23 23 19 27 C20 11 14 3 0 3 Z`

const shoulder: Region = ['Ramena',
  'M37 69 Q49 66 59 72 C69 78 73 91 72 105 Q68 100 59 99 C51 88 51 77 37 69Z',
  'M34 70 C47 72 49 85 57 99 Q45 94 42 86 Q38 76 34 70Z'
]

const forearm: Region = ['Podlaktice',
  'M77 138 C90 155 88 166 95 192 Q83 178 79 167 Q73 155 77 138Z',
  'M73 144 Q75 165 91 193 L87 198 C77 180 65 166 73 144Z',
  'M64 152 L70 149 C65 164 75 182 83 195 Q63 168 64 152Z'
]

const adductors: Region = ['Primicači',
  'M3 212 L17 194 C19 209 11 218 10 238 Q6 243 5 228 Z',
  'M18 199 Q23 219 16 245 L14 274 C5 250 11 221 18 199Z'
]

const front: Region[] = [
  shoulder,
  ['Prsa',
    'M2 81 Q5 74 22 72 L33 71 Q37 75 41 87 C45 95 52 97 54 100 Q46 107 36 111 C25 116 11 116 4 110 Q1 106 1 98 Z'
  ],
  ['Biceps',
    'M56 100 Q71 100 72 116 C74 127 73 142 67 148 C58 140 52 128 53 114Z',
    'M51 111 Q50 130 63 147 C54 141 49 128 49 116Z'
  ],
  ['Trbuh',
    'M2 113 Q10 117 21 116 L18 130 Q4 131 2 128Z',
    'M2 131 Q7 133 18 132 L17 146 Q4 146 2 143Z',
    'M2 146 Q8 149 17 148 L16 162 Q6 164 2 160Z',
    'M2 163 Q7 166 16 164 C17 181 11 193 4 201 L1 201Z'
  ],
  ['Kosi trbušni',
    'M22 124 L28 116 L39 112 Q36 121 22 128Z',
    'M21 131 Q31 126 36 120 L41 121 Q37 128 21 137Z',
    'M21 139 Q31 134 38 129 L38 135 L20 148Z',
    'M20 151 L35 139 Q31 150 34 162 L36 170 Q26 174 16 185Z',
    'M36 173 L38 178 Q24 185 13 193 Q21 181 36 173Z'
  ],
  forearm,
  adductors,
  ['Kvadricepsi',
    'M38 182 C36 195 43 208 37 239 Q34 257 30 277 C25 268 21 252 21 229 Q21 200 38 182Z',
    'M41 191 C52 226 49 251 41 279 Q38 290 34 288 Q32 280 35 267 C40 246 43 219 41 191Z',
    'M20 236 C20 264 31 273 27 287 Q25 296 19 293 Q13 286 17 265Z',
    'M34 182 Q19 195 18 223 L16 206 L17 196 Q23 189 34 182Z'
  ],
  ['Listovi',
    'M20 318 C24 335 21 342 24 359 L26 389 Q23 374 18 359 C14 346 16 330 20 318Z',
    'M42 321 C48 335 45 352 39 374 L36 385 Q40 354 42 321Z'
  ],
]

const back: Region[] = [
  ['Trapez',
    'M1 43 L12 43 Q13 56 18 60 L41 69 Q26 71 17 78 C12 89 19 93 23 97 C19 111 8 129 1 135Z'
  ],
  shoulder,
  ['Gornja leđa',
    'M17 81 Q22 74 34 72 Q37 80 44 91 Q30 88 24 94 Q15 89 17 81Z',
    'M25 96 Q38 87 52 100 L45 108 Q33 101 25 96Z',
    'M25 98 Q36 104 44 110 L42 117 L22 107Z'
  ],
  ['Triceps',
    'M54 102 Q63 99 68 106 C66 118 64 128 67 139 Q58 135 54 124 Q50 111 54 102Z',
    'M68 103 C76 112 78 124 76 139 Q74 132 69 130 Q66 117 68 103Z',
    'M54 128 Q58 136 66 141 L65 149 Q58 142 54 128Z'
  ],
  ['Široki leđni',
    'M22 109 Q33 116 43 118 L48 109 C46 131 30 145 19 160 L10 170 Q7 155 5 136 C12 129 17 119 22 109Z',
    'M34 144 Q32 156 35 163 L14 174Z'
  ],
  ['Donja leđa',
    'M1 138 L5 141 C8 156 9 170 14 177 L2 190Z',
    'M14 176 L35 166 Q38 171 38 178 L23 176 Q16 176 9 181Z'
  ],
  ['Podlaktice',
    'M78 142 Q87 153 89 174 L95 192 Q85 180 80 165Z',
    'M75 143 L78 155 Q80 176 90 194 L86 198 Q75 180 70 162Z',
    'M64 151 L69 148 Q68 162 76 181 Q64 167 64 151Z'
  ],
  ['Gluteusi',
    'M1 195 C9 178 27 173 38 181 L44 201 Q33 225 12 224 Q2 223 1 217Z',
    'M44 205 L46 217 Q41 224 31 222Z'
  ],
  ['Stražnja loža',
    'M27 225 Q37 223 44 219 C47 243 39 263 37 293 Q27 276 28 248Z',
    'M12 226 Q17 227 24 225 Q29 252 23 273 L18 290 Q13 256 12 226Z',
    'M5 222 L10 226 Q10 250 14 272 Q4 245 5 222Z',
    'M26 259 L31 285 L23 294 Q25 279 26 259Z'
  ],
  ['Listovi',
    'M24 313 Q29 315 30 332 L29 358 Q24 371 19 360 C12 343 17 322 24 313Z',
    'M35 313 C44 317 48 347 42 356 Q37 363 32 352 C30 341 31 324 35 313Z',
    'M21 365 Q28 370 31 357 Q36 364 42 358 L36 385 L29 397Z'
  ]
]

const sides=[1,-1]
const captions=['Sprijeda','Straga']
const poses=[front,back]
const caption = (view:number) => captions[view].toLocaleLowerCase('hr')

// For concave regions and the two edges of the front calf, the bounding
// rectangle's center can land outside the muscle. Put keyboard focus inside
// the corresponding belly so assistive pointer activation hits that muscle.
const focalPoints:Partial<Record<Muscle,[number,number]>>={
  'Trapez':[9,82],'Donja leđa':[6,168],'Listovi':[23,341]
}

// Bare joints, tendons and the axial silhouette are visually separate from
// selectable surfaces. The lower leg has a different construction in each view.
function Structure({rear}:{rear:boolean}){
  return <g className="ra-base" aria-hidden="true">
    {sides.map(side=><g key={side} transform={'scale('+side+' 1)'}>
      <path d={figure}/>
      <path className="ra-tendon" d="M88 199 L96 197 L101 208 L97 207 L100 218 L93 216 L85 216 L84 207Z"/>
      <path className="ra-tendon" d="M30 393 L36 384 L35 414 L40 425 L33 433 L28 421Z"/>
      <path className="ra-joint" d="M28 433 L39 425 L50 438 L46 441 L30 440Z"/>
      {rear ? <>
        <path className="ra-joint" d="M38 291 L41 313 L35 309 L29 318 L19 311 L20 295 L31 287Z"/>
        <path className="ra-joint" d="M68 134 Q73 134 75 140 L70 148 L67 146Z"/>
        <path className="ra-tendon" d="M45 218 L47 239 L43 258 L39 268Z"/>
      </> : <>
        <path className="ra-joint" d="M14 58 L37 68 L23 70 L7 76Z"/>
        <path className="ra-tendon" d="M2 76 L15 44 L13 59Z"/>
        <path className="ra-joint" d="M73 114 L77 132 L75 140 L73 141Z"/>
        <path className="ra-joint" d="M3 205 L18 193 L4 210Z"/>
        <path className="ra-joint" d="M1 203 L9 196 L3 210 L1 211Z"/>
        <path className="ra-tendon" d="M30 280 L34 290 L38 292 L38 302 L25 302Z"/>
        <path className="ra-joint" d="M21 299 Q30 293 37 299 Q36 313 28 316 Q21 309 21 299Z"/>
        <path className="ra-tendon" d="M21 315 Q25 318 27 319 L29 386 L25 356Z"/>
        <path className="ra-joint" d="M30 319 L39 312 C43 338 36 363 33 397 L30 356Z"/>
      </>}
    </g>)}
  </g>
}

interface AnatomyProps {
  selected?:Muscle
  preview?:Muscle
  onSelect:(muscle:Muscle)=>void
}

export function Anatomy({selected,preview,onSelect}:AnatomyProps){
  const [hover,setHover]=useState<{view:number;muscle:Muscle}>()
  const id=useId().replace(/[^a-zA-Z0-9_-]/g,'')
  const highlight=hover?.muscle??preview
  return <div className="ra-anatomy">
    {poses.map((regions,view)=>{
      const local=id+view
      const paint=(name:string)=>'url(#'+local+name+')'
      const focus=(event:KeyboardEvent<SVGGElement>,muscle:Muscle,i:number)=>{
        if(event.key===' '||event.key==='Enter'){
          event.preventDefault()
          if(!event.repeat)onSelect(muscle)
          return
        }
        let next=i
        switch(event.key){
          case 'ArrowDown':case 'ArrowRight':next=(i+1)%regions.length;break
          case 'ArrowUp':case 'ArrowLeft':next=(i+regions.length-1)%regions.length;break
          case 'Home':next=0;break
          case 'End':next=regions.length-1;break
          default:return
        }
        event.preventDefault()
        event.currentTarget.ownerSVGElement?.querySelectorAll<SVGGElement>('[role="button"]')[next]?.focus()
      }
      return <figure className="ra-pose" key={view}>
        <svg viewBox="-114 -3 228 455" role="group" aria-label={'Mišići '+caption(view)}>
          <defs>
            <radialGradient id={local+'steel'} cx=".39" cy=".2" r=".92">
              <stop stopColor="#d7dbe0"/><stop offset=".48" stopColor="#b1b8c2"/><stop offset="1" stopColor="#727d8a"/>
            </radialGradient>
            <radialGradient id={local+'light'} cx=".36" cy=".17" r=".94">
              <stop stopColor="#bebfc5"/><stop offset=".64" stopColor="#8993a0"/><stop offset="1" stopColor="#666f7b"/>
            </radialGradient>
            <radialGradient id={local+'hot'} cx=".36" cy=".17" r=".97">
              <stop stopColor="#ff9b57"/><stop offset=".54" stopColor="#ff622c"/><stop offset="1" stopColor="#ed4717"/>
            </radialGradient>
            <radialGradient id={local+'warm'} cx=".36" cy=".17" r=".97">
              <stop stopColor="#ffdfc5"/><stop offset=".54" stopColor="#ffb182"/><stop offset="1" stopColor="#ed804d"/>
            </radialGradient>
            <radialGradient id={local+'ground'}>
              <stop stopColor="#07090e" stopOpacity=".32"/><stop offset="1" stopColor="#07090e" stopOpacity="0"/>
            </radialGradient>
          </defs>
          <ellipse cx="0" cy="444" rx="77" ry="7" fill={paint('ground')}/>
          <Structure rear={!!view}/>
          {[true,false].map(touchPadding=><g key={touchPadding?'targets':'surface'} aria-hidden={touchPadding||undefined}>
          {regions.map(([muscle,...pieces],i)=>{
            const active=selected===muscle
            const lit=highlight===muscle
            const handlers={
              onPointerEnter:(e:PointerEvent<SVGGElement>)=>{if(e.pointerType!=='touch')setHover({view,muscle})},
              onPointerLeave:()=>setHover(undefined),
              onClick:()=>onSelect(muscle)
            }
            // Pad narrow targets underneath the visible paths. An actual muscle
            // always wins over a nearby region's invisible touch margin.
            if(touchPadding)return <g key={muscle} className="ra-hit" {...handlers}>
              {sides.map(side=><path key={side} transform={'scale('+side+' 1)'} d={pieces.join(' ')}/>)}
            </g>
            const paths=pieces.map((path,index)=><path key={index} d={path}/>)
            const point=!view&&muscle==='Listovi'?[19,342]:focalPoints[muscle]
            return <g key={muscle} className="ra-region" data-active={active}
              fill={paint(active?'hot':lit?'warm':'steel')}>
              <g {...handlers}>
                {point&&paths}
                <g role="button" aria-pressed={active} data-muscle={muscle} aria-label={muscle+' · '+caption(view)}
                  tabIndex={(regions.some(([m])=>m===selected)?active:i===0)?0:-1}
                  onFocus={e=>{if(e.currentTarget.matches(':focus-visible'))setHover({view,muscle})}}
                  onBlur={()=>setHover(undefined)} onKeyDown={e=>focus(e,muscle,i)}>
                  {point?<circle cx={point[0]} cy={point[1]} r={5} fill="transparent" stroke="none"/>:paths}
                </g>
              </g>
              <g aria-hidden="true" transform="scale(-1 1)" {...handlers}>{paths}</g>
            </g>
          })}
          </g>)}
          <path pointerEvents="none" fill={paint('light')} d={head}/>
          {!view&&<path pointerEvents="none" fill="#262b37" opacity=".14" d="M-17 26L-8 43L0 49L9 43L17 26L15 43L6 52Q0 55 -6 52L-15 43Z"/>}
        </svg>
        <figcaption className={hover?.view===view?'ra-over':''}>{hover?.view===view?hover.muscle:captions[view]}</figcaption>
      </figure>
    })}
  </div>
}

// Two paths per side keep hundreds of thumbnails lightweight.
const iconParts=new Map<Muscle,string>()
for(const regions of poses)for(const [muscle,...pieces] of regions){
  if(muscle==='Listovi'||!iconParts.has(muscle))iconParts.set(muscle,pieces.join(' '))
}
export const MuscleIcon=memo(function MuscleIcon({muscle}:{muscle:Muscle}){
  return <svg className="ra-icon" viewBox="-134 -4 268 456" width="36" height="48" aria-hidden="true">
    <path d={head}/>
    {sides.map(side=><g key={side} transform={'scale('+side+' 1)'}>
      <path d={figure}/><path className="ra-mark" d={iconParts.get(muscle)}/>
    </g>)}
  </svg>
})
