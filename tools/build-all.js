#!/usr/bin/env node
'use strict'

const fs = require('fs')
const path = require('path')
const { spawnSync } = require('child_process')
const { LOCALES } = require('../scripts/i18n-locales')

const REPO_ROOT = path.resolve(__dirname, '..')
const HEXO_BIN = path.join(REPO_ROOT, 'node_modules', '.bin', 'hexo')

function cleanTemp() {
  for (const name of ['db.json', '_multiconfig.yml']) {
    const p = path.join(REPO_ROOT, name)
    if (fs.existsSync(p)) fs.unlinkSync(p)
  }
}

function parseArgs(argv) {
  let langs = null
  let cleanOnly = false
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--lang' && argv[i + 1]) {
      langs = argv[++i].split(',').map(s => s.trim().toLowerCase()).filter(Boolean)
    } else if (argv[i] === '--clean') {
      cleanOnly = true
    }
  }
  return { langs, cleanOnly }
}

function runHexo(args) {
  const res = spawnSync(HEXO_BIN, args, {
    cwd: REPO_ROOT,
    stdio: 'inherit'
  })
  if (res.status !== 0) {
    cleanTemp()
    process.exit(res.status || 1)
  }
}

function main() {
  const { langs, cleanOnly } = parseArgs(process.argv.slice(2))
  const targets = langs
    ? LOCALES.filter(l => langs.includes(l.slug.toLowerCase()) || langs.includes(l.code.toLowerCase()))
    : LOCALES

  if (targets.length === 0) {
    console.error(`[build-all] No matching locales for --lang=${langs.join(',')}`)
    process.exit(2)
  }

  const startAll = Date.now()
  for (const loc of targets) {
    cleanTemp()
    const cmd = cleanOnly ? 'clean' : 'generate'
    const args = loc.configFile ? [cmd, '--config', `_config.yml,${loc.configFile}`] : [cmd]
    const t0 = Date.now()
    console.log(`\n=== [${loc.code}] hexo ${args.join(' ')} ===`)
    runHexo(args)
    const sec = ((Date.now() - t0) / 1000).toFixed(2)
    console.log(`=== [${loc.code}] done in ${sec}s ===`)
  }
  cleanTemp()
  const totalSec = ((Date.now() - startAll) / 1000).toFixed(2)
  console.log(`\n[build-all] ${targets.length} locale(s) ${cleanOnly ? 'cleaned' : 'built'} in ${totalSec}s.`)
}

main()
