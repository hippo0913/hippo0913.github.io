#!/usr/bin/env node
'use strict'
import { spawn } from 'child_process'
import fs from 'fs'
import http from 'http'
import os from 'os'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = path.resolve(__dirname, '..')
const PUBLIC_DIR = path.join(REPO_ROOT, 'public')

const LOCALES = [
  { code: 'zh', prefix: '', searchQuery: 'tmux' },
  { code: 'en', prefix: '/en', searchQuery: 'tmux' },
  { code: 'ja', prefix: '/ja', searchQuery: 'tmux' },
  { code: 'ko', prefix: '/ko', searchQuery: 'tmux' },
  { code: 'zh-tw', prefix: '/zh-tw', searchQuery: 'tmux' },
  { code: 'es', prefix: '/es', searchQuery: 'tmux' },
  { code: 'fr', prefix: '/fr', searchQuery: 'tmux' },
  { code: 'ru', prefix: '/ru', searchQuery: 'tmux' }
]

const PAGES = [
  { name: 'home', path: '/' },
  { name: 'about', path: '/about/' },
  { name: 'post_06_imgs', path: '/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/' },
  { name: 'post_01_arch', path: '/2026/11/28/antigravity/01-antigravity-overview-and-architecture/' },
  { name: 'post_04_mermaid', path: '/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/' }
]

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8'
}

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms))
}

function parseArgs(argv) {
  let mode = 'local'
  let origin = 'https://hippo0913.com'
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--local') {
      mode = 'local'
    } else if (argv[i] === '--url' && argv[i + 1]) {
      mode = 'remote'
      origin = argv[++i].replace(/\/+$/, '')
    }
  }
  return { mode, origin }
}

function findChromeBinary() {
  const candidates = [
    process.env.CHROME_BIN,
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium-browser',
    '/usr/bin/chromium'
  ].filter(Boolean)
  for (const bin of candidates) {
    if (fs.existsSync(bin)) return bin
  }
  throw new Error(`No Chrome/Chromium binary found (checked: ${candidates.join(', ')})`)
}

function startStaticServer(rootDir) {
  if (!fs.existsSync(path.join(rootDir, 'index.html'))) {
    throw new Error(`Static root ${rootDir} missing index.html — run "npm run build" first.`)
  }
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const reqPath = (req.url || '/').split('?')[0].split('#')[0]
      let decoded = reqPath
      try {
        decoded = decodeURIComponent(reqPath)
      } catch (_) {}
      const rel = decoded.replace(/^\/+/, '')
      let filePath = path.join(rootDir, rel)
      if (filePath !== rootDir && !filePath.startsWith(rootDir + path.sep)) {
        res.writeHead(403)
        res.end('Forbidden')
        return
      }
      if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
        filePath = path.join(filePath, 'index.html')
      }
      if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
        res.writeHead(404)
        res.end('Not Found')
        return
      }
      const ext = path.extname(filePath).toLowerCase()
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' })
      fs.createReadStream(filePath).pipe(res)
    })
    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address()
      resolve({ server, origin: `http://127.0.0.1:${addr.port}` })
    })
  })
}

async function startChromeOnce() {
  const chromeBin = findChromeBinary()
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hippo-audit-chrome-'))
  const port = 19222 + Math.floor(Math.random() * 500)
  let stderrBuf = ''
  let exitCode = null
  const proc = spawn(chromeBin, [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--disable-background-networking',
    '--disable-extensions',
    '--no-first-run',
    '--remote-debugging-address=127.0.0.1',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${userDir}`,
    'about:blank'
  ], { stdio: ['ignore', 'pipe', 'pipe'] })
  proc.stderr.on('data', chunk => {
    if (stderrBuf.length < 4000) stderrBuf += chunk.toString('utf8')
  })
  proc.on('exit', code => {
    exitCode = code
  })

  let wsUrl = null
  for (let i = 0; i < 120; i++) {
    if (exitCode !== null) break
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`)
      const list = await res.json()
      const page = list.find(t => t.type === 'page' && t.webSocketDebuggerUrl)
      if (page) {
        wsUrl = page.webSocketDebuggerUrl
        break
      }
    } catch (_) {}
    await sleep(250)
  }
  if (!wsUrl) {
    try { proc.kill('SIGKILL') } catch (_) {}
    try { fs.rmSync(userDir, { recursive: true, force: true }) } catch (_) {}
    throw new Error(`Failed to start headless Chrome CDP (bin=${chromeBin}, exit=${exitCode}): ${stderrBuf.trim().slice(0, 600)}`)
  }
  return { proc, wsUrl, userDir }
}

async function startChrome() {
  let lastErr = null
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      return await startChromeOnce()
    } catch (err) {
      lastErr = err
      if (attempt < 2) {
        console.warn(`[verify-site] Chrome launch attempt ${attempt} failed, retrying... (${err.message})`)
        await sleep(1000)
      }
    }
  }
  throw lastErr
}

class CDP {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl)
    this.id = 0
    this.pending = new Map()
    this.listeners = new Map()
    this.ready = new Promise((resolve, reject) => {
      this.ws.onopen = resolve
      this.ws.onerror = reject
    })
    this.ws.onmessage = ev => {
      const msg = JSON.parse(ev.data)
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id)
        this.pending.delete(msg.id)
        if (msg.error) reject(new Error(msg.error.message))
        else resolve(msg.result)
      } else if (msg.method && this.listeners.has(msg.method)) {
        for (const fn of this.listeners.get(msg.method)) fn(msg.params)
      }
    }
  }
  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, [])
    this.listeners.get(method).push(fn)
  }
  send(method, params = {}) {
    const id = ++this.id
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      this.ws.send(JSON.stringify({ id, method, params }))
    })
  }
  async eval(expr) {
    const r = await this.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text || JSON.stringify(r.exceptionDetails))
    return r.result.value
  }
  close() {
    this.ws.close()
  }
}

async function main() {
  const { mode, origin: argOrigin } = parseArgs(process.argv.slice(2))
  let serverObj = null
  let origin = argOrigin
  let proc = null
  let userDir = null
  let cdp = null
  const issues = []
  const tStart = Date.now()

  try {
    if (mode === 'local') {
      serverObj = await startStaticServer(PUBLIC_DIR)
      origin = serverObj.origin
    }
    console.log(`[verify-site] Auditing ${LOCALES.length * PAGES.length} pages via headless Chrome (${mode}: ${origin})`)

    const started = await startChrome()
    proc = started.proc
    userDir = started.userDir
    cdp = new CDP(started.wsUrl)
    await cdp.ready
    await cdp.send('Page.enable')
    await cdp.send('Runtime.enable')
    await cdp.send('Network.enable')

    let consoleErrors = []
    let pageErrors = []
    let badStatuses = []

    cdp.on('Runtime.consoleAPICalled', p => {
      if (p.type === 'error') {
        const txt = p.args.map(a => a.value ?? a.description ?? '').join(' ')
        if (!/vercount|giscus|busuanzi|googletagmanager|google-analytics/i.test(txt)) {
          consoleErrors.push(txt)
        }
      }
    })
    cdp.on('Runtime.exceptionThrown', p => {
      pageErrors.push(p.exceptionDetails?.exception?.description || p.exceptionDetails?.text || 'exception')
    })
    cdp.on('Network.responseReceived', p => {
      if (p.response.status >= 400) {
        const u = p.response.url || ''
        if (u.startsWith(origin) || !/vercount|giscus|busuanzi|fonts\.googleapis|googletagmanager|google-analytics/i.test(u)) {
          badStatuses.push(`${p.response.status} ${u}`)
        }
      }
    })

    for (const loc of LOCALES) {
      for (const pg of PAGES) {
        const url = `${origin}${loc.prefix}${pg.path}`
        consoleErrors = []
        pageErrors = []
        badStatuses = []

        await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
        let didLoad = false
        const loaded = new Promise(resolve => {
          cdp.listeners.set('Page.loadEventFired', [() => { didLoad = true; resolve() }])
        })
        const navRes = await cdp.send('Page.navigate', { url })
        await Promise.race([loaded, sleep(15000)])
        await sleep(mode === 'local' ? 400 : 900)

        const audit = await cdp.eval(`(async () => {
          const res = {
            overflowDesktop1440: document.documentElement.scrollWidth - window.innerWidth,
            brokenImgs: [],
            imgSrcs: [],
            totalImgs: 0,
            navOverlap: false,
            navWrapped: false,
            highlightToolsCount: document.querySelectorAll('#article-container .highlight-tools').length,
            codeFiguresCount: document.querySelectorAll('#article-container figure.highlight').length,
            zoomTest: null,
            mermaidCount: document.querySelectorAll('.mermaid-wrap').length,
            mermaidSvgs: 0,
            mermaidErrors: 0,
            mermaidBtnOverlaps: 0,
            searchResultCount: null,
            asideWordBreak: null
          };

          const asideContent = document.querySelector('#aside-content .aside-list > .aside-list-item .content');
          if (asideContent) res.asideWordBreak = getComputedStyle(asideContent).wordBreak;

          const imgs = Array.from(document.querySelectorAll('#article-container img'));
          res.totalImgs = imgs.length;
          for (const img of imgs) {
            img.loading = 'eager';
            img.scrollIntoView({ behavior: 'instant', block: 'center' });
          }
          const t0 = Date.now();
          while (Date.now() - t0 < 12000) {
            if (imgs.every(i => i.complete && i.naturalWidth > 0)) break;
            await new Promise(r => setTimeout(r, 200));
          }
          window.scrollTo(0, 0);
          for (const img of imgs) {
            res.imgSrcs.push(img.getAttribute('src') || '');
            if (!img.complete || img.naturalWidth === 0) res.brokenImgs.push(img.getAttribute('src'));
          }

          const nav = document.getElementById('nav');
          if (nav) {
            const menus = Array.from(nav.querySelectorAll('#menus .menus_item'));
            const tops = new Set(menus.map(m => Math.round(m.getBoundingClientRect().top)));
            if (tops.size > 1) res.navWrapped = true;
            const blogInfo = nav.querySelector('#blog-info');
            const menusEl = nav.querySelector('#menus');
            if (blogInfo && menusEl) {
              const br = blogInfo.getBoundingClientRect();
              const mr = menusEl.getBoundingClientRect();
              if (br.right > mr.left + 2 && Math.abs(br.top - mr.top) < 30) res.navOverlap = true;
            }
          }

          if (res.mermaidCount > 0) {
            const tm = Date.now();
            while (Date.now() - tm < 6000) {
              if (document.querySelectorAll('.mermaid-wrap svg').length >= res.mermaidCount) break;
              await new Promise(r => setTimeout(r, 200));
            }
            res.mermaidSvgs = document.querySelectorAll('.mermaid-wrap svg').length;
            document.querySelectorAll('.mermaid-wrap').forEach(w => {
              if (/Syntax error/i.test(w.textContent || '')) res.mermaidErrors++;
              const svg = w.querySelector('svg');
              const btn = w.querySelector('.mermaid-open-btn');
              if (svg && btn) {
                const sr = svg.getBoundingClientRect();
                const br = btn.getBoundingClientRect();
                if (br.width > 0 && br.height > 0 && br.bottom > sr.top + 2 && br.top < sr.bottom - 2 && br.left < sr.right - 2 && br.right > sr.left + 2) {
                  res.mermaidBtnOverlaps++;
                }
              }
            });
          }

          const firstImg = document.querySelector('#article-container img:not(.no-lightbox)');
          if (firstImg) {
            firstImg.scrollIntoView({ behavior: 'instant', block: 'center' });
            await new Promise(r => setTimeout(r, 150));
            const beforeW = Math.round(firstImg.getBoundingClientRect().width);
            firstImg.click();
            await new Promise(r => setTimeout(r, 450));
            const opened = document.querySelector('.medium-zoom-image--opened');
            const overlay = document.querySelector('.medium-zoom-overlay');
            const afterW = opened ? Math.round(opened.getBoundingClientRect().width) : 0;
            res.zoomTest = { ok: Boolean(opened && overlay && afterW > beforeW), beforeW, afterW };
            if (overlay) overlay.click();
            await new Promise(r => setTimeout(r, 200));
          }

          if (location.pathname === '/' || /^\\/(en|ja|ko|zh-tw|es|fr|ru)\\/?$/.test(location.pathname)) {
            const searchBtn = document.querySelector('#search-button .search, .social-icon.search');
            if (searchBtn) {
              searchBtn.click();
              const ts = Date.now();
              let input = null;
              while (Date.now() - ts < 4000) {
                input = document.querySelector('.local-search-input input');
                const dlg = document.querySelector('#local-search .search-dialog');
                if (input && dlg && getComputedStyle(dlg).display !== 'none') break;
                await new Promise(r => setTimeout(r, 120));
              }
              if (input) {
                const tr = Date.now();
                while (Date.now() - tr < 8000) {
                  input.focus();
                  input.value = ${JSON.stringify(loc.searchQuery)};
                  input.dispatchEvent(new Event('input', { bubbles: true }));
                  await new Promise(r => setTimeout(r, 250));
                  const cnt = document.querySelectorAll('#local-search-results .local-search-hit-item').length;
                  if (cnt > 0) { res.searchResultCount = cnt; break; }
                }
                if (res.searchResultCount === null) res.searchResultCount = 0;
              }
              const closeBtn = document.querySelector('#local-search .search-close-button');
              if (closeBtn) closeBtn.click();
            }
          }

          return res;
        })()`)

        await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false })
        await sleep(100)
        const d1280 = await cdp.eval(`(() => {
          const nav = document.getElementById('nav');
          const menus = nav ? Array.from(nav.querySelectorAll('#menus .menus_item')) : [];
          const tops = new Set(menus.map(m => Math.round(m.getBoundingClientRect().top)));
          let navOverlap1280 = false;
          const blogInfo = nav ? nav.querySelector('#blog-info') : null;
          const menusEl = nav ? nav.querySelector('#menus') : null;
          if (blogInfo && menusEl) {
            const br = blogInfo.getBoundingClientRect();
            const mr = menusEl.getBoundingClientRect();
            if (br.right > mr.left + 2 && Math.abs(br.top - mr.top) < 30) navOverlap1280 = true;
          }
          return { overflow: document.documentElement.scrollWidth - window.innerWidth, navWrapped1280: tops.size > 1, navOverlap1280 };
        })()`)

        await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
        await sleep(100)
        const overflowMobile = await cdp.eval('document.documentElement.scrollWidth - window.innerWidth')

        const pageProblems = []
        if (navRes?.errorText) pageProblems.push(`navError=${navRes.errorText}`)
        if (!didLoad) pageProblems.push('loadTimeout>15s')
        if (consoleErrors.length) pageProblems.push(`consoleErrors=${JSON.stringify(consoleErrors)}`)
        if (pageErrors.length) pageProblems.push(`pageErrors=${JSON.stringify(pageErrors)}`)
        if (badStatuses.length) pageProblems.push(`httpErrors=${JSON.stringify(badStatuses)}`)
        if (audit.brokenImgs.length) pageProblems.push(`brokenImgs=${JSON.stringify(audit.brokenImgs)}`)
        if (audit.overflowDesktop1440 > 2) pageProblems.push(`overflow1440=${audit.overflowDesktop1440}px`)
        if (d1280.overflow > 2) pageProblems.push(`overflow1280=${d1280.overflow}px`)
        if (overflowMobile > 2) pageProblems.push(`overflowMobile390=${overflowMobile}px`)
        if (audit.navWrapped) pageProblems.push('navWrapped@1440')
        if (d1280.navWrapped1280) pageProblems.push('navWrapped@1280')
        if (audit.navOverlap) pageProblems.push('navOverlap@1440')
        if (d1280.navOverlap1280) pageProblems.push('navOverlap@1280')
        if (audit.codeFiguresCount > 0 && audit.highlightToolsCount !== audit.codeFiguresCount) {
          pageProblems.push(`highlightTools=${audit.highlightToolsCount}/${audit.codeFiguresCount}`)
        }
        if (audit.zoomTest && !audit.zoomTest.ok) pageProblems.push(`zoomFailed=${JSON.stringify(audit.zoomTest)}`)
        if (audit.mermaidCount > 0 && (audit.mermaidSvgs < audit.mermaidCount || audit.mermaidErrors > 0 || audit.mermaidBtnOverlaps > 0)) {
          pageProblems.push(`mermaid=${audit.mermaidSvgs}/${audit.mermaidCount},errs=${audit.mermaidErrors},btnOverlap=${audit.mermaidBtnOverlaps}`)
        }
        if (pg.name === 'home' && (!audit.searchResultCount || audit.searchResultCount === 0)) {
          pageProblems.push(`searchFailed=${audit.searchResultCount}`)
        }
        if (audit.asideWordBreak === 'break-all') {
          pageProblems.push('asideWordBreak=break-all')
        }

        const expectedLocalizedImg = (relImg) => {
          if (['zh', 'zh-tw'].includes(loc.code)) return `/img/${relImg}`
          const nativePath = path.join(REPO_ROOT, 'source', 'img', loc.code, relImg)
          if (fs.existsSync(nativePath)) return `/img/${loc.code}/${relImg}`
          return `/img/en/${relImg}`
        }
        if (pg.name === 'post_06_imgs') {
          const wantTypora = expectedLocalizedImg('ubuntu-gnome/06-devtools-typora-mocha.webp')
          if (!audit.imgSrcs.includes(wantTypora)) pageProblems.push(`missingLocalizedImg=${wantTypora}`)
        }
        if (pg.name === 'post_01_arch') {
          const wantArch = expectedLocalizedImg('antigravity/01-ecosystem-architecture.webp')
          if (!audit.imgSrcs.includes(wantArch)) pageProblems.push(`missingLocalizedImg=${wantArch}`)
        }

        const status = pageProblems.length ? 'FAIL' : 'OK'
        console.log(`[${status}] ${loc.code.padEnd(5)} ${pg.name.padEnd(15)} imgs=${audit.totalImgs} zoom=${audit.zoomTest ? (audit.zoomTest.ok ? `${audit.zoomTest.beforeW}->${audit.zoomTest.afterW}` : 'FAIL') : '-'} mermaid=${audit.mermaidSvgs}/${audit.mermaidCount} search=${audit.searchResultCount ?? '-'}${pageProblems.length ? ' | ' + pageProblems.join('; ') : ''}`)
        if (pageProblems.length) issues.push({ url, pageProblems })
      }
    }
  } finally {
    if (cdp) cdp.close()
    if (proc) proc.kill('SIGTERM')
    await sleep(500)
    if (userDir) {
      try { fs.rmSync(userDir, { recursive: true, force: true }) } catch (_) {}
    }
    if (serverObj) serverObj.server.close()
  }

  const sec = ((Date.now() - tStart) / 1000).toFixed(1)
  console.log(`\n[verify-site] Done in ${sec}s — ${issues.length}/${LOCALES.length * PAGES.length} page(s) with issues.`)
  for (const it of issues) console.log(`  - ${it.url}: ${it.pageProblems.join('; ')}`)
  if (issues.length > 0) process.exit(1)
}

main().catch(e => {
  console.error(e)
  process.exit(2)
})
