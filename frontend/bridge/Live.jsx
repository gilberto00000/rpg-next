import {useState,useEffect} from "react"
import {useQuery,useQueryClient} from "@tanstack/react-query"
import {Bell,MessagesSquare,X,Send,UsersRound,Pin,Radio} from "lucide-react"
import {toast} from "sonner"
import {request} from "./client"
import {useLive} from "./realtime"
import {useTable,useRolls,useActiveCombat,useTableCharacters} from "@/hooks/useTableData"
import {RollHistory} from "@/components/dice/RollHistory"
const channels=["geral","narrativa","fora","combate","mestre","privado"]
const types=["texto","imagem","dados","ficha","habilidade","item","condição","cenário","narrativa"]
function Notices({data}){
 const cache=useQueryClient()
 const [filter,setFilter]=useState("")
 const update=async patch=>{
   try{cache.setQueryData(["notices"],await request("notices/","PATCH",patch))}
   catch(e){toast.error(e.message)}
 }
 if(!data)return null
 return <div className="space-y-3">
 <button onClick={()=>update({all:true})}>Marcar todas como lidas</button>
 <select className="arcane-field" value={filter} onChange={e=>setFilter(e.target.value)}><option value="">Todas as categorias</option>{["character","session","private","mention","security","mission","invite"].map(k=><option key={k}>{k}</option>)}</select>
 {filter&&<button onClick={()=>update({muted:data.muted.includes(filter)?data.muted.filter(x=>x!==filter):[...data.muted,filter]})}>{data.muted.includes(filter)?"Reativar":"Silenciar"} categoria</button>}
 {data.items.filter(n=>!filter||filter===n.category).map(n=><div key={n.id} className="panel p-3">
 <a href={n.link} className={n.read?"text-muted-foreground":"font-semibold"} onClick={()=>update({id:n.id})}>{n.label}</a>
 <div className="flex gap-3 text-xs mt-2">{!n.read&&<button onClick={()=>update({id:n.id})}>Lida</button>}<button onClick={()=>update({id:n.id,delete:true})}>Excluir</button></div></div>)}
 {!data.items.length&&<p>Nenhum aviso por enquanto.</p>}</div>
}
function People({table,live,user}){
 const {data:chars=[]}=useTableCharacters(table.id)
 const roster=[{user_id:table.created_by_id,name:table.gm_name},...table.member_info||[]]
 return <div className="space-y-4">
 <select aria-label="Personagem ativo" className="arcane-field" onChange={e=>live.send({character:e.target.value})}><option value="">Sem personagem ativo</option>{chars.filter(c=>c.created_by_id===user.id).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>
 {roster.map(p=>{const info=live.people.find(row=>row.uid===p.user_id);return <div key={p.user_id} className="panel p-3">{p.name} {p.user_id===table.created_by_id?"· Mestre":""}<p className="text-xs text-muted-foreground">{info?.state||"Offline"} {info?.character} {info&&new Date(info.last*1000).toLocaleTimeString("pt-BR")}</p></div>})}</div>
}

function Chat({table,user,live}){
 const cache=useQueryClient()
 const root="chat/"+table.id+"/"
 const [channel,select]=useState("geral"),[recipients,setRecipients]=useState([]),[q,search]=useState(""),[pinned,pin]=useState(false)
 const [body,write]=useState(""),[editing,edit]=useState(null),[reply,respond]=useState(null),[kind,type]=useState("texto"),[busy,setBusy]=useState(false)
 const [older,setOlder]=useState([]),[custom,setCustom]=useState("")
 const gm=table.created_by_id===user.id
 const roster=[{user_id:table.created_by_id,name:table.gm_name},...(table.member_info||[])].filter(p=>p.user_id!==user.id)
 const url=root+"?"+new URLSearchParams({channel,q,pinned:pinned?"1":"0"})
 const {data:recent=[],isError}=useQuery({queryKey:["chat",table.id,channel,q,pinned],queryFn:()=>request(url)})
 const {data:all=[]}=useQuery({queryKey:["chat",table.id,"index"],queryFn:()=>request(root)})
 const items=[...new Map([...recent,...older].map(m=>[m.id,m])).values()]
 const choices=[...new Set([...channels,...all.map(m=>m.channel),...Object.keys(live.counts),channel])]
 useEffect(()=>{setOlder([])},[url])
 useEffect(()=>{if(live.counts[channel])live.read(channel)},[live,channel])
 function switchTo(c){select(c);respond(null);edit(null);setRecipients([]);write("");type("texto")}
 async function patch(m,values){
    await request(root+m.id+"/","PATCH",values)
    setOlder([]);cache.invalidateQueries({queryKey:["chat",table.id]})
 }
 async function send(e){
    e.preventDefault();setBusy(true)
    try{
      if(editing)await patch(editing,{body})
      else await request(root,"POST",{body,kind,channel,nonce:crypto.randomUUID(),reply:reply?.id,recipients,mentions:roster.filter(p=>body.includes("@"+p.name)).map(p=>p.user_id)})
      write("");respond(null);edit(null);setOlder([]);cache.invalidateQueries({queryKey:["chat",table.id]})
    }catch(err){toast.error(err.message)}finally{setBusy(false)}
 }
 return <div className="space-y-3">
 <div className="flex gap-2"><select className="arcane-field" aria-label="Canal" value={channel} onChange={e=>switchTo(e.target.value)}>{choices.map(c=><option key={c} value={c}>{c} {live.counts[c]||""}</option>)}</select>
 <button onClick={()=>live.mute(channel)}>{live.muted.includes(channel)?"Reativar":"Silenciar"}</button></div>
 <details><summary>Novo canal</summary><input className="arcane-field" value={custom} onChange={e=>setCustom(e.target.value)} maxLength={50} placeholder="Nome do canal"/><button disabled={!custom.trim()} onClick={()=>switchTo("#"+custom.trim())}>Usar canal</button></details>
 {(channel==="privado"||channel.startsWith("#"))&&<fieldset className="space-y-2"><legend>{channel==="privado"?"Destinatários":"Sem seleção, todos recebem"}</legend>{roster.map(p=><label key={p.user_id} className="block"><input type="checkbox" checked={recipients.includes(p.user_id)} onChange={e=>setRecipients(e.target.checked?[...recipients,p.user_id]:recipients.filter(id=>id!==p.user_id))}/> {p.name}</label>)}</fieldset>}
 <form onSubmit={send} className="space-y-2">
 {(editing||reply)&&<button type="button" onClick={()=>{edit(null);respond(null);write("")}}>{editing?"Editando":"Respondendo a "+reply.author} · cancelar</button>}
 <div className="flex gap-1"><select aria-label="Tipo de mensagem" className="arcane-field" disabled={!!editing} value={kind} onChange={e=>type(e.target.value)}>{types.map(k=><option key={k}>{k}</option>)}</select>
 <select className="arcane-field" aria-label="Mencionar" value="" onChange={e=>write(body+"@"+e.target.value+" ")}><option value="">@ mencionar</option>{roster.map(p=><option key={p.user_id}>{p.name}</option>)}</select></div>
 {kind==="imagem"&&<input type="file" accept="image/*" onChange={async e=>{const data=new FormData();data.append("file",e.target.files[0]);try{write((await request("upload/","POST",data)).file_url)}catch(e){toast.error(e.message)}}}/>}
 <textarea className="arcane-field" placeholder="Mensagem" required maxLength={3000} value={body} onChange={e=>{write(e.target.value);if(channel==="geral")live.send({typing:true})}}/>
 <button className="flex items-center justify-center gap-2 bg-primary text-primary-foreground w-full rounded-xl p-2" disabled={busy}><Send size={16}/> Enviar</button>
 </form>
 {channel==="geral"&&live.people.filter(p=>p.uid!==user.id&&p.typing>Date.now()/1000).map(p=><small key={p.uid}>{p.name} está digitando…</small>)}
 <div className="flex gap-2"><input type="search" placeholder="Buscar no histórico" className="arcane-field" value={q} onChange={e=>search(e.target.value)}/><button aria-label="Fixadas" aria-pressed={pinned} onClick={()=>pin(!pinned)}><Pin size={18} className={pinned?"text-primary":""}/></button></div>
 {isError&&<p>Erro ao buscar histórico.</p>}
 {items.map(m=><article className="panel p-3 break-words" key={m.id}>
 <strong>{m.pinned?"★ ":""}{m.author}</strong> <small>{m.kind} · {new Date(m.created).toLocaleTimeString("pt-BR")}</small>
 {m.reply&&<blockquote className="border-l pl-2 text-xs">{items.find(x=>x.id===m.reply)?.body||"Resposta"}</blockquote>}
 {m.kind==="imagem"?<img alt="Imagem compartilhada" src={m.body}/>:<p className="whitespace-pre-wrap">{m.body}</p>}
 <div className="flex flex-wrap gap-2 text-xs mt-2 text-primary">
 <button onClick={()=>{respond(m);edit(null);setRecipients(m.recipients.filter(id=>id!==user.id))}}>Responder</button>
 {gm&&<button onClick={()=>patch(m,{pinned:!m.pinned})}>{m.pinned?"Desafixar":"Fixar"}</button>}
 {m.sender===user.id&&m.kind==="texto"&&<button onClick={()=>{edit(m);respond(null);write(m.body);type("texto")}}>Editar</button>}
 {(gm||m.sender===user.id)&&<button onClick={()=>patch(m,{deleted:true})}>Excluir</button>}</div></article>)}
 {recent.length===40&&<button onClick={async()=>setOlder([...older,...await request(url+"&before="+encodeURIComponent(items.at(-1).created))])}>Carregar anteriores</button>}
 </div>
}
function History({id,rolls}){
 const {data:dice=[]}=useRolls(id)
 const {data:combat}=useActiveCombat(id)
 return rolls?<RollHistory rolls={dice}/>:<div>{combat?.log?.map((e,i)=><p key={i}>{e.text}</p>)||"Nenhum combate ativo."}</div>
}
export function Live({tableId,user}){
 const live=useLive(tableId,user.id)
 const {data:table}=useTable(tableId)
 const [tab,open]=useState("")
 const {data:notes}=useQuery({queryKey:["notices"],queryFn:()=>request("notices/")})
 const unread=Object.entries(live.counts).reduce((n,[k,v])=>n+(live.muted.includes(k)?0:v),0)
 return <div className="fixed bottom-4 right-4 z-40 text-sm max-w-[94vw]">
 {tab&&<aside className="panel bg-card shadow-2xl mb-2 p-4 overflow-auto max-w-[94vw] max-h-[78dvh]" style={{resize:"both",width:390,height:"72dvh",minWidth:"min(300px,85vw)",direction:"rtl"}}>
 <div dir="ltr">
 <nav className="flex items-center gap-3 flex-wrap pb-4">
 {(tableId?["Chat","Pessoas","Dados","Combate","Avisos"]:["Avisos"]).map(k=><button key={k} onClick={()=>open(k)} className={tab===k?"text-primary font-semibold":""}>{k}</button>)}
 <button aria-label="Fechar painel" onClick={()=>open("")}><X size={16}/></button></nav>
 {tab==="Avisos"?<Notices data={notes}/>:table&& (tab==="Chat"?<Chat table={table} user={user} live={live}/>:tab==="Pessoas"?<People table={table} user={user} live={live}/>:<History id={tableId} rolls={tab==="Dados"}/>)}
 </div></aside>}
 <div className="flex items-center gap-3 rounded-full bg-card border shadow-lg px-4 py-2 w-fit ml-auto">
 <Radio size={15} className={live.status==="Online"?"text-emerald-500":"animate-pulse text-amber-500"}/>{live.status}
 {tableId&&<><button className="flex gap-1" onClick={()=>open("Pessoas")} aria-label="Participantes"><UsersRound size={18}/>{live.people.length}</button><button className="flex gap-1" aria-label="Abrir chat" onClick={()=>open("Chat")}><MessagesSquare size={18}/>{unread||""}</button></>}
 <button className="flex gap-1" aria-label="Notificações" onClick={()=>open("Avisos")}><Bell size={18}/>{notes?.unread||""}</button>
 </div></div>
}
