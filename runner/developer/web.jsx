import React,{useState,useEffect} from 'react'
import {createRoot} from 'react-dom/client'
import project from './project.json'

const {heading,subtitle,itemLabel,sampleCard,descriptionLabel,accent,kind} = project.fields || {}
const expenses = kind === 'expense'
const inventory = kind === 'inventory'
const metric = expenses ? 'amountCents' : inventory ? 'stock' : null
const amountLabel = expenses ? 'Amount in cents' : 'Stock count'
const label = itemLabel || (expenses ? 'expense' : inventory ? 'stock item' : 'card')
const money = cents => new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents/100)
const preview = document.getElementById('root').dataset.preview

function App() {
  const [description,setDescription] = useState('')
  const [cards,setCards] = useState([])
  const [summary,setSummary] = useState({stock:0,lowStockCount:0,totalCents:0})
  const [key,setKey] = useState('')
  const [title,setTitle] = useState('')
  const [number,setNumber] = useState('')
  const [error,setError] = useState('')
  const [pending,setPending] = useState(false)
  async function load() {
    if (preview) {
      const data=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(preview), c=>c.charCodeAt(0))))
      setCards(data)
      setSummary({
        stock:data.reduce((sum,item)=>sum+item.stock,0),
        totalCents:data.reduce((sum,item)=>sum+item.amountCents,0),
        lowStockCount:data.filter(item=>item.stock<=5).length
      })
      return
    }
    try {
      const [response, totals] = await Promise.all([fetch('/cards'), fetch('/summary')])
      if (!response.ok || !totals.ok) throw new Error()
      const [list, aggregate] = await Promise.all([response.json(),totals.json()])
      setSummary(aggregate)
      setCards(list)
    } catch { setError('Unable to load the board.') }
  }
  useEffect(()=>{
    document.title=project.name
    if (accent) document.documentElement.style.setProperty('--accent',accent)
    load()
  },[])
  async function save({id,title,status,description,amountCents,stock}) {
    setError('')
    setPending(true)
    try {
      const response = await fetch('/cards'+(id?'/'+id:''),{
        method:id?'PUT':'POST', headers:{'Content-Type':'application/json','X-Editor':key},
        body:JSON.stringify({title,status,description,amountCents,stock})
      })
      if (!response.ok) return setError(response.status===403 ? 'Editor access required.' : 'Check the card details.')
      if (!id) { setTitle(''); setDescription(''); setNumber('') }
      await load()
    } catch { setError('Unable to save. Check your connection.') }
    finally { setPending(false) }
  }
  function create(e) {
    e.preventDefault()
    const card={title,description,status:'To do'}
    if(metric) card[metric]=Number(number)
    save(card)
  }
  return <>
    <header>
    <div>{expenses ? 'Expense tracker' : inventory ? 'Inventory' : 'Project board'}</div>
    <h1>{project.name}</h1>
    {heading && <h2>{heading}</h2>}
    {subtitle && <p>{subtitle}</p>}
    <p>{preview ? "Read-only staging preview" : "Enter your editor key to make changes."}</p>
    {expenses && <h2 data-testid="totals">Total expenses · {money(summary.totalCents)}</h2>}
    {inventory && <h2 data-testid="totals">{summary.stock} units · {summary.lowStockCount} low stock (5 or fewer)</h2>}
    </header>
    <details open><summary>Approved scope · {project.stories.length} stories</summary>
      {project.stories.map(story=><article key={story.id} data-testid={story.id}><strong>{story.title}</strong>
        <ul>{story.criteria.map((criterion,i)=><li key={i}>{criterion}</li>)}</ul></article>)}
    </details>
    {!preview && <form onSubmit={create}>
      <label>Editor key<input type="password" value={key} onChange={e=>setKey(e.target.value)}/></label>
      <label>New {label}<input aria-label="New card" placeholder={sampleCard} required maxLength={200} value={title} onChange={e=>setTitle(e.target.value)}/></label>
      {descriptionLabel && <label>{descriptionLabel}<input maxLength={1000} value={description} onChange={e=>setDescription(e.target.value)}/></label>}
      {metric && <label>{amountLabel}<input type="number" required min={0} max={1000000000} step={1} value={number} onChange={e=>setNumber(e.target.value)}/></label>}
      <button aria-label="Add card" disabled={!key||pending}>Add {label}</button>
    </form>}
    {error && <p role="alert">{error}</p>}
    <main>{['To do','In progress','Done'].map(status=><section key={status} data-status={status}>
      <h2>{status}<span>{cards.filter(card=>card.status===status).length}</span></h2>
      {cards.filter(card=>card.status===status).map(card=><article key={card.id}>{card.title}
        {card.description && <p>{card.description}</p>}
        {expenses && <p>{money(card.amountCents)}</p>}
        {inventory && <p>{card.stock} units {card.stock<=5 && <strong>· Low stock</strong>}</p>}
        {metric && key && <form onSubmit={e=>{
          e.preventDefault()
          save({...card,[metric]:Number(e.currentTarget.elements.amount.value)})
        }} style={{marginBlock:12}}>
          <label>{amountLabel}<input name="amount" aria-label={'Edit '+card.title} type="number" required min={0} max={1000000000} step={1} defaultValue={card[metric]}/></label>
          <button disabled={pending}>Update</button>
        </form>}
        <select disabled={!key||pending} aria-label={'Move '+card.title} value={status}
          onChange={e=>save({...card,status:e.target.value})}>
          {['To do','In progress','Done'].map(item=><option key={item}>{item}</option>)}
        </select>
      </article>)}
    </section>)}</main>
  </>
}
createRoot(document.getElementById('root')).render(<App/>)
