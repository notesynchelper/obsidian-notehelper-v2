import { App, TFile } from 'obsidian'
import { localizedLinkPath, localLink, localMarkdownHref } from '../src/common/localizedLink'
import { AttachmentLocalizer } from '../src/attachmentLocalizer/attachmentLocalizer'
import { downloadAttachment } from '../src/attachmentLocalizer/attachmentDownloader'
import { ImageLocalizer } from '../src/imageLocalizer/imageLocalizer'
import { downloadImage } from '../src/imageLocalizer/imageDownloader'

jest.mock('../src/attachmentLocalizer/attachmentDownloader', () => ({
  downloadAttachment: jest.fn(), isRemoteAttachment: (url: string) => /^https?:/.test(url), parseAttachmentSizeBytes: () => undefined,
}))
jest.mock('../src/imageLocalizer/imageDownloader', () => ({
  downloadImage: jest.fn(), isRemoteImage: (url: string) => /^https?:/.test(url),
}))
jest.mock('../src/logger', () => ({ log: jest.fn(), logError: jest.fn() }))

test.each([
  ['库/文.md', '库/图.png', './图.png'],
  ['库/文.md', '库/图/图.png', './图/图.png'],
  ['库/文/文.md', '库/图/图.png', '../图/图.png'],
  ['库/文/2026/12/文.md', '库/文/图.png', '../../图.png'],
  ['库/文/2026/12/文.md', '库/文/图/封面.png', '../../图/封面.png'],
  ['库/文.md', '图库/图.png', '图库/图.png'],
  ['文/文.md', '文章/图.png', '文章/图.png'],
  ['文/同名/文.md', '其他/同名/图.png', '其他/同名/图.png'],
  ['文.md', '图/图.png', '图/图.png'],
  ['文/文.md', '图.png', '图.png'],
  ['文.md', '图.png', '图.png'],
  ['A/n.md', 'a/p.png', 'a/p.png'],
  ['库\\文章\\文.md', '库\\图片 A\\图 (1)%20.png', '../图片 A/图 (1)%20.png'],
  ['库/文.md', '别处\\附件.pdf', '别处/附件.pdf'],
  ['/库//文/文.md', './库/文///图.png', './图.png'],
])('%s → %s', (source, target, expected) => {
  expect(localizedLinkPath(source, target)).toBe(expected)
})

test('wiki targets remain literal, paired brackets use an encoded Markdown destination exactly once', () => {
  expect(localLink('./图 (样例) 50% & [1].png', '300')).toBe('[[./图 (样例) 50% & [1].png|300]]')
  const path = '../[[封面]]/%20 (1) & 版本.png'
  const href = '../%5B%5B封面%5D%5D/%2520%20%281%29%20&%20版本.png'
  expect(localMarkdownHref(path)).toBe(href)
  expect(decodeURI(href)).toBe(path)
  expect(localLink(path, '第[一]页')).toBe(`[第\\[一\\]页](${href})`)
})

test('Markdown fallback keeps a clickable label and literal entity text in directories', () => {
  expect(localLink('./[[A]]&amp;B/资料.pdf')).toBe('[资料.pdf](./%5B%5BA%5D%5D&amp;amp;B/资料.pdf)')
  expect(localLink('其他/[[A]]/资料.pdf')).toBe('[[其他/[[A]]/资料.pdf]]')
})

const options = { maxRetries: 0, retryDelay: 0, folderDateFormat: 'yyyy-MM-dd', attachmentFolder: '库/素材', enablePngToJpeg: false, jpegQuality: 80 }
function harness(initial: string) {
  let content = initial
  const file = Object.assign(new TFile(), { path: '库/文章/笔记.md', basename: '笔记' })
  const files = new Map<string, TFile>()
  const vault = {
    read: async () => content,
    process: jest.fn(async (_file: TFile, change: (s: string) => string) => content = change(content)),
    getAbstractFileByPath: (p: string) => files.get(p),
    createFolder: async () => {},
    createBinary: async (p: string) => { files.set(p, Object.assign(new TFile(), { path: p })) },
  }
  return { app: { vault } as unknown as App, file, files, vault, body: () => content }
}

test('download and replay keep vault keys, use the current note and leave old embeds intact', async () => {
  const url = 'https://example.org/img.png'
  const old = '![[库/旧图.png|旧图]]'
  const raw = `${old}\n![照片](${url})`
  const h = harness(raw)
  const images = new ImageLocalizer(h.app, options)
  jest.mocked(downloadImage).mockResolvedValueOnce({ success: true, data: new Uint8Array([1, 2, 3, 4]).buffer })
  expect(await images.localizeFile(h.file)).toBe(true)
  const [path] = h.files.keys()
  expect(path).toMatch(/^库\/素材\/[a-f0-9]{32}_MD5\.png$/)
  expect(images.getUrlLocalMap().get(h.file.path, url)).toBe(path)
  expect(h.body()).toBe(`${old}\n![[${path.replace('库/', '../')}|照片]]`)
  expect(images.replayLocalizedUrls(raw, h.file.path)).toBe(h.body())
  const moved = '库/新/深/笔记.md'
  images.handleNoteRename(h.file.path, moved)
  expect(images.replayLocalizedUrls(raw, moved)).toBe(`${old}\n![[${path.replace('库/', '../../')}|照片]]`)
  expect(images.replayLocalizedUrls(h.body(), moved)).toBe(h.body())
  expect(h.vault.process).toHaveBeenCalledTimes(1)
})

test('forced links and HTML replay use the actual target while a paperclip stays an attachment', async () => {
  const h = harness('')
  const images = new ImageLocalizer(h.app, options)
  const url = 'https://sync.bijitongbu.site/wecom31/img', path = '库/文章/a (1).jpg'
  await h.vault.createBinary(path)
  images.getUrlLocalMap().set(h.file.path, url, path)
  const clip = `📎 [文件](${url})`
  expect(images.replayLocalizedUrls(`[原图](${url})\n<img src="${url}" alt="插图">\n${clip}`, h.file.path))
    .toBe(`![[./a (1).jpg|原图]]\n\n\n![[./a (1).jpg|插图]]\n\n\n${clip}`)
})

test('attachments use the current path at write time and retain the original name and size', async () => {
  const h = harness('📎 [C# 资料 (1).pdf](https://example.org/a.pdf) (1MB)')
  const attachments = new AttachmentLocalizer(h.app, options)
  jest.mocked(downloadAttachment).mockResolvedValueOnce({ success: true, data: new Uint8Array([1, 2]).buffer })
  const process = h.vault.process.getMockImplementation()!
  h.vault.process.mockImplementationOnce((file, change) => {
    file.path = '库/素材/笔记.md'
    return process(file, change)
  })
  expect(await attachments.localizeFile(h.file)).toBe(true)
  expect([...h.files.keys()]).toEqual(['库/素材/C＃ 资料 (1).pdf'])
  expect(h.body()).toBe('📎 [[./C＃ 资料 (1).pdf|C# 资料 (1).pdf]] (1MB)')
})

test('unrelated directories preserve existing storage names and full wiki targets byte for byte', async () => {
  const h = harness('📎 [C# 资料 (1).pdf](https://example.org/a.pdf)')
  h.file.path = '库外/笔记.md'
  jest.mocked(downloadAttachment).mockResolvedValueOnce({ success: true, data: new Uint8Array([1, 2]).buffer })
  expect(await new AttachmentLocalizer(h.app, options).localizeFile(h.file)).toBe(true)
  expect([...h.files.keys()]).toEqual(['库/素材/C# 资料 (1).pdf'])
  expect(h.body()).toBe('📎 [[库/素材/C# 资料 (1).pdf|C# 资料 (1).pdf]]')
})

test('a streamed or de-duplicated attachment uses the returned path, even if its link already appears elsewhere', async () => {
  const local = '📎 [[../素材/a-123.pdf|a.pdf]]'
  const h = harness(`${local}\n📎 [a.pdf](https://example.org/a.pdf)`)
  jest.mocked(downloadAttachment).mockResolvedValueOnce({ success: true, localPath: '库/素材/a-123.pdf' })
  expect(await new AttachmentLocalizer(h.app, options).localizeFile(h.file)).toBe(true)
  expect(h.body()).toBe(`${local}\n${local}`)
  expect(h.files.size).toBe(0)
})

test('a local-only note causes no rewrite or migration', async () => {
  const h = harness('![[库/素材/图.png]]\n📎 [[库/素材/文件.pdf|文件.pdf]]\n![](./图.png)')
  expect(await new AttachmentLocalizer(h.app, options).localizeFile(h.file)).toBe(true)
  expect(await new ImageLocalizer(h.app, options).localizeFile(h.file)).toBe(true)
  expect(h.vault.process).not.toHaveBeenCalled()
})
