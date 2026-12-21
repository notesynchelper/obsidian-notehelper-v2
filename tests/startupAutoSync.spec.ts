jest.mock('obsidian', () => ({
  ...jest.requireActual('../src/__mocks__/obsidian'), Plugin: class {}, Platform: { isMobile: false },
}))
jest.mock('../src/settingsTab', () => ({ OmnivoreSettingTab: jest.fn() }))
jest.mock('../src/logger', () => ({ log: jest.fn(), logError: jest.fn(), Logger: { setDevMode: jest.fn() } }))

import OmnivorePlugin from '../src/main'
import { logError } from '../src/logger'
import { loadDeviceId } from '../src/settings/deviceId'

const current = 'desktop-current-1234'
const legacy = { apiKey: 'local', syncOnStart: true, frequency: 60, customQueryNormalized: true, version: 'test' }
const tick = (ms = 0) => jest.advanceTimersByTimeAsync(ms)

function setup(data: unknown = legacy, ready = true) {
  let layoutReady = ready
  const layouts: (() => void)[] = []
  const registered: number[] = []
  const plugin = Object.assign(Object.create(OmnivorePlugin.prototype), {
    app: {
      workspace: {
        onLayoutReady: (callback: () => void) => {
          if (layoutReady) callback()
          else layouts.push(callback)
        },
      },
      vault: { on: jest.fn(), configDir: '.obsidian', adapter: { exists: async () => true, read: async () => JSON.stringify([{ timestamp: 'now', settings: legacy }]) } },
    },
    manifest: { version: 'test' }, pendingLocalizationFiles: new Set(),
    loadData: jest.fn(async () => data), saveData: jest.fn(async () => {}),
    registerCoreComponents: jest.fn(), registerEvent: jest.fn(),
    registerInterval: (id: number) => registered.push(id),
    initializeNonCriticalFeatures: jest.fn(), refreshFileExplorer: jest.fn(),
    fetchOmnivore: jest.fn(async () => {}),
  })
  return {
    plugin,
    registered,
    layoutReady: () => {
      layoutReady = true
      const pending = layouts.splice(0)
      pending.forEach(callback => callback())
    },
    unload: () => { plugin.onunload(); registered.forEach(id => window.clearInterval(id)) },
  }
}

beforeEach(() => {
  jest.useFakeTimers()
  jest.clearAllMocks()
  Object.assign(global, { window: {
    setTimeout, clearTimeout, setInterval, clearInterval,
    localStorage: { getItem: () => current, setItem: jest.fn() },
  } })
})
afterEach(() => { jest.useRealTimers(); Reflect.deleteProperty(global, 'window') })

test('slow storage never blocks host onload and already-ready layout starts both jobs exactly once', async () => {
  let resolve!: (settings: unknown) => void
  const { plugin, registered } = setup(new Promise(r => { resolve = r }))
  expect(plugin.onload()).toBeUndefined()
  await tick(9000)
  expect(plugin.registerCoreComponents).not.toHaveBeenCalled()
  expect(registered).toHaveLength(0)
  resolve({ ...legacy, 'config-backup': { nested: 'x'.repeat(130000) } })
  await tick()
  expect(plugin.saveData).toHaveBeenCalledTimes(1)
  expect(plugin.saveData.mock.calls[0][0]).not.toHaveProperty('config-backup')
  expect(registered).toHaveLength(1)
  await tick(1999)
  expect(plugin.fetchOmnivore).not.toHaveBeenCalled()
  await tick(1)
  expect(plugin.fetchOmnivore.mock.calls).toEqual([[false]])
  await tick(118000)
  expect(plugin.fetchOmnivore.mock.calls).toEqual([[false], [false], [false]])
})

test('slow layout, large valid data, current-device override, minimum interval and reschedule', async () => {
  const deviceAutoSync = { [current]: { frequency: 5, syncOnStart: true }, second: { frequency: 300, syncOnStart: false } }
  const data = {
    ...legacy, frequency: 300, syncOnStart: false, deviceAutoSync, deviceAutoSyncMigrated: true,
    autoUpdateEnabled: false, template: 'X'.repeat(120000), pendingBurnDeletes: [{ filePath: 'a.md' }],
  }
  const { plugin, layoutReady } = setup(data, false)
  plugin.onload()
  await tick(125000)
  expect(plugin.loadData).not.toHaveBeenCalled()
  expect(plugin.fetchOmnivore).not.toHaveBeenCalled()
  layoutReady()
  await tick()
  expect(plugin.settings).toMatchObject(data)
  await tick(60000)
  expect(plugin.fetchOmnivore).toHaveBeenCalledTimes(2)
  plugin.setEffectiveAutoSync({ frequency: 90 })
  plugin.scheduleSync()
  await tick(90000)
  expect(plugin.fetchOmnivore).toHaveBeenCalledTimes(3)
  plugin.setEffectiveAutoSync({ frequency: 0 })
  plugin.scheduleSync()
  await tick(180000)
  expect(plugin.fetchOmnivore).toHaveBeenCalledTimes(3)
})

test('another device must never inherit legacy switches, even when the file is large', async () => {
  const { plugin, registered } = setup({ ...legacy, template: 'x'.repeat(120000), deviceAutoSyncMigrated: true,
    deviceAutoSync: { other: { frequency: 60, syncOnStart: true } } })
  plugin.onload()
  await tick(125000)
  expect(registered).toHaveLength(0)
  expect(plugin.fetchOmnivore).not.toHaveBeenCalled()
  expect(plugin.settings.deviceAutoSync.other.frequency).toBe(60)
})

test('backup recovery and query normalization finish before the first fetch, even if write fails', async () => {
  const { plugin } = setup({ apiKey: '', customQuery: 'old', burnAfterReading: true })
  plugin.app.vault.adapter.read = async () => JSON.stringify([{ timestamp: 'now', settings: { ...legacy, customQueryNormalized: false } }])
  plugin.saveData.mockRejectedValue(new Error('read-only'))
  plugin.onload()
  await tick(2000)
  expect(plugin.settings).toMatchObject({ apiKey: 'local', burnAfterReading: false, customQueryNormalized: true })
  expect(plugin.fetchOmnivore).toHaveBeenCalledWith(false)
  expect(plugin.saveData).toHaveBeenCalledTimes(1)
})

test.each(['read', 'layout', 'delays', 'interval'])('unload during %s never leaves startup work behind', async phase => {
  let resolve!: (settings: unknown) => void
  const { plugin, layoutReady, unload } = setup(new Promise(r => { resolve = r }), false)
  plugin.onload()
  if (phase === 'read') unload()
  resolve({ ...legacy, 'config-backup': {} })
  await tick()
  if (phase === 'read') {
    expect(plugin.saveData).not.toHaveBeenCalled()
    expect(plugin.registerCoreComponents).not.toHaveBeenCalled()
    return
  }
  if (phase === 'layout') unload()
  layoutReady()
  if (phase === 'interval') await tick(5000)
  if (phase !== 'layout') unload()
  plugin.scheduleSync()
  await tick(125000)
  expect(plugin.fetchOmnivore).toHaveBeenCalledTimes(phase === 'interval' ? 1 : 0)
  expect(plugin.initializeNonCriticalFeatures).toHaveBeenCalledTimes(phase === 'interval' ? 1 : 0)
  expect(jest.getTimerCount()).toBe(0)
})

test('unreadable config cannot be overwritten by a later migration', async () => {
  const { plugin } = setup()
  plugin.loadData.mockRejectedValue(new Error('I/O'))
  plugin.onload()
  await tick(90000)
  expect(logError).toHaveBeenCalled()
  expect(plugin.saveData).not.toHaveBeenCalled()
  expect(plugin.fetchOmnivore).not.toHaveBeenCalled()
})

test('old local ID wins, storage denial still yields a stable session ID', async () => {
  expect(await loadDeviceId(false)).toBe(current)
  window.localStorage.getItem = () => { throw new Error('denied') }
  window.localStorage.setItem = () => { throw new Error('denied') }
  const { plugin } = setup()
  plugin.onload()
  await tick()
  const id = plugin.getDeviceId()
  expect(id).toMatch(/^desktop-/)
  plugin.setEffectiveAutoSync({ frequency: 90 })
  expect(plugin.getDeviceId()).toBe(id)
  expect(plugin.getEffectiveAutoSync().frequency).toBe(90)
})
