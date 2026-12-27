import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { crc32,deflateSync } from 'node:zlib'
import { createHash } from 'node:crypto'

const dist = fileURLToPath(new URL('./dist/', import.meta.url))

// Keep the full square opaque. The device supplies its own corner mask.
const uint = n => {const a=Buffer.alloc(4);a.writeUInt32BE(n);return a}
function chunk(type, data) {
  const block=Buffer.concat([Buffer.from(type),data])
  return Buffer.concat([uint(data.length),block,uint(crc32(block))])
}
function icon(size, maskable=false) {
  const stride = size*3+1
  const pixels = Buffer.alloc(size*stride)
  // Match ritam.svg, leaving extra room within the Android safe circle.
  const scale = 64 / (size*(maskable ? .94 : 1.14))
  const samples = 4
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    let hits = 0
    for(let row=0;row<samples;row++){
      const v = 32 + (y+(row+.5)/samples-size/2)*scale
      if(v<18 || v>=46) continue
      for(let col=0;col<samples;col++){
        const u = 32 + (x+(col+.5)/samples-size/2)*scale
        const a = u-22+(v-18)*10/28
        if(a>=0 && a<30 && a%11<8) hits++
      }
    }
    const coverage = hits/(samples*samples)
    const i = y*stride+1+x*3
    pixels[i] = Math.round(24+(255-24)*coverage)
    pixels[i+1] = Math.round(25+(98-25)*coverage)
    pixels[i+2] = Math.round(28+(44-28)*coverage)
  }
  const name = (maskable ? 'ritam-maskable-' : 'ritam-')+size+'.png'
  writeFileSync(join(dist,name),Buffer.concat([
    Buffer.from('89504e470d0a1a0a','hex'),
    chunk('IHDR',Buffer.concat([uint(size),uint(size),Buffer.from([8,2,0,0,0])])),
    chunk('IDAT',deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))
  ]))
}
for(const size of [180,192,512]) icon(size)
icon(512,true)

const files = readdirSync(dist,{recursive:true,withFileTypes:true})
  .filter(entry=>entry.isFile())
  .map(entry=>relative(dist,join(entry.parentPath,entry.name)).split(sep).join('/'))
  .filter(path=>path!=='sw.js')
  .sort()
const hash=createHash('sha256')
for(const file of files){
  const content = readFileSync(join(dist,file))
  hash.update(JSON.stringify([file,content.length])).update(content)
}
const worker=readFileSync(new URL('./worker.js',import.meta.url),'utf8')
hash.update(worker)
writeFileSync(join(dist,'sw.js'),'const CACHE="ritam-'+hash.digest('hex').slice(0,16)+'", FILES='+JSON.stringify(files)+';\n'+worker)
