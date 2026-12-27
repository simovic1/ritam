import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {extname} from 'node:path'
const types={'.html':'text/html;charset=utf-8','.js':'text/javascript;charset=utf-8','.svg':'image/svg+xml','.css':'text/css;charset=utf-8','.woff2':'font/woff2','.webmanifest':'application/manifest+json','.png':'image/png'}
const port=Number(process.env.PORT||4173)
const site=new URL('./dist/',import.meta.url)
createServer(async(req,res)=>{
  try{
    const path=new URL(req.url,'http://127.0.0.1').pathname
    const file=path==='/'?'index.html':path.slice(1)
    if(!/^(assets\/)?[a-zA-Z0-9._-]+$/.test(file)||!Object.hasOwn(types,extname(file)))throw Error()
    const content=await readFile(new URL(file,site))
    res.writeHead(200,{'Content-Type':types[extname(file)],'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; connect-src 'self' https://wger.de; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"})
    res.end(content)
  }catch{res.writeHead(404);res.end()}
}).listen(port,'127.0.0.1',()=>console.log('Ritam http://127.0.0.1:'+port))
