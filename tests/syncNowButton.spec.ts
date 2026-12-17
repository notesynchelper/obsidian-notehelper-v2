import { Notice, type ButtonComponent } from 'obsidian'
import { bindSyncNowButton } from '../src/settings/syncNowButton'
import { DEFAULT_SETTINGS } from '../src/settings'
import { setForcedLang } from '../src/i18n'
import type { SyncResult } from '../src/main'
import type { ApiKeyVerification } from '../src/api'

jest.mock('obsidian', () => ({
  ...jest.requireActual('../src/__mocks__/obsidian'),
  Notice: jest.fn(() => ({ hide: jest.fn() })),
}))

const standard = 'o' + 'x'.repeat(27)
function setup(key = standard, busy = false) {
  let click!: () => Promise<void>
  let syncState!: (busy: boolean) => void
  const button = {
    text: '', disabled: false,
    setCta() { return this },
    setButtonText(text: string) { this.text = text; return this },
    setDisabled(value: boolean) { this.disabled = value; return this },
    onClick(handler: typeof click) { click = handler; return this },
  }
  const keyInput = { isConnected: true, disabled: false }
  const feedback = {
    text: '', error: false,
    empty() { this.text = '' },
    setText(text: string) { this.text = text },
    toggleClass(_: string, error: boolean) { this.error = error },
  }
  const cache = new Map<string, ApiKeyVerification>()
  const verify = jest.fn(async () => { cache.set(key, { status: 'invalid' }) })
  const fetchOmnivore = jest.fn(async (): Promise<SyncResult> => ({ status: 'success', count: 2 }))
  const settings = { ...DEFAULT_SETTINGS, apiKey: key }
  bindSyncNowButton({
    plugin: { settings, fetchOmnivore, watchSyncState(listener) { syncState = listener!; syncState(busy) } },
    button: button as unknown as ButtonComponent, keyInput: keyInput as HTMLInputElement,
    feedback: feedback as unknown as HTMLElement, cached: k => cache.get(k), verify,
    onInvalid: k => cache.set(k, { status: 'invalid' }),
  })
  return { click, button, keyInput, feedback, cache, verify, fetchOmnivore, syncState, settings }
}

beforeEach(() => { setForcedLang('zh'); jest.clearAllMocks() })
afterEach(() => setForcedLang(null))

test('空密钥、纯空白及不可见字符只提示，不校验也不同步', async () => {
  for (const key of ['', ' \u200b\t\ufeff']) {
    const h = setup(key)
    await h.click()
    expect(Notice).toHaveBeenCalledWith('请输入密钥')
    expect(h.verify).not.toHaveBeenCalled()
    expect(h.fetchOmnivore).not.toHaveBeenCalled()
    expect(h.button.disabled).toBe(false)
  }
})

test.each([['bad!', '字符'], ['short', '位数'], ['x'.repeat(28), '字母 o']])('格式提示 %s，确认无效后不触发拉取', async (key, reason) => {
  const h = setup(key)
  await h.click()
  await h.click()
  expect(Notice).toHaveBeenCalledWith(expect.stringContaining(reason))
  expect(Notice).toHaveBeenLastCalledWith(expect.stringContaining('密钥无效'))
  expect(h.verify).toHaveBeenCalledTimes(1)
  expect(h.fetchOmnivore).not.toHaveBeenCalled()
  expect(h.button.disabled).toBe(false)
})

test('自定义密钥首次点击等待确认，连点只校验和同步一次，缓存有效时直接同步', async () => {
  const h = setup('custom')
  h.verify.mockImplementationOnce(async () => { h.cache.set('custom', { status: 'valid', count: 8 }) })
  const first = h.click()
  await h.click()
  await first
  expect(h.fetchOmnivore).toHaveBeenCalledTimes(1)
  await h.click()
  expect(h.verify).toHaveBeenCalledTimes(1)
  expect(h.fetchOmnivore).toHaveBeenCalledTimes(2)
})

test('无法验证时可重试，校验期间控件销毁后不再发起同步', async () => {
  const h = setup('custom')
  h.verify.mockResolvedValueOnce(undefined)
  await h.click()
  expect(Notice).toHaveBeenLastCalledWith(expect.stringContaining('检查网络'))
  expect(h.button.disabled).toBe(false)
  h.verify.mockImplementationOnce(async () => { h.cache.set('custom', { status: 'valid', count: 8 }) })
  const pending = h.click()
  h.keyInput.isConnected = false
  await pending
  expect(h.fetchOmnivore).not.toHaveBeenCalled()
})

test('其他入口正在同步时禁用，恢复后调用同一手动入口，等待期间阻止重入', async () => {
  const h = setup(standard, true)
  expect(h.button).toMatchObject({ text: '同步中…', disabled: true })
  await h.click()
  expect(h.fetchOmnivore).not.toHaveBeenCalled()
  h.syncState(false)
  let finish!: (result: SyncResult) => void
  h.fetchOmnivore.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
  const pending = h.click()
  h.syncState(true)
  h.syncState(false)
  await h.click()
  expect(h.button.disabled && h.keyInput.disabled).toBe(true)
  expect(h.fetchOmnivore.mock.calls).toEqual([[]])
  expect(h.verify).not.toHaveBeenCalled()
  finish({ status: 'success', count: 3 })
  await pending
  expect(h.button).toMatchObject({ text: '立即同步', disabled: false })
  expect(h.keyInput.disabled).toBe(false)
  expect(h.feedback.text).toContain('3 篇')
})

test('同步请求 401 使旧校验失效，后续点击提示密钥无效', async () => {
  const h = setup()
  h.cache.set(standard, { status: 'valid', count: 5 })
  h.fetchOmnivore.mockResolvedValueOnce({ status: 'invalid' })
  await h.click()
  await h.click()
  expect(h.fetchOmnivore).toHaveBeenCalledTimes(1)
  expect(Notice).toHaveBeenCalledWith(expect.stringContaining('密钥无效'))
})

test('入口返回失败或抛异常均可恢复，零篇成功与失败可区分', async () => {
  const h = setup()
  h.fetchOmnivore.mockResolvedValueOnce({ status: 'error' }).mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ status: 'success', count: 0 })
  for (let attempt = 0; attempt < 2; attempt++) {
    await h.click()
    expect(h.feedback.error).toBe(true)
    expect(h.feedback.text).toContain('同步失败')
    expect(h.button.disabled).toBe(false)
  }
  await h.click()
  expect(h.feedback.error).toBe(false)
  expect(h.feedback.text).toContain('0 篇')
})
