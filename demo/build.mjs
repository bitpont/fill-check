import { readFileSync, writeFileSync } from 'node:fs'

const load = name => readFileSync(new URL('../'+name, import.meta.url), 'utf8')
const rows = ['base','bsc'].map(name => JSON.parse(load('examples/'+name+'.json')))
const library = load('index.mjs').replace(/^export (?=(?:function|const|class) )/gm,'')
const app = load('demo/app.js')
const source = [library,';(() => {','const examples = '+JSON.stringify(rows).replaceAll('<','\\u003c')+';',app,'})();'].join('\n')
if (/<\/script/i.test(source) || /^export |^import /m.test(source)) throw Error('Expected self-contained script')
const output = load('demo/layout.html').replace('/*OFFLINE_CODE*/', () => source)
const name = 'Bitpont-Fill-Check.html'
if (process.argv.includes('--check')) {
  if (load(name) !== output) throw Error('Rebuild with node demo/build.mjs')
} else writeFileSync(new URL('../'+name, import.meta.url), output)
