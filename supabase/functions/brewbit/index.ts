// Publiczny odczyt. Własny nagłówek Authorize chroni zapis.
const cors = {
  "Access-Control-Allow-Origin":"*",
  "Access-Control-Allow-Methods":"GET, POST, OPTIONS",
  "Access-Control-Allow-Headers":"content-type, authorize",
  "Cache-Control":"no-store"
}
function reply(data: unknown, status=200) {
  return Response.json(data, {status, headers:cors})
}
Deno.serve(async (req: Request) => {
  if(req.method==="OPTIONS") return new Response(null,{headers:cors})
  const write=req.method==="POST"
  if(!write && req.method!=="GET") return reply({error:"method"},405)
  const token=Deno.env.get("BREW_TOKEN")
  if(write && (!token || req.headers.get("Authorize")!==token))
    return reply({error:"token"},403)
  try {
    const key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ||
      JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default
    if(!key) return reply({error:"key"},500)
    const base=Deno.env.get("SUPABASE_URL")+"/rest/v1/"
    const headers=new Headers({apikey:key})
    if(key.startsWith("eyJ")) headers.set("Authorization","Bearer "+key)
    if(!write) {
      if (new URL(req.url).searchParams.get("view")==="history") {
        const history=await fetch(base+"brew_history?select=player,score,played_at,game_number&order=game_number.desc&limit=50",{headers})
        return history.ok ? reply(await history.json()) : reply({error:"history"},502)
      }
      const r=await fetch(base+"brew_ranking?select=player,score,games&order=score.desc,player.asc&limit=100",{headers})
      return r.ok ? reply(await r.json()) : reply({error:"ranking"},502)
    }
    const raw=await req.text()
    if(raw.length>1024) return reply({error:"size"},413)
    const d=JSON.parse(raw)
    const player=d?.id ?? d?.ID ?? d?.playerId ?? d?.player_id ?? d?.identyfikator
    const score=d?.score ?? d?.wynik ?? d?.result ?? d?.points
    if(typeof player!=="string" || !player || /[^ -~]|[|]/.test(player)
       || !Number.isSafeInteger(score) || (player+"|"+score).length>19)
      return reply({error:"format"},400)
    if(d.game_id!==undefined && (typeof d.game_id!=="string" ||
      !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(d.game_id)))
      return reply({error:"uuid"},400)
    headers.set("Content-Type","application/json")
    headers.set("Prefer","resolution=ignore-duplicates,return=minimal")
    const r=await fetch(base+"brew_scores?on_conflict=game_id",{
      method:"POST",headers,body:JSON.stringify({player,score,game_id:d.game_id})
    })
    return r.ok ? reply({ok:true}) : reply({error:"database"},502)
  } catch(e) { return reply({error:e instanceof SyntaxError?"json":"server"},e instanceof SyntaxError?400:500) }
})
