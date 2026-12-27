import type { Equipment } from './model'
import type { LibraryItem, Muscle } from './catalog'

// wger's public exerciseinfo feed. Only a small metadata subset passes into
// the editor. Descriptions, image/video URLs and the server's next URL are
// never rendered, requested separately, cached by Ritam or copied into data.
const endpoint = 'https://wger.de/api/v2/exerciseinfo/'
const pageSize = 12
const languages = { hr: 22, en: 2 }

const muscles = new Map<string, Muscle>([
  ['Anterior deltoid', 'Ramena'], ['Biceps brachii', 'Biceps'],
  ['Biceps femoris', 'Stražnja loža'], ['Gastrocnemius', 'Listovi'],
  ['Gluteus maximus', 'Gluteusi'], ['Latissimus dorsi', 'Široki leđni'],
  ['Obliquus externus abdominis', 'Kosi trbušni'], ['Pectoralis major', 'Prsa'],
  ['Quadriceps femoris', 'Kvadricepsi'], ['Rectus abdominis', 'Trbuh'],
  ['Soleus', 'Listovi'], ['Trapezius', 'Trapez'], ['Triceps brachii', 'Triceps'],
])
const equipment = new Map<string, Equipment>([
  ['Barbell', 'šipka'], ['SZ-Bar', 'ostalo'], ['Dumbbell', 'bučice'],
  ['Cable machine', 'sprava'], ['none (bodyweight exercise)', 'vlastita težina'],
  ['Kettlebell', 'ostalo'], ['Resistance band', 'ostalo'], ['Swiss Ball', 'ostalo'],
])
const accessory = new Set(['Bench', 'Incline bench', 'Gym mat'])
const licenses = new Map([
  ['CC-BY-SA 3', 'https://creativecommons.org/licenses/by-sa/3.0/'],
  ['CC-BY-SA 4', 'https://creativecommons.org/licenses/by-sa/4.0/'],
  ['CC-BY 4', 'https://creativecommons.org/licenses/by/4.0/'],
  ['CC0', 'https://creativecommons.org/publicdomain/zero/1.0/'],
  ['ODbL', 'https://opendatacommons.org/licenses/odbl/'],
])
export const licenseUrl = (label?: string) => licenses.get(label ?? '')

export type RemoteItem = Pick<LibraryItem, 'name' | 'id'> & Partial<LibraryItem>
interface Row { [key: string]: unknown }
const record = (value: unknown): value is Row => typeof value === 'object' && value !== null && !Array.isArray(value)
const rows = (value: unknown): Row[] => Array.isArray(value) ? value.filter(record) : []
const text = (value: unknown) => typeof value === 'string' ? value.trim() : ''
const unique = <T>(list: T[]) => [...new Set(list)]
function one<T>(values: (T | undefined)[]) {
  const distinct = unique(values)
  return distinct.length === 1 ? distinct[0] : undefined
}

export function remoteItem(data: unknown): RemoteItem | undefined {
  if (!record(data) || typeof data.id !== 'number' || !Number.isSafeInteger(data.id) || data.id < 1) return
  const translations = rows(data.translations)
  const hr = translations.find(t => t.language === languages.hr)
  const en = translations.find(t => t.language === languages.en)
  const name = text(hr?.name) || text(en?.name)
  const license = record(data.license) ? text(data.license.short_name) : ''
  if (!name || !licenseUrl(license)) return

  const authors = unique([data, hr, en].flatMap(entry => {
    if (!entry) return []
    return [entry.license_author, ...(Array.isArray(entry.author_history) ? entry.author_history : [])]
  }).map(text).filter(Boolean))

  const tools = rows(data.equipment).map(e => text(e.name)).filter(n => !accessory.has(n))
  const gear = one(tools.map(n => equipment.get(n)))
  const primary = one(rows(data.muscles).map(m => muscles.get(text(m.name))))
  const secondary = unique(rows(data.muscles_secondary).map(m => muscles.get(text(m.name)))
    .filter((name): name is Muscle => !!name && name !== primary))
  return {
    id: 'wger-' + data.id, name, en: text(en?.name), aliases: [],
    ...(gear && {equipment: gear}), ...(primary && {muscle: primary}), secondary,
    source: endpoint + data.id + '/', attribution: authors.join(', ') || 'wger', license,
  }
}

export async function searchWger(term: string, offset: number, signal: AbortSignal) {
  const name = term.trim()
  if (name.length < 2 || name.length > 100) throw Error('Upiši naziv vježbe od 2 do 100 znakova.')
  if (globalThis.navigator?.onLine === false) throw Error('Nema veze s internetom. Nastavi u lokalnoj biblioteci.')
  const url = new URL(endpoint)
  url.search = new URLSearchParams({
    name__search: name, language__code: 'hr,en', limit: String(pageSize), offset: String(offset),
  }).toString()
  const unavailable = 'Pretraživanje na wgeru trenutačno nije dostupno. Pokušaj ponovno ili koristi lokalnu biblioteku.'
  let payload: unknown
  try {
    const response = await fetch(url, {
      signal, referrerPolicy: 'no-referrer', credentials: 'omit', cache: 'no-store', redirect: 'error',
      headers: {Accept: 'application/json'},
    })
    if (!response.ok) throw Error()
    payload = await response.json()
  } catch {
    throw Error(unavailable)
  }
  if (!record(payload) || !Array.isArray(payload.results)) throw Error(unavailable)
  const items = payload.results.map(remoteItem).filter((x): x is RemoteItem => !!x)
  return {items, next: payload.next && payload.results.length > 0 ? offset + payload.results.length : undefined}
}
