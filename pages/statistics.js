import { useState, useEffect } from 'react'
import Head from 'next/head'
import Link from 'next/link'

// Cosy palette for the charts.
const C = {
  ink: '#3A332D', faint: '#8A7E73', rule: '#E2DACB', link: '#9A4A2A',
  sage: '#6F7F5C', star: '#B38B5D', paper: '#F6F1E7',
}
const FONT = "'Newsreader', Georgia, serif"
const GENRE_COLORS = ['#9A4A2A', '#6F7F5C', '#B38B5D', '#C4A08A', '#A7B2B8', '#A9B39A']

export default function Statistics() {
  const [books, setBooks] = useState([])
  const [loading, setLoading] = useState(true)
  const [hoveredDot, setHoveredDot] = useState(null)
  const [hoveredSlice, setHoveredSlice] = useState(null)

  useEffect(() => {
    fetch('/api/books')
      .then(res => res.json())
      .then(data => { if (Array.isArray(data)) setBooks(data); setLoading(false) })
      .catch(() => setLoading(false))
  }, [])

  const getMonthlyData = () => {
    const months = {}
    books.forEach(book => {
      const dateStr = book.dateFinished || book.createdAt
      if (dateStr) {
        const d = new Date(dateStr)
        const key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0')
        months[key] = (months[key] || 0) + 1
      }
    })
    const now = new Date()
    const filled = []
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
      const key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0')
      filled.push([key, months[key] || 0])
    }
    return filled
  }

  const getStreaks = () => {
    const months = {}
    books.forEach(book => {
      const dateStr = book.dateFinished || book.createdAt
      if (dateStr) {
        const d = new Date(dateStr)
        const key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0')
        months[key] = true
      }
    })
    const sortedKeys = Object.keys(months).sort()
    if (sortedKeys.length === 0) return { current: 0, longest: 0 }
    let longest = 1, current = 1
    for (let i = 1; i < sortedKeys.length; i++) {
      const prev = new Date(sortedKeys[i - 1] + '-01')
      const cur = new Date(sortedKeys[i] + '-01')
      prev.setMonth(prev.getMonth() + 1)
      if (prev.getFullYear() === cur.getFullYear() && prev.getMonth() === cur.getMonth()) {
        current++; if (current > longest) longest = current
      } else { current = 1 }
    }
    const now = new Date()
    const thisMonth = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0')
    const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1)
    const lastMonthKey = lastMonth.getFullYear() + '-' + String(lastMonth.getMonth() + 1).padStart(2, '0')
    const lastKey = sortedKeys[sortedKeys.length - 1]
    const isActive = lastKey === thisMonth || lastKey === lastMonthKey
    return { current: isActive ? current : 0, longest }
  }

  const getGenreBreakdown = () => {
    const genres = {}
    books.forEach(book => {
      const bookGenres = book.genre ? book.genre.split(', ').filter(Boolean) : ['Uncategorized']
      if (bookGenres.length === 0) bookGenres.push('Uncategorized')
      bookGenres.forEach(g => { genres[g] = (genres[g] || 0) + 1 })
    })
    return Object.entries(genres).sort((a, b) => b[1] - a[1]).slice(0, 6)
  }

  const getCumulativeData = () => {
    const months = {}
    books.forEach(book => {
      const dateStr = book.dateFinished || book.createdAt
      if (dateStr) {
        const d = new Date(dateStr)
        const key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0')
        months[key] = (months[key] || 0) + 1
      }
    })
    const sorted = Object.entries(months).sort((a, b) => a[0].localeCompare(b[0]))
    if (sorted.length === 0) return []
    const filled = []
    const start = new Date(sorted[0][0] + '-01')
    const end = new Date(sorted[sorted.length - 1][0] + '-01')
    const cur = new Date(start)
    let cumulative = 0
    while (cur <= end) {
      const key = cur.getFullYear() + '-' + String(cur.getMonth() + 1).padStart(2, '0')
      const found = sorted.find(s => s[0] === key)
      cumulative += found ? found[1] : 0
      filled.push([key, cumulative])
      cur.setMonth(cur.getMonth() + 1)
    }
    return filled
  }

  const totalPages = books.reduce((sum, b) => sum + (parseInt(b.pages) || 0), 0)
  const avgPagesPerBook = books.length > 0 ? Math.round(totalPages / books.length) : 0
  const streaks = getStreaks()
  const monthlyData = getMonthlyData()
  const genreBreakdown = getGenreBreakdown()
  const cumulativeData = getCumulativeData()

  const monthNames = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
  const svgW = 800, svgH = 250
  const pad = { top: 30, right: 40, bottom: 40, left: 50 }
  const chartW = svgW - pad.left - pad.right
  const chartH = svgH - pad.top - pad.bottom
  const maxVal = Math.max(...monthlyData.map(d => d[1]), 1)

  const getPoint = (i) => {
    const x = pad.left + (i * (chartW / Math.max(monthlyData.length - 1, 1)))
    const y = pad.top + chartH - (monthlyData[i][1] / maxVal) * chartH
    return { x, y }
  }
  const linePath = monthlyData.map((_, i) => { const { x, y } = getPoint(i); return `${i === 0 ? 'M' : 'L'} ${x} ${y}` }).join(' ')
  const areaPath = monthlyData.length > 0
    ? `M ${pad.left} ${pad.top + chartH} ` + monthlyData.map((_, i) => { const { x, y } = getPoint(i); return `L ${x} ${y}` }).join(' ') + ` L ${pad.left + chartW} ${pad.top + chartH} Z`
    : ''

  const cumSvgW = 800, cumSvgH = 250
  const cumPad = { top: 30, right: 40, bottom: 40, left: 50 }
  const cumChartW = cumSvgW - cumPad.left - cumPad.right
  const cumChartH = cumSvgH - cumPad.top - cumPad.bottom
  const cumMaxVal = cumulativeData.length > 0 ? Math.max(...cumulativeData.map(d => d[1]), 1) : 1
  const getCumPoint = (i) => {
    const x = cumPad.left + (i * (cumChartW / Math.max(cumulativeData.length - 1, 1)))
    const y = cumPad.top + cumChartH - (cumulativeData[i][1] / cumMaxVal) * cumChartH
    return { x, y }
  }
  const getCumSmoothPath = () => {
    if (cumulativeData.length === 0) return ''
    const points = cumulativeData.map((_, i) => getCumPoint(i))
    let path = `M ${points[0].x} ${points[0].y}`
    for (let i = 1; i < points.length; i++) {
      const prev = points[i - 1], cur = points[i]
      const cpx = (prev.x + cur.x) / 2
      path += ` C ${cpx} ${prev.y}, ${cpx} ${cur.y}, ${cur.x} ${cur.y}`
    }
    return path
  }
  const cumLinePath = getCumSmoothPath()
  const cumAreaPath = cumulativeData.length > 0
    ? `M ${cumPad.left} ${cumPad.top + cumChartH} L ${getCumPoint(0).x} ${getCumPoint(0).y} ` +
      (() => {
        const points = cumulativeData.map((_, i) => getCumPoint(i))
        let p = ''
        for (let i = 1; i < points.length; i++) {
          const prev = points[i - 1], cur = points[i]
          const cpx = (prev.x + cur.x) / 2
          p += `C ${cpx} ${prev.y}, ${cpx} ${cur.y}, ${cur.x} ${cur.y} `
        }
        return p
      })() + `L ${cumPad.left + cumChartW} ${cumPad.top + cumChartH} Z`
    : ''

  const pieR = 100, pieInner = 55, pieCX = 150, pieCY = 150
  const getSlicePath = (startAngle, endAngle) => {
    const startRad = (startAngle - 90) * (Math.PI / 180)
    const endRad = (endAngle - 90) * (Math.PI / 180)
    const largeArc = endAngle - startAngle > 180 ? 1 : 0
    const x1 = pieCX + pieR * Math.cos(startRad), y1 = pieCY + pieR * Math.sin(startRad)
    const x2 = pieCX + pieR * Math.cos(endRad), y2 = pieCY + pieR * Math.sin(endRad)
    const ix1 = pieCX + pieInner * Math.cos(endRad), iy1 = pieCY + pieInner * Math.sin(endRad)
    const ix2 = pieCX + pieInner * Math.cos(startRad), iy2 = pieCY + pieInner * Math.sin(startRad)
    return [`M ${x1} ${y1}`, `A ${pieR} ${pieR} 0 ${largeArc} 1 ${x2} ${y2}`, `L ${ix1} ${iy1}`, `A ${pieInner} ${pieInner} 0 ${largeArc} 0 ${ix2} ${iy2}`, 'Z'].join(' ')
  }
  let currentAngle = 0
  const slices = genreBreakdown.map(([genre, count], i) => {
    const pct = (count / books.length) * 360
    const start = currentAngle, end = currentAngle + pct
    currentAngle = end
    return { genre, count, start, end, color: GENRE_COLORS[i % GENRE_COLORS.length], pct: ((count / books.length) * 100).toFixed(1) }
  })

  return (
    <div className="cosy-page">
      <Head><title>reading stats · humblespace</title></Head>
      <main className="cosy-col cosy-col--wide" style={st.col}>
        <nav aria-label="Main" style={st.nav}>
          <Link href="/bookshelf" style={st.navLink}>← bookshelf</Link>
          <Link href="/" style={st.navLink}>humblespace</Link>
        </nav>

        <header style={st.header}>
          <h1 style={st.h1}>reading stats</h1>
          <p style={st.intro}>The reading, quietly counted.</p>
        </header>

        {loading ? (
          <p style={st.subtle}>counting the books…</p>
        ) : books.length === 0 ? (
          <p style={st.subtle}>no books yet.</p>
        ) : (
          <>
            <div style={st.statRow}>
              {[
                { value: books.length, label: 'books' },
                { value: totalPages.toLocaleString(), label: 'pages' },
                { value: streaks.current, label: 'month streak' },
                { value: avgPagesPerBook, label: 'avg pages / book' },
              ].map((stat, i) => (
                <div key={i} style={st.statTile}>
                  <div style={st.statValue}>{stat.value}</div>
                  <div style={st.statLabel}>{stat.label}</div>
                </div>
              ))}
            </div>

            {monthlyData.length > 0 && (
              <section style={st.section}>
                <h2 style={st.h2}>reading cadence</h2>
                <p style={st.sub}>books finished per month</p>
                <div style={st.chart}>
                  <svg viewBox={`0 0 ${svgW} ${svgH}`} style={st.svg} preserveAspectRatio="xMidYMid meet">
                    <defs>
                      <linearGradient id="areaGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                        <stop offset="0%" stopColor={C.link} stopOpacity="0.28" />
                        <stop offset="100%" stopColor={C.link} stopOpacity="0.03" />
                      </linearGradient>
                    </defs>
                    {[0, 1, 2, 3, 4].map(i => {
                      const y = pad.top + (chartH / 4) * i
                      const val = Math.round(maxVal - (maxVal / 4) * i)
                      return (
                        <g key={i}>
                          <line x1={pad.left} y1={y} x2={svgW - pad.right} y2={y} stroke={C.rule} strokeWidth="1" strokeDasharray="4" />
                          <text x={pad.left - 10} y={y + 4} textAnchor="end" fontSize="11" fill={C.faint} fontFamily={FONT}>{val}</text>
                        </g>
                      )
                    })}
                    <path d={areaPath} fill="url(#areaGrad)" />
                    <path d={linePath} fill="none" stroke={C.link} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                    {monthlyData.map((d, i) => {
                      const { x, y } = getPoint(i)
                      const parts = d[0].split('-')
                      const label = monthNames[parseInt(parts[1]) - 1] + " '" + parts[0].slice(2)
                      const step = Math.max(1, Math.floor(monthlyData.length / 8))
                      const showLabel = i % step === 0 || i === monthlyData.length - 1
                      const isHovered = hoveredDot === i
                      return (
                        <g key={i} onMouseEnter={() => setHoveredDot(i)} onMouseLeave={() => setHoveredDot(null)} style={{ cursor: 'pointer' }}>
                          <circle cx={x} cy={y} r={isHovered ? 7 : 4} fill={C.link} stroke={C.paper} strokeWidth="2" style={{ transition: 'r 0.2s ease' }} />
                          {isHovered && <text x={x} y={y - 14} textAnchor="middle" fontSize="13" fontWeight="500" fill={C.ink} fontFamily={FONT}>{d[1]}</text>}
                          {showLabel && <text x={x} y={svgH - 8} textAnchor="middle" fontSize="10" fill={C.faint} fontFamily={FONT}>{label}</text>}
                        </g>
                      )
                    })}
                  </svg>
                </div>
              </section>
            )}

            {genreBreakdown.length > 0 && (
              <section style={st.section}>
                <h2 style={st.h2}>favourite genres</h2>
                <p style={st.sub}>what the shelf leans toward</p>
                <div style={st.pieSection}>
                  <svg viewBox="0 0 300 300" style={st.pieSvg}>
                    {slices.map((slice, i) => (
                      <path key={i} d={getSlicePath(slice.start, slice.end)} fill={slice.color} stroke={C.paper} strokeWidth="2"
                        style={{ transition: 'opacity 0.3s ease', opacity: hoveredSlice !== null && hoveredSlice !== i ? 0.5 : 1, cursor: 'pointer' }}
                        onMouseEnter={() => setHoveredSlice(i)} onMouseLeave={() => setHoveredSlice(null)} />
                    ))}
                    <circle cx={pieCX} cy={pieCY} r={pieInner - 5} fill={C.paper} />
                    <text x={pieCX} y={pieCY - 4} textAnchor="middle" fontSize="30" fontWeight="500" fill={C.link} fontFamily={FONT}>{books.length}</text>
                    <text x={pieCX} y={pieCY + 16} textAnchor="middle" fontSize="12" fill={C.faint} fontFamily={FONT} fontStyle="italic">books</text>
                  </svg>
                  <div style={st.legend}>
                    {slices.map((slice, i) => (
                      <div key={i} style={{ ...st.legendItem, opacity: hoveredSlice !== null && hoveredSlice !== i ? 0.5 : 1 }}
                        onMouseEnter={() => setHoveredSlice(i)} onMouseLeave={() => setHoveredSlice(null)}>
                        <span style={{ ...st.legendDot, background: slice.color }} />
                        <span style={st.legendText}>
                          <span style={st.legendGenre}>{slice.genre.toLowerCase()}</span>
                          <span style={st.legendCount}> {slice.count} · {slice.pct}%</span>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            )}

            {cumulativeData.length > 1 && (
              <section style={st.section}>
                <h2 style={st.h2}>total books read</h2>
                <p style={st.sub}>cumulative, over time</p>
                <div style={st.chart}>
                  <svg viewBox={`0 0 ${cumSvgW} ${cumSvgH}`} style={st.svg} preserveAspectRatio="xMidYMid meet">
                    <defs>
                      <linearGradient id="cumAreaGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                        <stop offset="0%" stopColor={C.sage} stopOpacity="0.25" />
                        <stop offset="100%" stopColor={C.sage} stopOpacity="0.03" />
                      </linearGradient>
                    </defs>
                    {[0, 1, 2, 3, 4].map(i => {
                      const y = cumPad.top + (cumChartH / 4) * i
                      const val = Math.round(cumMaxVal - (cumMaxVal / 4) * i)
                      return (
                        <g key={i}>
                          <line x1={cumPad.left} y1={y} x2={cumSvgW - cumPad.right} y2={y} stroke={C.rule} strokeWidth="1" strokeDasharray="4" />
                          <text x={cumPad.left - 10} y={y + 4} textAnchor="end" fontSize="11" fill={C.faint} fontFamily={FONT}>{val}</text>
                        </g>
                      )
                    })}
                    <path d={cumAreaPath} fill="url(#cumAreaGrad)" />
                    <path d={cumLinePath} fill="none" stroke={C.sage} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                    {cumulativeData.map((d, i) => {
                      const { x } = getCumPoint(i)
                      const parts = d[0].split('-')
                      const label = monthNames[parseInt(parts[1]) - 1] + " '" + parts[0].slice(2)
                      const step = Math.max(1, Math.floor(cumulativeData.length / 10))
                      const showLabel = i % step === 0 || i === cumulativeData.length - 1
                      return showLabel ? <text key={i} x={x} y={cumSvgH - 8} textAnchor="middle" fontSize="10" fill={C.faint} fontFamily={FONT}>{label}</text> : null
                    })}
                  </svg>
                </div>
              </section>
            )}

            <section style={st.section}>
              <h2 style={st.h2}>monthly activity</h2>
              <p style={st.sub}>the last twelve months</p>
              <div style={st.heatGrid}>
                {monthlyData.map(([month, count]) => {
                  const parts = month.split('-')
                  const label = monthNames[parseInt(parts[1]) - 1] + " '" + parts[0].slice(2)
                  const opacity = count > 0 ? Math.min(0.25 + (count / Math.max(...monthlyData.map(d => d[1]))) * 0.7, 1) : 0.06
                  return (
                    <div key={month} style={{ ...st.heatCell, background: `rgba(154,74,42,${opacity})` }}>
                      <span style={st.heatCount}>{count}</span>
                      <span style={st.heatMonth}>{label}</span>
                    </div>
                  )
                })}
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  )
}

const st = {
  col: { padding: '56px 0 80px', display: 'flex', flexDirection: 'column', gap: '40px' },
  nav: { display: 'flex', justifyContent: 'space-between', gap: '16px', fontSize: '17px', fontStyle: 'italic' },
  navLink: { color: 'var(--ink-muted)', padding: '10px 0' },
  header: { display: 'flex', flexDirection: 'column', gap: '10px' },
  h1: { fontSize: '40px', fontWeight: 500, letterSpacing: '-0.01em' },
  intro: { fontSize: '19px', lineHeight: 1.55, color: 'var(--ink-soft)' },
  subtle: { fontSize: '18px', fontStyle: 'italic', color: 'var(--ink-faint)' },

  statRow: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '24px' },
  statTile: { display: 'flex', flexDirection: 'column', gap: '4px', paddingTop: '16px', borderTop: '1px solid var(--rule)' },
  statValue: { fontSize: '40px', fontWeight: 500, color: 'var(--ink)', lineHeight: 1 },
  statLabel: { fontSize: '15px', fontStyle: 'italic', color: 'var(--ink-faint)' },

  section: { display: 'flex', flexDirection: 'column', gap: '8px' },
  h2: { fontSize: '22px', fontWeight: 500 },
  sub: { fontSize: '16px', fontStyle: 'italic', color: 'var(--ink-faint)', marginBottom: '8px' },
  chart: { marginTop: '4px' },
  svg: { width: '100%', height: 'auto', display: 'block' },

  pieSection: { display: 'flex', gap: '40px', alignItems: 'center', flexWrap: 'wrap', marginTop: '8px' },
  pieSvg: { width: '220px', height: '220px', flexShrink: 0 },
  legend: { display: 'flex', flexDirection: 'column', gap: '10px' },
  legendItem: { display: 'flex', alignItems: 'baseline', gap: '10px', transition: 'opacity 0.3s ease' },
  legendDot: { width: '14px', height: '14px', borderRadius: '3px', flexShrink: 0, transform: 'translateY(2px)' },
  legendText: { fontSize: '17px' },
  legendGenre: { color: 'var(--ink)' },
  legendCount: { color: 'var(--ink-faint)', fontStyle: 'italic', fontSize: '15px' },

  heatGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(72px, 1fr))', gap: '8px', marginTop: '8px' },
  heatCell: { borderRadius: '6px', padding: '12px 6px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px' },
  heatCount: { fontSize: '20px', fontWeight: 500, color: 'var(--ink)' },
  heatMonth: { fontSize: '12px', fontStyle: 'italic', color: 'var(--ink-faint)' },
}
