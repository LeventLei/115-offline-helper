const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { JSDOM } = require('jsdom')

const read = (file) => fs.readFileSync(path.join(__dirname, '../extension', file), 'utf8')

test('弹窗在其余脚本之后加载叶影背景', () => {
  const html = read('popup.html')
  const scripts = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => m[1])
  assert.equal(scripts.at(-1), 'leaf-bg.js')
})

test('叶影背景画布不拦截交互且样式只在启用后生效', () => {
  const css = read('popup.css')
  const canvas = css.match(/#leaf-bg \{[^}]*\}/)[0]
  assert.match(canvas, /pointer-events: none/)
  assert.match(canvas, /z-index: 0/)
  assert.match(canvas, /position: fixed/)
  const tail = css.slice(css.indexOf('#leaf-bg {'))
  for (const rule of tail.match(/^[^\s@}][^{]*\{/gm)) {
    if (rule.startsWith('#leaf-bg')) continue
    for (const sel of rule.replace('{', '').split(',')) assert.match(sel.trim(), /^body\.leaf-bg/, sel)
  }
})

test('不支持WebGL2时不插入画布也不改动界面', () => {
  const dom = new JSDOM(read('popup.html'), { runScripts: 'outside-only', url: 'https://mock.invalid/' })
  const { window } = dom
  window.HTMLCanvasElement.prototype.getContext = () => null
  const before = window.document.body.className
  window.eval(read('leaf-bg.js'))
  assert.equal(window.document.getElementById('leaf-bg'), null)
  assert.equal(window.document.body.className, before)
  window.close()
})

test('叶影背景不访问网络、存储或扩展接口', () => {
  const src = read('leaf-bg.js')
  for (const api of ['fetch(', 'XMLHttpRequest', 'chrome.', 'localStorage', 'import(', 'eval(']) assert.ok(!src.includes(api), api)
})

test('字体内嵌于fonts.css并附OFL许可证且不远程加载', () => {
  const fonts = read('fonts.css')
  assert.equal((fonts.match(/SIL Open Font License/g) || []).length >= 2, true)
  for (const fam of ['Oswald', 'Mona Sans']) assert.match(fonts, new RegExp(`font-family: "${fam}";\\n  src: url\\("data:font/woff2;base64,`))
  const css = read('popup.css') + fonts
  assert.doesNotMatch(css, /url\(["']?https?:/)
  assert.doesNotMatch(css, /Aeonik/)
  assert.ok(!fs.existsSync(path.join(__dirname, '../extension/fonts')))
})
