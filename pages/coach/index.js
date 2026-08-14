const { request, upload, formatAssetUrl } = require('../../utils/request')
const { markdownToNodes } = require('../../utils/markdown')

const STORAGE_KEY = 'coachSessionsV1'

function createWelcomeMessage(text) {
  const value = text || '你好，我是小知，你的 AI 学友。告诉我你想完成的任务，我会帮你拆解步骤，并推荐平台里的实操内容。'
  return { id: `welcome-${Date.now()}`, sender: 'coach', text: value, nodes: markdownToNodes(value) }
}

function decorateMessage(message, index) {
  const current = { ...message, id: message.id || `message-${Date.now()}-${index}` }
  if (current.sender === 'coach') current.nodes = markdownToNodes(current.text || '')
  if (current.imageUrl) current.imageUrl = formatAssetUrl(current.imageUrl)
  return current
}

function parseSse(raw) {
  let text = ''
  let imageUrl = ''
  let tutorials = []
  String(raw || '').split(/\r?\n/).forEach(line => {
    if (!line.startsWith('data:')) return
    try {
      const event = JSON.parse(line.slice(5).trim())
      if (event.type === 'chunk') text += event.content || ''
      if (event.type === 'image') imageUrl = event.url || ''
      if (event.type === 'match') tutorials = event.tutorials || []
      if (event.type === 'error') text += String(event.message || 'AI 学友响应失败').replace(/AI\s*教练/g, 'AI 学友')
    } catch (error) {}
  })
  const fallback = '我已经收到你的问题，请换一种方式再试一次。'
  return { text: text || (imageUrl ? '图片已经生成好了。' : fallback), imageUrl: formatAssetUrl(imageUrl), tutorials }
}

Page({
  data: {
    input: '',
    sending: false,
    messages: [],
    sessions: [],
    activeSessionId: '',
    activeTitle: 'AI 学友',
    attachment: null,
    showHistory: false,
    scrollInto: '',
  },

  onLoad(options) {
    let sessions = wx.getStorageSync(STORAGE_KEY)
    if (!Array.isArray(sessions) || !sessions.length) sessions = [this.buildSession()]
    sessions = sessions.map(session => ({ ...session, messages: (session.messages || []).map(decorateMessage) }))
    const activeSessionId = sessions[0].id
    this.setData({ sessions, activeSessionId })
    this.syncActiveSession()
    if (options.prompt) {
      let prompt = options.prompt
      try { prompt = decodeURIComponent(prompt) } catch (error) {}
      this.setData({ input: prompt }, () => wx.nextTick(() => this.send()))
    }
  },

  buildSession() {
    const now = Date.now()
    return { id: `session-${now}`, title: '新对话', updatedAt: now, messages: [createWelcomeMessage()] }
  },

  getActiveSession() {
    return this.data.sessions.find(session => session.id === this.data.activeSessionId)
  },

  syncActiveSession() {
    const session = this.getActiveSession()
    if (!session) return
    this.setData({ messages: session.messages || [], activeTitle: session.title || 'AI 学友' })
    this.scroll()
  },

  persist() {
    const serializable = this.data.sessions.slice(0, 20).map(session => ({
      ...session,
      messages: (session.messages || []).slice(-30).map(({ nodes, ...message }) => message),
    }))
    wx.setStorageSync(STORAGE_KEY, serializable)
  },

  updateActiveMessages(messages, title) {
    const sessions = this.data.sessions.map(session => session.id === this.data.activeSessionId
      ? { ...session, title: title || session.title, updatedAt: Date.now(), messages }
      : session)
    this.setData({ sessions, messages, activeTitle: title || this.data.activeTitle })
    this.persist()
  },

  input(event) { this.setData({ input: event.detail.value }) },
  usePrompt(event) { this.setData({ input: event.currentTarget.dataset.text }); this.send() },

  async send() {
    const value = this.data.input.trim() || (this.data.attachment ? '请分析这个文件' : '')
    if (!value || this.data.sending) return
    const attachment = this.data.attachment
    const userMessage = decorateMessage({ id: `user-${Date.now()}`, sender: 'user', text: value, fileName: attachment && attachment.name }, 0)
    let messages = [...this.data.messages, userMessage]
    const session = this.getActiveSession()
    const title = session && session.title === '新对话' ? value.replace(/\s+/g, ' ').slice(0, 18) : this.data.activeTitle
    this.setData({ input: '', sending: true })
    this.updateActiveMessages(messages, title)
    this.scroll()

    try {
      const history = messages.slice(-10).map(item => ({ sender: item.sender, text: item.text }))
      const raw = attachment
        ? await upload('/api/coach/chat', attachment.path, 'files', { message: value, history: JSON.stringify(history) })
        : await request('/api/coach/chat', { method: 'POST', timeout: 120000, data: { message: value, history: JSON.stringify(history) } })
      const answer = parseSse(raw)
      messages = [...messages, decorateMessage({ id: `coach-${Date.now()}`, sender: 'coach', ...answer }, 0)]
    } catch (error) {
      messages = [...messages, decorateMessage({ id: `error-${Date.now()}`, sender: 'coach', text: error.message || '网络连接异常，AI 学友暂时离线。' }, 0)]
    }

    this.setData({ sending: false, attachment: null })
    this.updateActiveMessages(messages, title)
    this.scroll()
  },

  attach() {
    wx.showActionSheet({
      itemList: ['选择图片', '选择聊天文件'],
      success: result => {
        if (result.tapIndex === 0) {
          wx.chooseMedia({ count: 1, mediaType: ['image'], success: data => this.setData({ attachment: { path: data.tempFiles[0].tempFilePath, name: '图片' } }) })
        } else {
          wx.chooseMessageFile({ count: 1, type: 'file', success: data => this.setData({ attachment: { path: data.tempFiles[0].path, name: data.tempFiles[0].name } }) })
        }
      },
    })
  },

  removeAttachment() { this.setData({ attachment: null }) },
  toggleHistory() { this.setData({ showHistory: !this.data.showHistory }) },
  closeHistory() { this.setData({ showHistory: false }) },

  createSession() {
    const session = this.buildSession()
    this.setData({ sessions: [session, ...this.data.sessions], activeSessionId: session.id, showHistory: false })
    this.syncActiveSession()
    this.persist()
  },

  selectSession(event) {
    this.setData({ activeSessionId: event.currentTarget.dataset.id, showHistory: false })
    this.syncActiveSession()
  },

  deleteSession(event) {
    const id = event.currentTarget.dataset.id
    wx.showModal({
      title: '删除对话',
      content: '确认删除这条对话记录吗？',
      success: result => {
        if (!result.confirm) return
        let sessions = this.data.sessions.filter(session => session.id !== id)
        if (!sessions.length) sessions = [this.buildSession()]
        const activeSessionId = id === this.data.activeSessionId ? sessions[0].id : this.data.activeSessionId
        this.setData({ sessions, activeSessionId })
        this.syncActiveSession()
        this.persist()
      },
    })
  },

  async speak(event) {
    try {
      const data = await request('/api/coach/tts', { method: 'POST', timeout: 60000, data: { text: event.currentTarget.dataset.text } })
      if (!this.audio) this.audio = wx.createInnerAudioContext()
      this.audio.src = formatAssetUrl(data.audioUrl)
      this.audio.play()
    } catch (error) {
      wx.showToast({ title: error.message || '语音生成失败', icon: 'none' })
    }
  },

  previewImage(event) {
    const url = event.currentTarget.dataset.url
    if (url) wx.previewImage({ current: url, urls: [url] })
  },
  scroll() { setTimeout(() => this.setData({ scrollInto: `message-${Math.max(this.data.messages.length - 1, 0)}` }), 60) },
  openTutorial(event) { wx.navigateTo({ url: `/pages/tutorial/index?id=${event.currentTarget.dataset.id}` }) },
  onUnload() { this.persist(); if (this.audio) this.audio.destroy() },
})
