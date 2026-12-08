import { useEffect, useRef, useState } from 'react';
import { categories, tools } from './tools';
import useStored from './useStored.js';
import Icon from './components/Icon.jsx';

// One colour per category, chosen to sit well with the navy and teal theme.
const COLORS = { images: '#2563eb', pdf: '#c2413b', text: '#7c4dbe', developer: '#0b7a75', security: '#2f7d45', files: '#a66300', media: '#be3a75' };
const colorOf = (id) => COLORS[id] ?? '#556477';
const catOf = (id) => categories.find((c) => c.id === id) ?? { id, name: id };
const inCategory = (id) => tools.filter((t) => t.category === id || t.also === id);
const POPULAR = ['compress', 'pdf-merge', 'json', 'password', 'screen-recorder', 'zip-create', 'words', 'jwt'];
const ABOUT = {
  images: 'Resize, convert and add effects',
  pdf: 'Merge, split and convert documents',
  text: 'Count, clean and style writing',
  developer: 'Format, encode and debug',
  security: 'Passwords, encryption and privacy',
  files: 'ZIP, compare and batch work',
  media: 'Record and edit audio',
};

// Addresses: #/  #/c/images  #/t/resize  #/recent  #/favorites
const readRoute = () => {
  const [page = '', id = ''] = location.hash.replace(/^#\/?/, '').split('/');
  return { page, id };
};

function Cards({ list, empty }) {
  if (!list.length) return <p className="muted">{empty}</p>;
  return (
    <div className="grid">
      {list.map((tool) => {
        const cat = catOf(tool.category);
        return (
          <a key={tool.id} className="card" href={`#/t/${tool.id}`} style={{ '--tint': colorOf(tool.category) }}>
            <span className="tile-icon"><Icon name={cat.id} size={22} /></span>
            <span className="card-text">
              <b>{tool.name}</b>
              <span className="muted">{tool.desc}</span>
            </span>
          </a>
        );
      })}
    </div>
  );
}

const FAQ = [
  ['Are my images uploaded?', 'The image tools process files in your browser. They do not send them to a server.'],
  ['Do I need an account?', 'No. Open a tool and use it.'],
  ['Why did a large photo take a while?', 'The work happens on your device, so speed depends on your computer or phone.'],
];

function About() {
  return (
    <section className="about">
      <h2>Common questions</h2>
      {FAQ.map(([q, a]) => (
        <details key={q}><summary>{q}</summary><p className="muted">{a}</p></details>
      ))}
    </section>
  );
}

function Home({ onSearch }) {
  return (
    <>
      <section className="hero">
        <h1>Every small job,<br />one handy bench.</h1>
        <p>{tools.length} free tools for pictures, PDFs, code and more. No sign-up. Your files are processed on your own device.</p>
        <button className="hero-search" onClick={onSearch}>
          <Icon name="search" /> <span>What do you want to do?</span> <kbd>Ctrl K</kbd>
        </button>
        <div className="popular">
          {POPULAR.map((id) => tools.find((t) => t.id === id)).filter(Boolean).map((t) => (
            <a key={t.id} href={`#/t/${t.id}`}>{t.name}</a>
          ))}
        </div>
      </section>

      <h2>Pick a category</h2>
      <div className="cats">
        {categories.map((c) => (
          <a key={c.id} className="cat" href={`#/c/${c.id}`} style={{ '--tint': colorOf(c.id) }}>
            <span className="cat-icon"><Icon name={c.id} size={22} /></span>
            <b>{c.name}</b>
            <span>{ABOUT[c.id]}</span>
            <small>{inCategory(c.id).length} tools</small>
          </a>
        ))}
      </div>
    </>
  );
}

function Listing({ title, list, empty }) {
  const [filter, setFilter] = useState('');
  const [az, setAz] = useState(false);
  const [group, setGroup] = useState('All');
  const groups = [...new Set(list.map((t) => t.group).filter(Boolean))];
  let shown = list.filter((t) => (group === 'All' || t.group === group) && `${t.name} ${t.desc}`.toLowerCase().includes(filter.toLowerCase()));
  if (az) shown = [...shown].sort((a, b) => a.name.localeCompare(b.name));

  return (
    <>
      <div className="heading">
        <h1>{title}</h1>
        <span className="muted">{list.length} {list.length === 1 ? 'tool' : 'tools'}</span>
      </div>
      <div className="controls">
        <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter tools..." aria-label="Filter tools" />
        <div className="sort">
          <button aria-pressed={!az} onClick={() => setAz(false)}>Recommended</button>
          <button aria-pressed={az} onClick={() => setAz(true)}>A–Z</button>
        </div>
      </div>
      {groups.length > 1 && (
        <div className="row pills">
          {['All', ...groups].map((g) => (
            <button key={g} className={g === group ? 'go' : ''} aria-pressed={g === group} onClick={() => setGroup(g)}>
              {g} ({g === 'All' ? list.length : list.filter((t) => t.group === g).length})
            </button>
          ))}
        </div>
      )}
      <Cards list={shown} empty={filter ? 'No tool matches. Try a shorter word.' : empty} />
    </>
  );
}

export default function App() {
  const [route, setRoute] = useState(readRoute);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(() => matchMedia('(min-width: 800px)').matches);
  const [recent, setRecent] = useStored('pb-recent', []);
  const [favs, setFavs] = useStored('pb-favs', []);
  const [theme, setTheme] = useStored('pb-theme', matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  const search = useRef(null);

  const tool = route.page === 't' ? tools.find((t) => t.id === route.id) : null;
  const category = categories.find((c) => c.id === (tool ? tool.category : route.page === 'c' ? route.id : ''));

  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);

  useEffect(() => {
    const onHash = () => {
      setRoute(readRoute());
      setQuery('');
      if (!matchMedia('(min-width: 800px)').matches) setOpen(false);
      scrollTo(0, 0);
    };
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        search.current.focus();
      }
    };
    addEventListener('hashchange', onHash);
    addEventListener('keydown', onKey);
    return () => { removeEventListener('hashchange', onHash); removeEventListener('keydown', onKey); };
  }, []);

  useEffect(() => {
    if (tool) setRecent((r) => [tool.id, ...r.filter((id) => id !== tool.id)].slice(0, 9));
  }, [tool?.id]);

  const byIds = (ids) => ids.map((id) => tools.find((t) => t.id === id)).filter(Boolean);
  const link = (href, icon, label, active) => (
    <a className={active ? 'nav active' : 'nav'} href={href}><Icon name={icon} />{label}</a>
  );

  let content;
  if (query) {
    content = <Cards list={tools.filter((t) => `${t.name} ${t.desc}`.toLowerCase().includes(query.toLowerCase()))} empty="No tool matches." />;
  } else if (tool) {
    const Tool = tool.component;
    const saved = favs.includes(tool.id);
    content = (
      <section className="bench" style={{ '--tint': colorOf(tool.category) }}>
        <div className="heading">
          <span className="tile-icon"><Icon name={tool.category} size={24} /></span>
          <h1>{tool.name}</h1>
          <button aria-pressed={saved} onClick={() => setFavs(saved ? favs.filter((id) => id !== tool.id) : [...favs, tool.id])}>
            {saved ? '★ Saved' : '☆ Save'}
          </button>
        </div>
        <p className="muted">{tool.desc}</p>
        <Tool key={tool.id} />
      </section>
    );
  } else if (route.page === 'c' && category) {
    content = <Listing key={category.id} title={`${category.name} tools`} list={tools.filter((t) => (t.category === category.id || t.also === category.id))
      .map((t) => (category.id === 'security' && t.also === 'security' ? { ...t, group: 'More tools' } : t))} />;
    if (category.id === 'images') content = <>{content}<About /></>;
  } else if (route.page === 'recent') {
    content = <Listing key="recent" title="Recent" list={byIds(recent)} empty="Tools you open will appear here." />;
  } else if (route.page === 'favorites') {
    content = <Listing key="favs" title="Favorites" list={byIds(favs)} empty="Open a tool and press Save to keep it here." />;
  } else {
    content = (
      <>
        <Home onSearch={() => search.current.focus()} />
        <Listing key="all" title="All tools" list={tools.map((t) => ({ ...t, group: catOf(t.category).name }))} />
      </>
    );
  }

  return (
    <div className={open ? 'layout' : 'layout closed'}>
      {open && <button className="backdrop" onClick={() => setOpen(false)} aria-label="Close menu" />}
      <aside onClick={(e) => { if (e.target.closest('a') && !matchMedia('(min-width: 800px)').matches) setOpen(false); }}>
        <a className="brand" href="#/"><span className="logo" aria-hidden="true" />PocketBench</a>
        <nav>
          {link('#/', 'home', 'Home', route.page === '')}
          {link('#/recent', 'recent', 'Recent', route.page === 'recent')}
          {link('#/favorites', 'star', 'Favorites', route.page === 'favorites')}
          <p className="muted label">Categories</p>
          {categories.map((c) => (
            <a key={c.id} className={category?.id === c.id ? 'nav active' : 'nav'} href={`#/c/${c.id}`}>
              <span className="dot" style={{ '--tint': colorOf(c.id) }}><Icon name={c.id} size={15} /></span>
              {c.name}
              <span className="count">{tools.filter((t) => (t.category === c.id || t.also === c.id)).length}</span>
            </a>
          ))}
        </nav>
      </aside>

      <div className="page">
        <header>
          <button onClick={() => setOpen(!open)} aria-label="Show or hide sidebar" aria-expanded={open}><Icon name="menu" /></button>
          <span className="crumbs">
            <a href="#/">Dashboard</a>
            {category && <> / <a href={`#/c/${category.id}`}>{category.name}</a></>}
          </span>
          <input ref={search} type="search" value={query} onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tools" aria-label="Search all tools" />
          <button onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label={theme === 'dark' ? 'Use light theme' : 'Use dark theme'}>
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
          </button>
        </header>
        <main>
          {content}
          <footer className="muted">PocketBench · Free browser tools by <a href="https://github.com/RohitBurungale" target="_blank" rel="noreferrer">Rohit Burungale</a></footer>
        </main>
      </div>

      <nav className="tabbar" aria-label="Quick navigation">
        <a href="#/" onClick={() => setQuery('')} className={route.page === '' ? 'active' : ''}><Icon name="home" size={22} />Home</a>
        <button onClick={() => { setOpen(false); search.current.focus(); }}><Icon name="search" size={22} />Search</button>
        <a href="#/recent" onClick={() => setQuery('')} className={route.page === 'recent' ? 'active' : ''}><Icon name="recent" size={22} />Recent</a>
        <a href="#/favorites" onClick={() => setQuery('')} className={route.page === 'favorites' ? 'active' : ''}><Icon name="star" size={22} />Favorites</a>
        <button onClick={() => setOpen(!open)} aria-expanded={open}><Icon name="menu" size={22} />Menu</button>
      </nav>
    </div>
  );
}
