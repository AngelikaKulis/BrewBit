// Otwarcie pliku dwuklikiem uruchamia pokaz. Serwer HTTP korzysta z docs/api.txt.
const $ = s => document.querySelector(s)
const demo = location.protocol === 'file:' || location.search === '?demo'
const sample = [[1,42,'07:37'],[1,95,'17:49'],[2,120,'17:50'],[3,75,'17:50'],[4,150,'17:50'],[5,-5,'17:52'],[2,60,'17:52'],[3,110,'17:52']]
const historyDemo = sample.map(([id,score,t],i)=>({game_number:i+1,player:'TEST0'+id,score,played_at:'16.12.2026 13:'+t})).reverse()
const rankDemo = [[4,150,1],[2,120,2],[3,110,2],[1,95,2],[5,-5,1]].map(([id,score,games])=>({player:'TEST0'+id,score,games}))
let page, endpoint, request, lastLeader, lastRecord
$('#mode').textContent = demo ? 'Demo · przykładowe dane' : 'Odświeżanie co 15 s'
function theme(dark) {
  document.documentElement.classList.toggle('night',dark)
  $('#theme').textContent=dark?'☀':'☾'
  $('#theme').title=dark?'Włącz tryb dzienny':'Włącz tryb nocny'
  $('#theme').setAttribute('aria-label',$('#theme').title)
  try {localStorage.setItem('brew-theme',dark?'night':'day')} catch {}
}
try {theme(localStorage.getItem('brew-theme')==='night')} catch {theme(false)}
$('#theme').onclick=()=>theme(!document.documentElement.classList.contains('night'))

// Dane graczy trafiają do komórek jako tekst.
function row(body,fields) {
  const tr=body.insertRow()
  for (const value of fields) tr.insertCell().textContent=value
  return tr
}
function trophy(i) {
  const icon=document.createElement('span')
  icon.className='trophy'
  icon.setAttribute('aria-hidden','true')
  icon.innerHTML='<svg viewBox="0 0 20 20" fill="'+['#f5b516','#adbac0','#ce793d'][i]+'"><path stroke="#62421b" d="M5 2h10v2h4v4h-2v2h-3v2h-2v2h-1v2h3v2H6v-2h3v-2H8v-2H6v-2H3V8H1V4h4zM5 6H3v2h2zm10 0v2h2V6z" fill-rule="evenodd"/><path fill="#fff9cd" d="M7 4h2v5H7z"/></svg>'
  return icon
}
function count(n,one,few,many) {
  return n+' '+(n===1?one:n%10>=2&&n%10<=4&&(n%100<12||n%100>14)?few:many)
}
function ranking(rows) {
  const top=rows[0]
  const stats=$('#stats').children
  stats[0].textContent=count(rows.length,'gracz','graczy','graczy')
  stats[1].textContent=count(rows.reduce((n,r)=>n+r.games,0),'gra','gry','gier')
  stats[2].textContent=top?'Rekord '+top.score+' pkt':'Rekord —'
  $('#heading').textContent=rows.length===100?'Pierwsza setka':'Wszyscy gracze'
  $('#notice').textContent=rows.length===100?'Statystyki dotyczą pierwszych 100 graczy.':top?'':'Kto zaparzy pierwszą kawę? Czekamy na wynik.'
  for(const [i,name] of ['first','second','third'].entries()){
    const step=$('.'+name), r=rows[i]
    step.querySelector('b').textContent=r?.player??'—'
    step.querySelector('span').textContent=r?r.score+' pkt':'Wolne'
    step.title=r?.player??''
    step.querySelector('.cup').style.visibility=r?'visible':'hidden'
  }
  if(top && lastLeader!==undefined && (lastLeader!==top.player||top.score>lastRecord)){
    $('.scene').classList.add('win')
    setTimeout(()=>$('.scene').classList.remove('win'),1600)
    $('#notice').textContent=top.score>lastRecord?'Nowy rekord! '+top.player:'Nowy lider! '+top.player
  }
  lastLeader=top?.player
  lastRecord=top?.score
  $('#players').replaceChildren()
  rows.forEach((r,i)=>{
    const tr=row($('#players'),[i+1,r.player,r.games,r.score])
    if(i<3) tr.cells[0].prepend(trophy(i))
  })
  $('#time').textContent=demo?'Dane demonstracyjne':'Ostatni odczyt · '+new Date().toLocaleTimeString('pl-PL')
}
function historyTable(rows) {
  $('#games').replaceChildren()
  $('#message').textContent=rows.length?'':'Brak rozgrywek.'
  rows.forEach(r=>row($('#games'),[r.game_number,r.player,r.score,r.played_at]))
}
async function read(p,signal){
  if(demo) return p==='ranking'?rankDemo:historyDemo
  if(!endpoint){
    const config=await fetch('api.txt',{cache:'no-store',signal})
    const url=(await config.text()).trim()
    if(!config.ok||!/^https:\/\/[a-z0-9-]+\.supabase\.co\/functions\/v1\/brewbit$/.test(url))
      throw Error('Sprawdź adres w docs/api.txt.')
    endpoint=url
  }
  const res=await fetch(endpoint+(p==='historia'?'?view=history':''),{signal,cache:'no-store'})
  if(!res.ok) throw Error('API zwróciło błąd '+res.status+'.')
  const rows=await res.json()
  if(!Array.isArray(rows)) throw Error('Nieznany format danych.')
  if(p==='historia'&&rows.some(r=>!r.played_at||!r.game_number))
    throw Error('Historia wymaga aktualizacji funkcji brewbit w Supabase.')
  return rows
}
async function refresh(){
  request?.abort()
  if(page==='gra') return
  const controller=request=new AbortController()
  const timer=setTimeout(()=>controller.abort(),9000)
  const isRank=page==='ranking'
  try{
    const rows=await read(page,controller.signal)
    if(controller!==request)return
    if(isRank) ranking(rows)
    else historyTable(rows)
    $('#status').textContent=demo?'Demo':'Online'
    $('#status').classList.toggle('live',!demo)
  } catch(e) {
    if(controller!==request)return
    $('#status').textContent='Brak danych'
    $('#status').classList.remove('live')
    $(isRank?'#notice':'#message').textContent=(e.name==='Error'?e.message:'Nie udało się pobrać danych.')+' Widoczne wyniki mogą być nieaktualne.'
  } finally {clearTimeout(timer)}
}
function navigate(){
  page=['historia','gra'].includes(location.hash.slice(1))?location.hash.slice(1):'ranking'
  for(const panel of document.querySelectorAll('section'))panel.hidden=panel.id!==page
  for(const link of document.querySelectorAll('nav a')){
    if(link.hash==='#'+page)link.setAttribute('aria-current','page')
    else link.removeAttribute('aria-current')
  }
  if(page==='gra') {
    $('#status').textContent=demo?'Demo':'Pomoc'
    $('#status').classList.remove('live')
  }
  window.scrollTo(0,0)
  refresh()
}
window.addEventListener('hashchange',navigate)
document.querySelectorAll('.refresh').forEach(button=>button.onclick=refresh)
setInterval(()=>{if(!document.hidden)refresh()},15000)
navigate()
