import { useState, useEffect, useRef } from 'react'
import { KB_ARTICLES, KB_CATEGORIES } from '../data/kbArticles'
import './KnowledgeBase.css'

function formatDate(iso) {
  return new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
}

function ArticleCard({ article, onOpen }) {
  const cat = KB_CATEGORIES.find(c => c.id === article.category)
  const isDownload = article.download

  function handleClick() {
    if (isDownload) {
      const a = document.createElement('a')
      a.href = `/kb/${article.file}`
      a.download = article.file
      a.click()
    } else {
      onOpen(article)
    }
  }

  return (
    <article className={`kb-card${article.featured ? ' kb-card-featured' : ''}`} onClick={handleClick}>
      {article.featured && (
        <div className="kb-featured-badge">
          <i className="fa-solid fa-star" /> Featured
        </div>
      )}
      {isDownload && (
        <div className="kb-featured-badge" style={{ background: 'var(--accent, #4f46e5)', color: '#fff' }}>
          <i className="fa-solid fa-download" /> Download
        </div>
      )}
      <div className="kb-card-cat">
        <i className={`fa-solid ${cat?.icon}`} />
        <span>{cat?.label}</span>
      </div>
      <h3 className="kb-card-title">{article.title}</h3>
      <p className="kb-card-excerpt">{article.excerpt}</p>
      <div className="kb-card-tags">
        {article.tags.slice(0, 4).map(t => <span key={t} className="kb-tag">{t}</span>)}
      </div>
      <div className="kb-card-meta">
        <span><i className="fa-solid fa-user" /> {article.author}</span>
        <span><i className="fa-regular fa-calendar" /> {formatDate(article.date)}</span>
        <span><i className="fa-regular fa-clock" /> {article.readTime} min read</span>
      </div>
      <button className="kb-read-btn">
        {isDownload ? (<><i className="fa-solid fa-file-excel" /> Download Template</>) : (<>Read Article <i className="fa-solid fa-arrow-right" /></>)}
      </button>
    </article>
  )
}

const DARK_OVERRIDES = `
  body { margin:0!important; padding:40px 48px!important; background:#0f1117!important; color:#c8c8e8!important; }
  @media(max-width:700px){body{padding:24px 20px!important;}}
  .section { background:#1a1b2e!important; box-shadow:0 1px 4px rgba(0,0,0,.4)!important; }
  .section h2 { color:#e0e0f8!important; border-bottom-color:#2a2b45!important; }
  .section h3 { color:#c0c0e8!important; }
  .section p, .section ul { color:#9090b8!important; }
  .cred-card { border-color:#2a2b45!important; }
  .cred-body { background:#1a1b2e!important; }
  .cred-row { border-bottom-color:#2a2b45!important; }
  .cred-row .value { color:#c8c8e8!important; }
  th { background:#0f1117!important; color:#8888c0!important; border-bottom-color:#2a2b45!important; }
  td { color:#9090b8!important; border-bottom-color:#2a2b45!important; }
  tr:hover td { background:#1e1f35!important; }
  .tag-green { background:#14532d!important; color:#4ade80!important; }
  .tag-blue  { background:#1e3a5f!important; color:#60a5fa!important; }
  .tag-orange{ background:#7c2d12!important; color:#fb923c!important; }
  .tag-purple{ background:#4c1d95!important; color:#a78bfa!important; }
  .alert-warn { background:#451a03!important; border-color:#92400e!important; color:#fcd34d!important; }
  .alert-info { background:#1e3a5f!important; border-color:#1d4ed8!important; color:#93c5fd!important; }
  .alert-ok   { background:#14532d!important; border-color:#15803d!important; color:#86efac!important; }
  .badge-warn { background:#78350f!important; color:#fcd34d!important; }
  footer { border-top-color:#2a2b45!important; color:#6668a0!important; }
`

const LIGHT_OVERRIDES = `
  body { margin:0!important; padding:40px 48px!important; background:#f4f6fb!important; color:#1e2130!important; }
  @media(max-width:700px){body{padding:24px 20px!important;}}
  .section { background:#fff!important; box-shadow:0 1px 4px rgba(0,0,0,.06)!important; }
  .section h2 { color:#12122a!important; border-bottom-color:#e8eaf2!important; }
  .section h3 { color:#2c2f50!important; }
  .section p, .section ul { color:#3c4060!important; }
  .cred-card { border-color:#e0e4f2!important; }
  .cred-body { background:#fff!important; }
  .cred-row { border-bottom-color:#f0f2f8!important; }
  .cred-row .value { color:#1e2130!important; }
  th { background:#f4f6fb!important; color:#5558a0!important; border-bottom-color:#e0e4f2!important; }
  td { color:#3c4060!important; border-bottom-color:#f0f2f8!important; }
  tr:hover td { background:#f9fafb!important; }
  .tag-green { background:#dcfce7!important; color:#15803d!important; }
  .tag-blue  { background:#dbeafe!important; color:#1d4ed8!important; }
  .tag-orange{ background:#ffedd5!important; color:#c2410c!important; }
  .tag-purple{ background:#ede9fe!important; color:#7c3aed!important; }
  .alert-warn { background:#fef3c7!important; border-color:#fcd34d!important; color:#78350f!important; }
  .alert-info { background:#eff6ff!important; border-color:#bfdbfe!important; color:#1e40af!important; }
  .alert-ok   { background:#f0fdf4!important; border-color:#bbf7d0!important; color:#14532d!important; }
  .badge-warn { background:#fef3c7!important; color:#92400e!important; }
  footer { border-top-color:#e0e4f2!important; color:#9090b8!important; }
`

function ArticleViewer({ article, onBack, theme }) {
  const [html, setHtml]       = useState('')
  const [loading, setLoading] = useState(true)
  const [error,   setError]   = useState(false)
  const iframeRef = useRef(null)

  useEffect(() => {
    setLoading(true)
    setError(false)
    fetch(`/kb/${article.file}`)
      .then(r => { if (!r.ok) throw new Error('Not found'); return r.text() })
      .then(text => { setHtml(text); setLoading(false) })
      .catch(() => { setError(true); setLoading(false) })
  }, [article.file])

  function injectTheme() {
    try {
      const doc = iframeRef.current?.contentDocument
      if (!doc) return
      let style = doc.getElementById('ws-theme')
      if (!style) {
        style = doc.createElement('style')
        style.id = 'ws-theme'
        doc.head.appendChild(style)
      }
      style.textContent = theme === 'dark' ? DARK_OVERRIDES : LIGHT_OVERRIDES
    } catch { /* cross-origin guard */ }
  }

  // Re-inject whenever theme changes (after iframe has loaded)
  useEffect(() => {
    if (!loading) injectTheme()
  }, [theme, loading])

  function onIframeLoad() {
    injectTheme()
  }

  const cat = KB_CATEGORIES.find(c => c.id === article.category)

  return (
    <div className="kb-viewer">
      {/* Viewer topbar */}
      <div className="kb-viewer-bar">
        <button className="kb-back-btn" onClick={onBack}>
          <i className="fa-solid fa-arrow-left" /> Back to Knowledge Base
        </button>
        <div className="kb-viewer-meta">
          <span className="kb-viewer-cat">
            <i className={`fa-solid ${cat?.icon}`} /> {cat?.label}
          </span>
          <span><i className="fa-regular fa-clock" /> {article.readTime} min read</span>
          <a
            href={`/kb/${article.file}`}
            target="_blank"
            rel="noreferrer"
            className="kb-open-btn"
            onClick={e => e.stopPropagation()}
          >
            <i className="fa-solid fa-arrow-up-right-from-square" /> Open full page
          </a>
        </div>
      </div>

      {/* Content */}
      <div className="kb-viewer-content">
        {loading && (
          <div className="kb-viewer-loading">
            <i className="fa-solid fa-circle-notch fa-spin" />
            <span>Loading article…</span>
          </div>
        )}
        {error && (
          <div className="kb-viewer-error">
            <i className="fa-solid fa-triangle-exclamation" />
            <span>Could not load article. <a href={`/kb/${article.file}`} target="_blank" rel="noreferrer">Open directly</a></span>
          </div>
        )}
        {!loading && !error && (
          <iframe
            ref={iframeRef}
            className="kb-iframe"
            srcDoc={html}
            title={article.title}
            onLoad={onIframeLoad}
            sandbox="allow-same-origin allow-popups"
          />
        )}
      </div>
    </div>
  )
}

export default function KnowledgeBase({ theme = 'dark' }) {
  const [search,      setSearch]      = useState('')
  const [activeCategory, setActiveCategory] = useState('all')
  const [openArticle, setOpenArticle] = useState(null)

  const filtered = KB_ARTICLES.filter(a => {
    const matchCat    = activeCategory === 'all' || a.category === activeCategory
    const q           = search.toLowerCase()
    const matchSearch = !q || a.title.toLowerCase().includes(q)
                           || a.excerpt.toLowerCase().includes(q)
                           || a.tags.some(t => t.toLowerCase().includes(q))
    return matchCat && matchSearch
  })

  const featured  = filtered.filter(a => a.featured)
  const rest       = filtered.filter(a => !a.featured)

  if (openArticle) {
    return <ArticleViewer article={openArticle} onBack={() => setOpenArticle(null)} theme={theme} />
  }

  return (
    <div className="kb-shell">

      {/* Category tabs */}
      <div className="kb-cats">
        <button
          className={`kb-cat-btn${activeCategory === 'all' ? ' active' : ''}`}
          onClick={() => setActiveCategory('all')}
        >
          <i className="fa-solid fa-border-all" /> All Articles
          <span className="kb-cat-count">{KB_ARTICLES.length}</span>
        </button>
        {KB_CATEGORIES.map(cat => {
          const count = KB_ARTICLES.filter(a => a.category === cat.id).length
          if (!count) return null
          return (
            <button
              key={cat.id}
              className={`kb-cat-btn${activeCategory === cat.id ? ' active' : ''}`}
              onClick={() => setActiveCategory(cat.id)}
            >
              <i className={`fa-solid ${cat.icon}`} /> {cat.label}
              <span className="kb-cat-count">{count}</span>
            </button>
          )
        })}
      </div>

      {/* Results */}
      <div className="kb-main">
        {filtered.length === 0 ? (
          <div className="kb-empty">
            <i className="fa-solid fa-magnifying-glass" />
            <h3>No articles found</h3>
            <p>Try a different search term or category.</p>
            <button className="kb-reset-btn" onClick={() => { setSearch(''); setActiveCategory('all') }}>
              Clear filters
            </button>
          </div>
        ) : (
          <>
            {/* Featured */}
            {featured.length > 0 && (
              <section className="kb-section">
                <div className="kb-section-label">
                  <i className="fa-solid fa-star" /> Featured
                </div>
                <div className="kb-grid kb-grid-featured">
                  {featured.map(a => <ArticleCard key={a.id} article={a} onOpen={setOpenArticle} />)}
                </div>
              </section>
            )}

            {/* All / rest */}
            {rest.length > 0 && (
              <section className="kb-section">
                {featured.length > 0 && (
                  <div className="kb-section-label">
                    <i className="fa-solid fa-file-lines" /> All Articles
                  </div>
                )}
                <div className="kb-grid">
                  {rest.map(a => <ArticleCard key={a.id} article={a} onOpen={setOpenArticle} />)}
                </div>
              </section>
            )}

            <p className="kb-results-count">
              Showing {filtered.length} of {KB_ARTICLES.length} article{KB_ARTICLES.length !== 1 ? 's' : ''}
            </p>
          </>
        )}
      </div>
    </div>
  )
}
