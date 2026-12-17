import { Notice, type ButtonComponent } from 'obsidian'
import type OmnivorePlugin from '../main'
import type { ApiKeyVerification } from '../api'
import { t, tf } from '../i18n'
import { checkApiKeyFormat, normalizeApiKey } from './apiKeyValidation'

interface SyncNowOptions {
  plugin: Pick<OmnivorePlugin, 'settings' | 'fetchOmnivore' | 'watchSyncState'>
  button: ButtonComponent
  keyInput: HTMLInputElement
  feedback: HTMLElement
  cached: (key: string) => ApiKeyVerification | undefined
  verify: () => Promise<void> | undefined
  onInvalid: (key: string) => void
}

export function bindSyncNowButton(options: SyncNowOptions): void {
  const { plugin, button, keyInput, feedback, cached, verify, onInvalid } = options
  let syncing = false
  let pending = false
  const render = () => {
    const busy = pending || syncing
    keyInput.disabled = busy
    button.setDisabled(busy).setButtonText(busy ? t('settings.apiKey.syncing') : t('settings.apiKey.syncNow'))
  }
  plugin.watchSyncState(busy => {
    syncing = busy
    if (busy) feedback.empty()
    render()
  })

  // 独立设置窗口可能看不到主窗口的同步 Notice。密钥错误沿用已有校验行。
  const report = (message: string, error = false) => {
    feedback.setText(message)
    feedback.toggleClass('is-error', error)
  }
  button.setCta().onClick(async () => {
    if (pending || syncing) return
    const key = normalizeApiKey(plugin.settings.apiKey)
    const current = () => keyInput.isConnected && plugin.settings.apiKey === key
    feedback.empty()
    if (!key) { new Notice(t('apiKeyStatus.empty')); return }
    if (cached(key)?.status === 'invalid') { new Notice(t('apiKeyStatus.invalid')); return }

    pending = true
    render()
    try {
      const hint = checkApiKeyFormat(key)
      if (hint && !cached(key)) {
        const checking = new Notice(t(`apiKeyStatus.${hint}`))
        try { await verify() } finally { checking.hide() }
        if (!current()) return
        const status = cached(key)?.status
        if (status === 'invalid') { new Notice(t('apiKeyStatus.invalid')); return }
        if (status !== 'valid') { new Notice(t('settings.apiKey.unverified')); return }
      }
      const result = await plugin.fetchOmnivore()
      if (!current()) return
      switch (result.status) {
        case 'success': return report(tf('settings.apiKey.synced', { count: result.count }))
        case 'invalid': return onInvalid(key)
        case 'error': return report(t('settings.apiKey.failed'), true)
        // 同一时刻另一个入口抢先开始同步时，按钮已经跟随同步锁切换状态。
        case 'busy':
        case 'empty': return
      }
    } catch {
      if (current()) report(t('settings.apiKey.failed'), true)
    } finally {
      pending = false
      render()
    }
  })
}
