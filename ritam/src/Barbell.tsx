import { memo, useId } from 'react'

// Radius, thickness and rubber colour. The sleeve on the left faces the viewer.
const plateStyle: Record<number, [number, number, string]> = {
  25: [100, 24, '#ce2635'],
  20: [100, 22, '#1c5bd4'],
  15: [100, 21, '#e1ab0d'],
  10: [100, 17, '#178e62'],
  5: [68, 14, '#d1d1cb'],
  2.5: [50, 12, '#303139'],
  1.25: [36, 9, '#d4d7da'],
}

function dimensions(kg: number) {
  const [radius, width, colour] = plateStyle[kg] ?? [kg < 1 ? 28 : kg < 5 ? 43 : 85, 9, '#626770']
  return { kg, radius, width, colour }
}

export const Barbell = memo(function Barbell({ plates }: { plates: number[] }) {
  const prefix = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const ref = (id: string) => 'url(#' + prefix + id + ')'
  const discs = plates.map(dimensions)
  const thickness = discs.reduce((sum, disc) => sum + disc.width, 0)
  const back = 245 + Math.min(20, Math.max(0, discs.length - 3) * 5)
  const end = Math.max(27, 91 - Math.max(0, discs.length - 4) * 9)
  const scale = Math.min(1, (back - end - 38) / Math.max(1, thickness))
  const front = back - thickness * scale

  function tube(x: number, radius: number, width: number, fill: string) {
    return <path d={`M${x} ${-radius}h${width}a${radius * .54} ${radius} 0 0 1 0 ${2 * radius}H${x}Z`} fill={fill} />
  }
  function metal(x: number, radius: number, width: number, ribbed = false) {
    return <g>
      {tube(x, radius, width, ref('metal'))}
      {ribbed && tube(x, radius, width, ref('rib'))}
      <ellipse cx={x} rx={.54 * radius} ry={radius} fill={ref('end')} stroke="#d3d4d7" strokeWidth=".5"/>
    </g>
  }

  let x = back
  const stack = discs.map(({ kg, radius: r, width, colour }, index) => {
    x -= width * scale
    const arc = r * .68
    return <g key={index + '-' + kg} className="rt-plate">
      {tube(x, r, width * scale, colour)}
      {tube(x, r, width * scale, ref('edge'))}
      <g transform={`translate(${x} 0) scale(.54 1)`} fill="none">
        <circle r={r} fill={colour} stroke="#08090c33"/>
        <circle r={r - 1} fill={ref('face')} stroke="#ffffff39" strokeWidth="1.3"/>
        <circle r={r - 4} stroke="#00000030"/>
        <circle r={r - 6} stroke="#ffffff25" strokeWidth="1.2"/>
        {r > 60 && <>
          <circle r={r * .87} fill="#00000012" stroke="#00000045" strokeWidth="1.2"/>
          <circle r={r * .85} stroke="#ffffff36" strokeWidth="1.2"/>
          <circle r={r * .52} fill="#00000014" stroke="#ffffff2a"/>
          <circle r={r * .48} stroke="#00000035"/>
          <g fill={kg === 5 || kg === 15 ? '#202124' : '#f3f4f6'} opacity=".95"
             fontFamily="Archivo Variable, Arial, sans-serif" fontSize={r * .166} fontWeight="900" textAnchor="middle">
            {[...'RITAM'].map((letter, i) => <text key={letter} transform={'rotate(' + ((i - 2) * 14) + ')'} y={-arc}>{letter}</text>)}
            {[-90, 90].map(deg => <text key={deg} transform={'rotate(' + deg + ')'} y={-arc + r * .08} fontSize={r * .215}>{kg.toLocaleString('hr-HR')}</text>)}
            <text transform="rotate(180)" y={-arc} fontSize={r * .116} letterSpacing="2">K G</text>
          </g>
        </>}
        <circle r={Math.min(34, r * .67)} fill={ref('end')} stroke="#12131799" strokeWidth="1.5"/>
        <circle r={Math.min(29, r * .58)} fill="#242528" stroke="#17181a"/>
      </g>
    </g>
  })

  return <svg className="rt-barbell" viewBox="0 0 440 224" aria-hidden="true" style={{ width:'100%', height:'auto', display:'block' }}>
    <defs>
      <linearGradient id={prefix + 'metal'} x2="0" y2="1">
        <stop stopColor="#686a70"/><stop offset=".08" stopColor="#cfd0d3"/><stop offset=".18" stopColor="#fff"/>
        <stop offset=".24" stopColor="#ced0d4"/><stop offset=".48" stopColor="#676971"/><stop offset=".57" stopColor="#28292d"/>
        <stop offset=".76" stopColor="#54565d"/><stop offset=".91" stopColor="#9d9fa3"/><stop offset="1" stopColor="#333338"/>
      </linearGradient>
      <radialGradient id={prefix + 'end'} cx=".2" cy=".2" r="1">
        <stop stopColor="#fbfbfa"/><stop offset=".53" stopColor="#8f949b"/><stop offset="1" stopColor="#47484e"/>
      </radialGradient>
      <linearGradient id={prefix + 'edge'} x2="0" y2="1">
        <stop stopColor="#fff" stopOpacity=".8"/><stop offset=".04" stopColor="#fff" stopOpacity=".28"/>
        <stop offset=".21" stopColor="#fff" stopOpacity="0"/><stop offset=".36" stopOpacity=".1"/>
        <stop offset=".61" stopOpacity=".43"/><stop offset=".83" stopOpacity=".68"/>
        <stop offset=".95" stopOpacity=".49"/><stop offset="1" stopOpacity=".8"/>
      </linearGradient>
      <linearGradient id={prefix + 'face'} x1=".2" y1="0" x2=".8" y2="1">
        <stop stopColor="#fff" stopOpacity=".25"/><stop offset=".34" stopColor="#fff" stopOpacity="0"/>
        <stop offset=".77" stopOpacity=".35"/><stop offset="1" stopOpacity=".64"/>
      </linearGradient>
      <pattern id={prefix + 'knurl'} width="3" height="3" patternUnits="userSpaceOnUse">
        <path d="M0 0 3 3 M0 3 3 0" fill="none" stroke="#18181c" strokeOpacity=".68" strokeWidth=".58"/>
      </pattern>
      <pattern id={prefix + 'rib'} width="1.7" height="2" patternUnits="userSpaceOnUse">
        <path d="M.8 0v2" stroke="#000" strokeOpacity=".33" strokeWidth=".5"/>
      </pattern>
      <radialGradient id={prefix + 'shadow'}><stop stopOpacity=".85"/><stop offset="1" stopOpacity="0"/></radialGradient>
    </defs>
    <ellipse cx="211" cy={discs.some(d => d.radius > 80) ? 210 : 173} rx="131" ry="11" fill={ref('shadow')}/>
    <g transform="rotate(-13 220 111) translate(0 110)">
      {metal(back, 6.8, 650)}
      {tube(back + 74, 6.8, 98, ref('knurl'))}
      {tube(back + 178, 6.8, 400, ref('knurl'))}
      {metal(back, 19, 10)}
      {metal(back - 6, 17, 7)}
      {stack}
      {metal(end, 12.5, front - end + 1, true)}
      <ellipse cx={end} rx="5.6" ry="10.6" fill="#141519"/>
      <ellipse cx={end} rx="4.3" ry="8.1" fill="#35363c" stroke="#96999d" strokeWidth=".7"/>
      <path d={'M' + (end - 2.1) + ' 3l2.2-6h1.7l-2.1 6z'} fill="#ff6a30"/>
    </g>
  </svg>
})
