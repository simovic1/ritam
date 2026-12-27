import {afterEach, describe, expect, it, vi} from 'vitest'
import {licenseUrl, remoteItem, searchWger} from './wger'

const example = {
  id: 76,
  translations: [
    {language:2, name:'Test press', license_author: 'Tester', description:'ignore me'},
    {language:22, name:'Testni potisak', author_history: ['Tester','Drugi']},
    {language:1, name:'Test', license_author: 'Unrelated'},
  ],
  equipment: [{name:'Barbell'}, {name:'Bench'}],
  muscles: [{name:'Pectoralis major'}],
  muscles_secondary: [{name:'Triceps brachii'}, {name:'Anterior deltoid'}],
  license:{short_name:'CC-BY-SA 4', url:'https://example.invalid/'},
  images:[{image:'https://example.invalid/image'}],
}

afterEach(()=>vi.unstubAllGlobals())

describe('Dodatna pretraga wger',()=>{
  it('uzima hrvatski i engleski naziv te samo podatke za lokalni obrazac',()=>{
    expect(remoteItem(example)).toEqual({
      id:'wger-76',name:'Testni potisak',en:'Test press',aliases:[],equipment:'šipka',
      muscle:'Prsa',secondary:['Triceps','Ramena'],license:'CC-BY-SA 4',
      attribution:'Tester, Drugi',source:'https://wger.de/api/v2/exerciseinfo/76/',
    })
    expect(licenseUrl('CC-BY-SA 4')).toBe('https://creativecommons.org/licenses/by-sa/4.0/')
  })

  it('ostavlja nepoznata i dvosmislena polja za ručni unos',()=>{
    const item=remoteItem({...example,translations:[example.translations[0]],
      muscles:[{name:'Biceps brachii'},{name:'Trapezius'}],
      equipment:[{name:'Dumbbell'},{name:'Cable machine'}]})
    expect(item?.name).toBe('Test press')
    expect(item?.muscle).toBeUndefined()
    expect(item?.equipment).toBeUndefined()
    expect(item?.movement).toBeUndefined()
    expect(remoteItem({...example,id:'../../'})).toBeUndefined()
    expect(remoteItem({...example,license:{short_name:'unknown'}})).toBeUndefined()
    expect(remoteItem({...example,translations:[]})).toBeUndefined()
  })

  it('šalje samo upit i postavke pretrage, bez kolačića i drugih vanjskih zahtjeva',async()=>{
    const request=vi.fn().mockResolvedValue(Response.json({results:[example],next:'https://example.invalid/'}))
    vi.stubGlobal('fetch',request)
    const result=await searchWger(' Čučanj & bench ',0,new AbortController().signal)
    expect(result.items.length).toBe(1)
    expect(result.next).toBe(1)
    expect(request).toHaveBeenCalledTimes(1)
    const [url, options]=request.mock.calls[0]
    expect(url.origin).toBe('https://wger.de')
    expect(url.pathname).toBe('/api/v2/exerciseinfo/')
    expect(Object.fromEntries(url.searchParams)).toEqual({
      name__search:'Čučanj & bench',language__code:'hr,en',offset:'0',limit:'12',
    })
    expect(options).toMatchObject({credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store'})
  })

  it('bez veze i bez naziva ne šalje zahtjev',async()=>{
    const request=vi.fn()
    vi.stubGlobal('fetch',request)
    vi.stubGlobal('navigator',{onLine:false})
    await expect(searchWger('',0,new AbortController().signal)).rejects.toThrow('Upiši naziv')
    await expect(searchWger('Bench',0,new AbortController().signal)).rejects.toThrow('Nema veze')
    expect(request).not.toHaveBeenCalled()
  })

  it('prepoznaje pogreške poslužitelja i nevaljane odgovore',async()=>{
    const signal=new AbortController().signal
    vi.stubGlobal('fetch',vi.fn().mockResolvedValueOnce(new Response('',{status:429}))
      .mockResolvedValueOnce(Response.json({})).mockRejectedValueOnce(new TypeError()))
    for(let i=0;i<3;i++)await expect(searchWger('Bench',0,signal)).rejects.toThrow('nije dostupno')
  })
})
