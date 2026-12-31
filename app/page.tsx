"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

type Chat = { id: number; name: string; handle: string; avatar: string; preview: string; time: string; unread?: number; online?: boolean; messages: { from: "them" | "me"; text: string; time: string }[] };

const initialChats: Chat[] = [
  { id: 1, name: "BDGRAM Team", handle: "official community", avatar: "B", preview: "Welcome to BDGRAM 👋", time: "10:42", unread: 2, online: true, messages: [{from:"them",text:"Welcome to the BDGRAM preview.",time:"10:40"},{from:"them",text:"This is the first interactive app-shell milestone.",time:"10:42"}] },
  { id: 2, name: "Alex Morgan", handle: "@alexm", avatar: "A", preview: "That sounds great!", time: "09:18", online: true, messages: [{from:"them",text:"Hey! How is the new app coming along?",time:"09:12"},{from:"me",text:"We are building the core experience step by step.",time:"09:15"},{from:"them",text:"That sounds great!",time:"09:18"}] },
  { id: 3, name: "Design Circle", handle: "12 members", avatar: "✦", preview: "Mira: New sticker pack is ready", time: "Yesterday", unread: 5, messages: [{from:"them",text:"Mira: New sticker pack is ready ✨",time:"Yesterday"}] },
  { id: 4, name: "Saved Messages", handle: "personal cloud storage", avatar: "♡", preview: "Your saved notes and files", time: "Mon", messages: [{from:"them",text:"Your personal space for saved messages.",time:"Mon"}] },
];

const nav = [{id:"chats",label:"Chats",icon:"▤"},{id:"contacts",label:"Contacts",icon:"♙"},{id:"calls",label:"Calls",icon:"◖"},{id:"stories",label:"Stories",icon:"◉"},{id:"nft",label:"Collectibles",icon:"◇"},{id:"moon",label:"Moon",icon:"☾"},{id:"settings",label:"Settings",icon:"⚙"}];

export default function Home() {
  const [section,setSection] = useState("chats");
  const [chats,setChats] = useState(initialChats);
  const [selected,setSelected] = useState(1);
  const [draft,setDraft] = useState("");
  const [search,setSearch] = useState("");
  const [mobileChat,setMobileChat] = useState(false);
  const [showEmoji,setShowEmoji] = useState(false);
  const active = chats.find(c=>c.id===selected) ?? chats[0];
  const filtered = useMemo(()=>chats.filter(c=>(c.name+" "+c.handle).toLowerCase().includes(search.toLowerCase())),[chats,search]);

  function sendMessage() {
    const value=draft.trim(); if(!value) return;
    setChats(old=>old.map(c=>c.id===selected?{...c,preview:value,time:"Now",messages:[...c.messages,{from:"me",text:value,time:"Now"}]}:c));
    setDraft(""); setShowEmoji(false);
  }

  return (
    <main className="app-shell">
      <aside className="rail">
        <div className="app-brand"><span className="brand-symbol">B</span><b>BDGRAM</b></div>
        <div className="rail-links">{nav.map(item=><button key={item.id} className={section===item.id?"rail-link active":"rail-link"} onClick={()=>{setSection(item.id);setMobileChat(false)}}><span>{item.icon}</span><small>{item.label}</small></button>)}</div>
        <button className="rail-profile" title="Your profile">Q</button>
      </aside>

      <section className={mobileChat?"chat-list hidden-mobile":"chat-list"}>
        <header className="list-header"><div><p className="eyebrow">YOUR SPACE</p><h1>{nav.find(n=>n.id===section)?.label ?? "Chats"}</h1></div><button className="round-action" title="New message">＋</button></header>
        <div className="search-box"><span>⌕</span><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search conversations"/></div>
        {section==="chats" ? <>
          <div className="folder-tabs"><button className="chosen">All chats</button><button>Personal</button><button>Groups</button></div>
          <div className="chat-items">{filtered.map(c=><button key={c.id} className={selected===c.id?"chat-item selected":"chat-item"} onClick={()=>{setSelected(c.id);setMobileChat(true)}}><span className="avatar">{c.avatar}{c.online&&<i/>}</span><span className="chat-meta"><b>{c.name}</b><small>{c.preview}</small></span><span className="chat-side"><small>{c.time}</small>{c.unread&&<i>{c.unread}</i>}</span></button>)}</div>
        </>:<div className="section-placeholder"><span>{nav.find(n=>n.id===section)?.icon}</span><b>{nav.find(n=>n.id===section)?.label}</b><p>This area is part of the BDGRAM roadmap. Its working features will be added and tested in upcoming milestones.</p></div>}
        <div className="list-footer"><span className="online-dot"/> Connected to preview <span className="preview-tag">PREVIEW</span></div>
      </section>

      <section className={mobileChat?"conversation":"conversation hide-mobile"}>
        <header className="conversation-head"><button className="back-mobile" onClick={()=>setMobileChat(false)}>‹</button><span className="avatar small">{active.avatar}</span><div className="peer"><b>{active.name}</b><small>{active.online?"online":active.handle}</small></div><div className="head-actions"><button title="Search">⌕</button><button title="Call">◖</button><button title="More">⋯</button></div></header>
        {section==="chats"?<>
          <div className="message-area"><div className="date-chip">TODAY</div>{active.messages.map((m,i)=><div key={i} className={m.from==="me"?"message-row mine":"message-row"}><div className="bubble">{m.text}<small>{m.time} {m.from==="me"?"✓✓":""}</small></div></div>)}<div className="encryption-note">🔒 Messages in this preview are local demo data, not synced or end-to-end encrypted.</div></div>
          <div className="composer-wrap"><div className="composer"><button onClick={()=>setShowEmoji(!showEmoji)} title="Custom emoji">☺</button><input value={draft} onChange={e=>setDraft(e.target.value)} onKeyDown={e=>{if(e.key==="Enter")sendMessage()}} placeholder="Write a message..."/><button title="Attach file">＋</button><button className="send-button" onClick={sendMessage}>➤</button></div>{showEmoji&&<div className="emoji-tray">{["🐶","🐱","🐒","🤖","🌙","👑","💎","✨","🎁","🌍"].map(e=><button key={e} onClick={()=>setDraft(d=>d+e)}>{e}</button>)}</div>}</div>
        </>:<div className="section-placeholder main-placeholder"><span>{nav.find(n=>n.id===section)?.icon}</span><h2>{nav.find(n=>n.id===section)?.label}</h2><p>This screen is a navigation scaffold. Real backend functionality is not connected yet.</p></div>}
      </section>

      <aside className="details-panel"><div className="detail-top"><span>BDGRAM</span><Link href="/account" style={{color:"#9bb8e9",fontSize:10,textDecoration:"none"}}>Account ↗</Link></div><div className="profile-card"><div className="profile-avatar">Q</div><h2>Your profile</h2><p>@yourusername</p><div className="profile-stats"><div><b>0</b><small>Collectibles</small></div><div><b>0</b><small>Stories</small></div></div><button className="outline-button">Edit profile</button></div><div className="detail-block"><div className="detail-title"><b>🌙 Moon wallet</b><span>0 🌙</span></div><p>BDGRAM&apos;s virtual currency</p><button className="subtle-button" onClick={()=>setSection("moon")}>View Moon balance →</button></div><div className="detail-block"><div className="detail-title"><b>🎨 Collectibles</b><span>10,000 planned</span></div><p>Original characters, animals, robots and country-inspired designs.</p><button className="subtle-button" onClick={()=>setSection("nft")}>Explore collection →</button></div><div className="premium-card"><span>👑 BDGRAM PREMIUM</span><p>A more expressive way to connect.</p><button onClick={()=>setSection("settings")}>Discover features</button></div><p className="version-note">Web foundation · UI preview only</p><p className="version-note">Need help? <a href="mailto:qx.mubin.bd@gmail.com">qx.mubin.bd@gmail.com</a></p></aside>
    </main>
  );
}
