import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

// Jest 的 node 环境没有布局引擎。直接加载生产 CSS，CHROME_BIN 可指定本地浏览器。
const chrome = process.env.CHROME_BIN || ['google-chrome', 'chromium', 'chromium-browser']
  .find(bin => spawnSync(bin, ['--version']).status === 0)

// 只重现宿主的相关约束：内容区有独立宽度，窄屏按钮占满一行，开关保持横排。
const fixture = `<!doctype html><meta charset="utf-8"><style>
  * { box-sizing: border-box }
  section { container-type: inline-size }
  .setting-item, .setting-item-control { display: flex; gap: 8px }
  .setting-item { position: relative }
  .setting-item-info { flex: 1; min-width: 0 }
  .dropdown.is-measuring { position: absolute; visibility: hidden; width: max-content !important; max-width: none !important }
  textarea { overflow-y: auto }
  @container (max-width: 400px) {
    .setting-item:not(.mod-toggle) { flex-direction: column; align-items: flex-start }
    .setting-item-control { width: 100% }
    .setting-item:not(.mod-toggle):not(.setting-item-heading) .setting-item-control button:not(.clickable-icon) {
      width: 100%; max-width: 100%;
    }
  }
</style><style>${readFileSync(join(__dirname, '../styles.css'), 'utf8')}</style>
<section class="notehelper-settings">
  <div class="setting-item" data-path-key="folder">
    <div class="setting-item-info">文章文件夹 {{{yearSaved}}}{{{monthSaved}}}{{{daySaved}}}</div>
    <div class="setting-item-control">
      <input><span>目录</span><button class="notehelper-insert-variable">+变量</button>
    </div>
  </div>
  <div class="setting-item"><div class="setting-item-info">文章模板</div>
    <div class="setting-item-control"><textarea rows="2" cols="30">${'content\n'.repeat(30)}</textarea></div>
  </div>
  <div class="setting-item notehelper-api-key-row">
    <div class="setting-item-info">密钥</div>
    <div class="setting-item-control"><input data-key-input="true"><button>立即同步</button></div>
  </div>
  <div class="setting-item mod-toggle"></div>
  <div class="setting-item">
    <select class="dropdown is-measuring"><option>${'long selection '.repeat(6)}</option></select>
  </div>
</section>
<textarea id="other"></textarea>
<script>
  const tab = document.querySelector('section'), area = tab.querySelector('textarea')
  const overflow = el => getComputedStyle(el).overflowY
  const result = { idle: overflow(area), outside: overflow(document.getElementById('other')) }
  area.focus()
  result.edit = overflow(area)
  area.blur()
  result.blur = overflow(area)
  document.body.className = 'is-mobile'
  result.mobile = overflow(area)
  result.layout = [220, 260, 440, 620].map(width => {
    tab.style.width = width + 'px'
    const input = tab.querySelector('input').getBoundingClientRect()
    const button = tab.querySelector('button').getBoundingClientRect()
    const key = tab.querySelector('[data-key-input]').getBoundingClientRect()
    const sync = tab.querySelector('.notehelper-api-key-row button').getBoundingClientRect()
    return {
      keyWidth: key.width,
      syncRight: sync.left > key.right && sync.top < key.bottom && sync.bottom > key.top,
      overflow: tab.scrollWidth - tab.clientWidth,
      measured: tab.querySelector('select').offsetWidth,
      separate: button.top >= input.bottom,
      toggle: getComputedStyle(tab.querySelector('.mod-toggle')).flexDirection,
      template: getComputedStyle(area.closest('.setting-item')).flexDirection
    }
  })
  document.body.textContent = JSON.stringify(result)
</script>`

const layout = chrome ? describe : describe.skip
layout('设置页布局（需 Chrome）', () => {
  let result: {
    idle: string, edit: string, blur: string, mobile: string, outside: string
    layout: { overflow: number, measured: number, separate: boolean, toggle: string, template: string,
      keyWidth: number, syncRight: boolean }[]
  }
  beforeAll(() => {
    const dir = mkdtempSync(join(tmpdir(), 'notehelper-layout-'))
    try {
      const page = join(dir, 'test.html')
      writeFileSync(page, fixture)
      const html = execFileSync(chrome!, [
        '--headless', '--disable-background-networking', '--disable-gpu', '--no-first-run',
        `--user-data-dir=${join(dir, 'profile')}`, '--dump-dom', pathToFileURL(page).href,
      ], { encoding: 'utf8', timeout: 15000, stdio: 'pipe' })
      result = JSON.parse(html.match(/<body[^>]*>(\{.*\})<\/body>/)![1])
    } finally {
      rmSync(dir, { recursive: true, force: true, maxRetries: 3 })
    }
  })

  test('长模板仅在桌面未聚焦时让出滚轮，不影响插件外的文本框', () => {
    expect(result).toMatchObject({ idle: 'hidden', edit: 'auto', blur: 'hidden', mobile: 'auto', outside: 'auto' })
  })

  test('窄屏分行显示路径、模板，开关和宽屏保持横排', () => {
    for (const row of result.layout.slice(0, 3)) {
      expect(row).toMatchObject({ separate: true, toggle: 'row', template: 'column' })
    }
    expect(result.layout[3]).toMatchObject({ separate: false, template: 'row' })
  })

  test('宽窄屏的立即同步按钮都在密钥右侧，输入框至少保留 110px', () => {
    for (const row of result.layout) {
      expect(row.syncRight).toBe(true)
      expect(row.keyWidth).toBeGreaterThanOrEqual(110)
    }
  })

  test('长变量和隐藏的下拉测宽副本不产生横向滚动，测量宽度保持不变', () => {
    for (const row of result.layout.slice(0, 3)) {
      expect(row.overflow).toBe(0)
      expect(row.measured).toBe(result.layout[3].measured)
    }
  })
})
