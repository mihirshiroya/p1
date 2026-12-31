import Logo from './ProjectLogo'
import { ChevronsLeft, Zap, X } from 'lucide-react'
import Usage from './Usage'
import { ProjectView, History, pending, Badge, statuses } from './Monitor'
import type { Run } from './runTypes'
import { GitBranch, CircleCheck, Filter, Bell } from 'lucide-react'
import { lazy, Suspense, useState, useEffect, type ReactNode } from 'react'
import { Link, NavLink, useNavigate, useMatch, useLocation } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import {
  Activity,
  ArrowUpDown,
  Archive,
  Bot,
  ChartNoAxesCombined,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Clock3,
  Ellipsis,
  Folder,
  FolderKanban,
  FolderOpen,
  Grid2x2,
  LayoutGrid,
  List,
  Menu,
  PanelLeft,
  Plus,
  Search,
  Settings2,
  Wallet,
} from 'lucide-react'
import { useData, ago, money, type Project, type Me } from './projects'
import { Modal, ProjectForm } from './ProjectForm'
import './style.css'
import './workspace.css'

const Agents = lazy(() => import('./Agents'))
const Dashboard = lazy(() => import('./Dashboard'))

function Overlay({ open, children, close }: { open: boolean; children: ReactNode; close: () => void }) {
  return open ? (
    <>
      <button className="curtain" aria-label="Dismiss menu" onClick={close} />
      <div className="popup card" onClick={close}>
        {children}
      </div>
    </>
  ) : null
}

export default function App() {
  const nav = useNavigate(),
    location = useLocation(),
    query = useQueryClient()
  const [modal, setModal] = useState(''),
    [mini, setMini] = useState(false),
    [drawer, setDrawer] = useState(false)
  const [workspace, setWorkspace] = useState(localStorage.getItem('workspace') || 'All projects')
  const [menu, setMenu] = useState(false)
  const [term, setTerm] = useState('')
  const projects = useData<Project[]>('/projects'),
    me = useData<Me>('/me')
  const runData = useData<Run[]>('/runs', true)
  const match = useMatch('/projects/:id/:section?')
  const all = projects.data || [],
    shown = all.filter(
      (p) => workspace === 'All projects' || p.id.startsWith('example-') === (workspace === 'Examples')
    )
  const p = all.find((p) => p.id === match?.params.id)
  const section = match?.params.section || 'monitor'
  const close = () => setModal('')
  const refresh = () => {
    void query.invalidateQueries()
  }
  function choose(s: string) {
    setWorkspace(s)
    localStorage.setItem('workspace', s)
    nav('/')
  }
  useEffect(() => {
    setDrawer(false)
    setMenu(false)
    window.scrollTo(0, 0)
  }, [location.pathname])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (document.querySelector('dialog[open]')) return
        setDrawer(false)
        setMenu(false)
        setTerm('')
        setModal('search')
      }
      if (e.key === 'Escape') {
        setDrawer(false)
        setMenu(false)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  const archived = location.pathname === '/archive'
  const runs = (runData.data || []).filter((r) => shown.some((project) => project.id === r.projectId))
  const inbox = runs.filter(pending)
  const recent = shown
    .filter((q) => !q.archived)
    .sort((a, b) => {
      const modified = (q: Project) => runs.find((r) => r.projectId === q.id)?.updatedAt || q.createdAt
      return modified(b).localeCompare(modified(a))
    })
  const title =
    location.pathname === '/agents'
      ? 'Agents'
      : location.pathname === '/'
        ? 'Overview'
        : location.pathname === '/usage'
          ? 'Usage'
          : location.pathname === '/runs'
            ? 'Runs'
            : location.pathname === '/approvals'
              ? 'Approvals'
              : archived
                ? 'Archived'
                : location.pathname === '/settings'
                  ? 'Settings'
                  : 'Projects'
  useEffect(() => {
    document.title = (p ? p.name + ' · ' + section : title) + ' | DevForge AI'
  }, [title, p, section])
  return (
    <div className={'shell ' + (mini ? 'mini ' : '') + (drawer ? 'drawer' : '')}>
      {drawer && (
        <button className="dimmer" aria-label="Dismiss sidebar" onClick={() => setDrawer(false)} />
      )}
      <aside
        className="rail"
        onClick={(e) => {
          if (e.target instanceof Element && e.target.closest('a')) setDrawer(false)
        }}
      >
        <div className="row between identity">
          <Link className="brand" to="/">
            <img src="/forge.svg" alt="" />
            DevForge
          </Link>
          <button className="icon desk" aria-label="Collapse sidebar" onClick={() => setMini(true)}>
            <ChevronsLeft />
          </button>
          <button className="icon mobile" aria-label="Close navigation" onClick={() => setDrawer(false)}>
            <X />
          </button>
        </div>
        <div className="sidelabel">Workspace</div>
        <nav aria-label="Workspace">
          <NavLink to="/">
            <LayoutGrid />
            Overview
          </NavLink>
          <NavLink to="/agents">
            <Bot />
            Agents
          </NavLink>
          <NavLink to="/projects">
            <FolderKanban />
            Projects
          </NavLink>
          <NavLink to="/runs">
            <GitBranch />
            Runs
          </NavLink>
          <NavLink to="/approvals">
            <CircleCheck />
            Approvals{inbox.length > 0 && <b className="count">{inbox.length}</b>}
          </NavLink>
          <NavLink to="/usage">
            <ChartNoAxesCombined />
            Usage
          </NavLink>
          <NavLink to="/archive">
            <Archive />
            Archived
          </NavLink>
        </nav>
        <div className="sidelabel">Manage</div>
        <nav aria-label="Manage">
          <NavLink to="/settings">
            <Settings2 />
            Settings
          </NavLink>
          <button onClick={() => setModal('help')}>
            <CircleHelp />
            Help & support
          </button>
        </nav>
        <div className="launch">
          {recent.length > 0 && (
            <nav aria-label="Recent projects" className="recent-links">
              <div className="row">
                <FolderOpen /> Recent projects
              </div>
              {recent.slice(0, 3).map((q) => (
                <NavLink key={q.id} title={q.name} to={'/projects/' + q.id}>
                  <Logo p={q} />
                  <span>{q.name}</span>
                </NavLink>
              ))}
            </nav>
          )}
          <div className="start">
            <strong>Turn your brief into a working app</strong>
            <button onClick={() => setModal('create')}>
              <Zap />
              Create project
            </button>
          </div>
        </div>
      </aside>
      <div className="page">
        <header className="top">
          {mini && (
            <button className="icon desk" aria-label="Expand sidebar" onClick={() => setMini(false)}>
              <PanelLeft />
            </button>
          )}
          <button className="icon mobile" aria-label="Open navigation" onClick={() => setDrawer(true)}>
            <Menu />
          </button>
          <Link className="current" to={p ? '/projects' : location.pathname}>
            {title}
          </Link>
          {p && (
            <>
              <ChevronRight />
              <strong>{p.name}</strong>
            </>
          )}
          <div className="push" />
          <button
            className="quick row"
            aria-label="Search projects"
            onClick={() => {
              setTerm('')
              setModal('search')
            }}
          >
            <Search />
            <span>Search</span>
            <kbd>{/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl'} + K</kbd>
          </button>
          <div className="relative">
            <button
              className="account row"
              aria-label="Switch workspace"
              aria-expanded={menu}
              onClick={() => setMenu(!menu)}
            >
              <Menu />
              {workspace !== 'All projects' && <span>{workspace}</span>}
              <b>{me.data?.email.slice(0, 2).toUpperCase() || 'AI'}</b>
            </button>
            <Overlay open={menu} close={() => setMenu(false)}>
              {['All projects', 'My projects', 'Examples'].map((s) => (
                <button key={s} onClick={() => choose(s)}>
                  {s}
                  {s === workspace ? ' ✓' : ''}
                </button>
              ))}
              <Link to="/settings">Account settings</Link>
            </Overlay>
          </div>
          <Link className="icon notify" to="/approvals" aria-label="Review inbox">
            <Bell />
            {inbox.length > 0 && <i />}
          </Link>
          <button
            className="icon add"
            aria-label="New project"
            title="New project"
            onClick={() => setModal('create')}
          >
            <Plus />
          </button>
        </header>
        <main className={title === 'Overview' ? 'home' : ''}>
          {runData.error && (
            <p role="alert">
              Cannot load runs. {runData.error.message} <button onClick={refresh}>Retry</button>
            </p>
          )}
          {projects.error ? (
            <div role="alert">
              {projects.error.message} <button onClick={refresh}>Retry</button>
            </div>
          ) : !projects.data ? (
            <p>Loading workspace…</p>
          ) : match && !p ? (
            <p>
              Project not found. <Link to="/projects">View projects</Link>
            </p>
          ) : p ? (
            <>
              <div className="row heading">
                <Logo p={p} />
                <h1>{p.name}</h1>
              </div>
              {runData.data ? (
                <ProjectView
                  key={p.id}
                  p={p}
                  section={section}
                  runs={runData.data.filter((r) => r.projectId === p.id)}
                  refresh={refresh}
                />
              ) : (
                <p>{runData.error?.message || 'Loading runs…'}</p>
              )}
            </>
          ) : (title === 'Overview' || title === 'Agents') && !runData.data ? (
            !runData.error && <p>Loading runs…</p>
          ) : title === 'Agents' ? (
            <Suspense fallback={<p>Loading agents…</p>}>
              <Agents runs={runs.filter((r) => recent.some((q) => q.id === r.projectId))} />
            </Suspense>
          ) : title === 'Overview' ? (
            <Suspense fallback={<p>Loading overview…</p>}>
              <Dashboard
                projects={recent}
                runs={runs.filter((r) => recent.some((q) => q.id === r.projectId))}
                create={() => setModal('create')}
              />
            </Suspense>
          ) : title === 'Runs' || title === 'Approvals' ? (
            <History title={title} runs={title === 'Runs' ? runs : inbox} />
          ) : title === 'Usage' ? (
            <Usage projects={shown} runs={runs} />
          ) : title === 'Settings' ? (
            <Preferences me={me.data} />
          ) : (
            <Gallery
              key={title}
              runs={runs}
              projects={shown.filter((p) => p.archived === archived)}
              archived={archived}
              create={() => setModal('create')}
            />
          )}
        </main>
      </div>
      {modal === 'search' && (
        <Modal title="Search projects" close={close}>
          <input
            className="lookup"
            autoFocus
            ref={(input) => input?.setAttribute('autofocus', '')}
            type="search"
            placeholder="Project name or brief"
            aria-label="Find project"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
          />
          <div className="results">
            {shown
              .filter((q) => (q.name + ' ' + q.brief).toLowerCase().includes(term.toLowerCase()))
              .map((q) => (
                <Link className="row" onClick={close} to={'/projects/' + q.id} key={q.id}>
                  <Logo p={q} />
                  {q.name}
                  {q.archived ? ' (archived)' : ''}
                </Link>
              ))}
            <p>No matching projects</p>
          </div>
        </Modal>
      )}
      {modal === 'create' && (
        <Modal title="New project" close={close}>
          <ProjectForm
            close={close}
            done={(q) => {
              query.setQueryData<Project[]>(['/projects'], (v) => [q, ...(v || [])])
              if (workspace === 'Examples') choose('My projects')
              refresh()
              close()
              nav('/projects/' + q.id)
            }}
          />
        </Modal>
      )}
      {modal === 'help' && (
        <Modal title="Using DevForge" close={close}>
          <div className="help">
            <h3>1. Describe your project</h3>
            <p>Write a brief with goals and constraints. Set the spending limit for all runs.</p>
            <h3>2. Review both plans</h3>
            <p>
              Start a run and answer any questions. Review the requirements, then approve the design
              before coding begins.
            </p>
            <h3>3. Inspect the output</h3>
            <p>
              Follow agent activity in the monitor. Check the code and evidence before opening a healthy
              staging preview.
            </p>
          </div>
        </Modal>
      )}
    </div>
  )
}
function Preferences({ me }: { me?: Me }) {
  return (
    <>
      <h1>Settings</h1>
      <section className="card pad">
        <h2>Workspace</h2>
        <p>
          {me?.email} · {me?.local ? 'Local development account' : 'Verified OIDC account'}
        </p>
        <hr />
        <h3>Planning model</h3>
        <p>{me?.model}</p>
        <p>Provider and credentials are managed by the server. Local templates use simulated costs.</p>
        <hr />
        <h3>Members & budgets</h3>
        <p>Open a project’s settings to manage access and spending limits.</p>
        <Link to="/projects" className="btn">
          View projects
        </Link>
      </section>
    </>
  )
}

function Gallery({
  runs,
  projects,
  archived,
  create,
}: {
  runs: Run[]
  projects: Project[]
  archived: boolean
  create: () => void
}) {
  const [filter, setFilter] = useState(''),
    [sort, setSort] = useState('Recent'),
    [list, setList] = useState(false),
    [menu, setMenu] = useState('')
  const [status, setStatus] = useState('')
  const current = (p: Project) => runs.find((r) => r.projectId === p.id)
  const updated = (p: Project) => current(p)?.updatedAt || p.createdAt
  useEffect(() => {
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') setMenu('')
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [])
  const items = projects
    .filter((p) => !status || (current(p)?.status || 'NONE') === status)
    .filter((p) => (p.name + ' ' + p.brief).toLowerCase().includes(filter.toLowerCase()))
    .sort((a, b) =>
      sort === 'Name'
        ? a.name.localeCompare(b.name)
        : sort === 'Budget'
          ? b.budgetCents - a.budgetCents
          : updated(b).localeCompare(updated(a))
    )
  return (
    <>
      <h1>{archived ? 'Archived projects' : 'Projects'}</h1>
      <div className="summary">
        <div>
          <span>
            <FolderOpen />
            Total projects
          </span>
          <strong>{projects.length}</strong>
        </div>
        <div>
          <span>
            <Activity />
            Active runs
          </span>
          <strong>
            {
              runs.filter(
                (r) =>
                  projects.some((p) => r.projectId === p.id) &&
                  !['DELIVERED', 'PAUSED', 'BUDGET_STOPPED', 'FAILED', 'CANCELLED'].includes(r.status)
              ).length
            }
          </strong>
        </div>
        <div>
          <span>
            <Wallet />
            Total budget
          </span>
          <strong>{money(projects.reduce((t, p) => t + p.budgetCents, 0))}</strong>
        </div>
      </div>
      <div className="tools row">
        <label className="field search">
          <Search />
          <input
            type="search"
            aria-label="Search projects"
            placeholder="Search projects..."
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        </label>
        <div className="push" />
        <label className="picker">
          <Filter />
          <select
            aria-label="Filter by status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">All statuses</option>
            <option value="NONE">Draft</option>
            {Object.entries(statuses).map(([key, val]) => (
              <option key={key} value={key}>
                {val}
              </option>
            ))}
          </select>
          <ChevronDown />
        </label>
        <label className="picker">
          <ArrowUpDown />
          <select aria-label="Sort by" value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="Recent">Last updated</option>
            <option>Name</option>
            <option>Budget</option>
          </select>
          <ChevronDown />
        </label>
        <div className="switch row">
          {[Grid2x2, List].map((Icon, i) => (
            <button
              key={i}
              aria-pressed={!!i === list}
              aria-label={i ? 'List view' : 'Grid view'}
              onClick={() => setList(!!i)}
            >
              <Icon />
            </button>
          ))}
        </div>
      </div>
      <div className={'projects ' + (list ? 'list' : '')}>
        {items.map((p) => (
          <article className="card project" key={p.id}>
            <div className="row project-head">
              <Logo p={p} />
              <h2>
                <Link to={'/projects/' + p.id}>{p.name}</Link>
              </h2>
              <div className="push" />
              <div className="relative">
                <button
                  className="icon"
                  aria-label={'Options for ' + p.name}
                  onClick={() => setMenu(p.id)}
                >
                  <Ellipsis />
                </button>
                <Overlay open={menu === p.id} close={() => setMenu('')}>
                  <Link to={'/projects/' + p.id}>Open project</Link>
                  <Link to={'/projects/' + p.id + '/settings'}>Project settings</Link>
                </Overlay>
              </div>
            </div>
            <p className="desc">{p.brief}</p>
            <div className="row project-meta">
              {archived ? <span className="badge">Archived</span> : <Badge run={current(p)} />}
              <div className="push" />
              <Clock3 />
              {ago(updated(p))}
            </div>
            <div className="budget">
              <div className="row between">
                <span>Budget</span>
                <span>
                  <b>{money(current(p)?.projectSpentCents || 0)}</b> / {money(p.budgetCents)}
                </span>
              </div>
              <progress
                aria-label={p.name + ' budget used'}
                value={current(p)?.projectSpentCents || 0}
                max={p.budgetCents}
              />
            </div>
          </article>
        ))}
      </div>
      {!items.length && (
        <div className="card empty">
          <Folder size={32} />
          <h2>
            {filter || status
              ? 'No matching projects'
              : archived
                ? 'Nothing archived'
                : 'No projects yet'}
          </h2>
          {filter || status ? (
            <button
              className="btn"
              onClick={() => {
                setFilter('')
                setStatus('')
              }}
            >
              Clear filters
            </button>
          ) : (
            !archived && (
              <button className="btn primary" onClick={create}>
                New project
              </button>
            )
          )}
        </div>
      )}
    </>
  )
}
