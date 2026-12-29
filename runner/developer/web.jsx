import React,{useState,useEffect} from 'react'
import {createRoot} from 'react-dom/client'
import project from './project.json'

function App() {
  const {heading,subtitle,itemLabel,sampleCard,descriptionLabel,accent} = project.fields || {}
  const [description,setDescription] = useState('')
  const preview = document.getElementById("root").dataset.preview
  const [cards,setCards] = useState([])
  const [key,setKey] = useState('')
  const [title,setTitle] = useState('')
  const [error,setError] = useState('')
  async function load() {
    if (preview) { setCards(JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(preview), c=>c.charCodeAt(0))))); return }
    try {
      const response = await fetch('/cards')
      if (!response.ok) throw new Error()
      setCards(await response.json())
    } catch { setError('Unable to load the board.') }
  }
  useEffect(()=>{load()},[])
  async function save({id,title,status,description}) {
    setError('')
    try {
      const response = await fetch('/cards'+(id?'/'+id:''),{
        method:id?'PUT':'POST', headers:{'Content-Type':'application/json','X-Editor':key},
        body:JSON.stringify({title,status,description})
      })
      if (!response.ok) return setError(response.status===403 ? 'Editor access required.' : 'Check the card details.')
      if (!id) { setTitle(''); setDescription('') }
      await load()
    } catch { setError('Unable to save. Check your connection.') }
  }
  return <>
    <h1 style={{borderLeft:'5px solid '+(accent||'#2157c9'),paddingLeft:12}}>{project.name}</h1>
    {heading && <h2>{heading}</h2>}
    {subtitle && <p>{subtitle}</p>}
    <p>Project board · {preview ? "Read-only staging preview" : "Enter your editor key to make changes."}</p>
    <details open><summary>Approved scope</summary>
      {project.stories.map(story=><article key={story.id} data-testid={story.id}><strong>{story.title}</strong>
        <ul>{story.criteria.map((criterion,i)=><li key={i}>{criterion}</li>)}</ul></article>)}
    </details>
    {!preview && <form onSubmit={e=>{e.preventDefault();save({title,description,status:'To do'})}}>
      <label>Editor key<input type="password" value={key} onChange={e=>setKey(e.target.value)}/></label>
      <label>New {itemLabel||'card'}<input aria-label="New card" placeholder={sampleCard} required maxLength={200} value={title} onChange={e=>setTitle(e.target.value)}/></label>
      {descriptionLabel && <label>{descriptionLabel}<input maxLength={1000} value={description} onChange={e=>setDescription(e.target.value)}/></label>}
      <button aria-label="Add card" disabled={!key}>Add {itemLabel||'card'}</button>
    </form>}
    {error && <p role="alert">{error}</p>}
    <main>{['To do','In progress','Done'].map(status=><section key={status} data-status={status}>
      <h2>{status}</h2>
      {cards.filter(card=>card.status===status).map(card=><article key={card.id}>{card.title}
        {card.description && <p>{card.description}</p>}
        <select disabled={!key} aria-label={'Move '+card.title} value={status}
          onChange={e=>save({...card,status:e.target.value})}>
          {['To do','In progress','Done'].map(item=><option key={item}>{item}</option>)}
        </select>
      </article>)}
    </section>)}</main>
  </>
}
createRoot(document.getElementById('root')).render(<App/>)
