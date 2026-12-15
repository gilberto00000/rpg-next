import {useEffect,useRef,useState} from "react"
import {useQueryClient} from "@tanstack/react-query"
import {request} from "./client"
import {toast} from "sonner"

type Participant={uid:string,name:string,state:string,gm:boolean,last:number,typing:number,character:string}
type Packet={id:string,event:string,table?:string,kind?:string,record?:string,version?:number,players?:Participant[],channel?:string}
type Signal={typing?:boolean,character?:string,away?:boolean}

export function useLive(tableId:string,user:string){
 const cache=useQueryClient()
 const [status,setStatus]=useState("Conectando")
 const [people,setPeople]=useState<Participant[]>([])
 const [counts,setCounts]=useState<Record<string,number>>({})
 const [muted,setMuted]=useState<string[]>([])
 const socket=useRef<WebSocket|null>(null)
 const send=(data:Signal)=>{if(socket.current?.readyState===WebSocket.OPEN)socket.current.send(JSON.stringify(data))}
 useEffect(()=>{
   const key="muted:"+user+":"+tableId
   try{setMuted(JSON.parse(localStorage.getItem(key)||"[]"))}catch{setMuted([])}
   let stopped=false,retries=0,timer:ReturnType<typeof setTimeout>,old:Participant[]=[]
   const versions=new Map<string,number>(), seen=new Set<string>()
   const invalidate=(...queryKey:string[])=>cache.invalidateQueries({queryKey})
   const announce=(packet:Packet)=>{
     if(seen.has(packet.id))return
     seen.add(packet.id)
     if(seen.size>500)seen.delete(seen.values().next().value!)
     if(packet.record && packet.version){
       if((versions.get(packet.record)||0)>=packet.version)return
       versions.set(packet.record,packet.version)
     }
     const [category]=packet.event.split(".")
     if(packet.players){
       if(old.length){
         for(const row of packet.players)if(!old.some(p=>p.uid===row.uid))toast(row.name+" entrou na mesa")
         for(const row of old)if(!packet.players.some(p=>p.uid===row.uid))toast(row.name+" saiu da mesa")
       }
       old=packet.players
       setPeople(old)
       return
     }
     if(category==="ready"){
       retries=0;setStatus("Online")
       cache.invalidateQueries({type:"active"})
       return
     }
     if(category==="chat"){
       invalidate("chat",tableId)
       if(packet.channel && packet.event==="chat.message_created"){
        const channel=packet.channel
        setCounts(c=>({...c,[channel]:(c[channel]||0)+1}))
       }
       return
     }
     if(category==="notice"){invalidate("notices");return}
     if(category==="world"||category==="audio"){invalidate(category,tableId);return}
     if(packet.kind==="GameTable"){invalidate("tables");invalidate("table",tableId);invalidate("map",tableId);return}
     if(packet.kind==="Character"){invalidate("characters");if(packet.record)invalidate("character",packet.record);return}
     if(packet.kind==="BattleMap"||category==="map"){invalidate("maps",tableId);invalidate("map",tableId);return}
     const keys:Record<string,string>={Combat:"combat",GameSession:"sessions",Automation:"automations",NarrativeState:"narrative",JournalEntry:"journal",DiceRoll:"rolls"}
     if(packet.kind && keys[packet.kind])invalidate(keys[packet.kind],tableId)
   }
   const connect=()=>{
    if(stopped)return
    const url=new URL("/api/ws/"+(tableId||"me")+"/",window.location.href)
    url.protocol=location.protocol==="https:"?"wss:":"ws:"
    if(location.port==="3000" && ["localhost","127.0.0.1"].includes(location.hostname))url.port="8000"
    const ws=new WebSocket(url)
    socket.current=ws
    ws.onmessage=e=>{if(!stopped)announce(JSON.parse(e.data))}
    ws.onclose=async e=>{
      if(stopped)return
      setStatus("Reconectando")
      if(e.code===4403||e.code===4401||e.code===1006){
       try{await request("me/")}
       catch{if(e.code===4401||e.code===4403){location.assign("/login");return}}
       if(e.code===4403 && tableId){
         try{await request("records/GameTable/"+tableId+"/")}
         catch{location.assign("/tables");return}
       }
      }
      if(!stopped)timer=setTimeout(connect,Math.min(30000,600*2**Math.min(6,retries++))+Math.random()*350)
    }
   }
   connect()
   const visibility=()=>send({away:document.hidden})
   document.addEventListener("visibilitychange",visibility)
   return ()=>{stopped=true;clearTimeout(timer);socket.current?.close();document.removeEventListener("visibilitychange",visibility)}
 },[cache,tableId,user])
 return {people,status,counts,muted,send,read:(channel:string)=>setCounts(c=>({...c,[channel]:0})),mute:(channel:string)=>{
    const next=muted.includes(channel)?muted.filter(x=>x!==channel):[...muted,channel]
    localStorage.setItem("muted:"+user+":"+tableId,JSON.stringify(next));setMuted(next)
 }}
}
