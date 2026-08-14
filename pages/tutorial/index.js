const { request, refreshSession, formatAssetUrl } = require('../../utils/request')
const auth = require('../../utils/auth')
const { markdownToNodes } = require('../../utils/markdown')

function difficultyLabel(value) {
  return ({ L1: '入门', L2: '进阶', L3: '高级' })[value] || value || '入门'
}

Page({
  data: {
    tutorial: null,
    related: [],
    contentNodes: [],
    loading: true,
    error: '',
    errorAction: 'retry',
    feedback: '',
    submittingFeedback: false,
  },
  onLoad(options) {
    this.id = options.id
    wx.showShareMenu({ menus: ['shareAppMessage', 'shareTimeline'] })
    if (!wx.getStorageSync('accessToken')) {
      this.setData({
        loading: false,
        error: '登录后才能查看教程。免费用户可完整学习 3 个不同教程。',
        errorAction: 'login',
      })
      return
    }
    this.load()
  },
  async load(retried = false) {
    this.setData({ loading: true, error: '' })
    try {
      const tutorial = await request(`/api/tutorials/${this.id}`)
      tutorial.imageUrl = formatAssetUrl(tutorial.imageUrl)
      tutorial.videoUrl = formatAssetUrl(tutorial.videoUrl)
      tutorial.pdfUrl = formatAssetUrl(tutorial.pdfUrl)
      tutorial.difficultyText = difficultyLabel(tutorial.difficulty)
      this.setData({ tutorial, contentNodes: markdownToNodes(tutorial.content || ''), loading: false })
      wx.setNavigationBarTitle({ title: tutorial.title || '教程详情' })
      if (wx.getStorageSync('accessToken')) request('/api/progress/start', { method: 'POST', data: { tutorialId: this.id } }).catch(() => {})
      request(`/api/tutorials/${this.id}/related`).then(related => this.setData({
        related: (Array.isArray(related) ? related : []).map(item => ({
          ...item,
          difficultyText: difficultyLabel(item.difficulty),
        })),
      })).catch(() => {})
    } catch (e) {
      const loginRequired = e.statusCode === 401 || e.statusCode === 403 || (e.data && e.data.requireLogin)
      if (loginRequired && !retried && wx.getStorageSync('refreshToken')) {
        try {
          await refreshSession()
          return this.load(true)
        } catch (refreshError) {}
      }
      if (loginRequired) {
        this.setData({ error: '登录后才能查看教程。免费用户可完整学习 3 个不同教程。', errorAction: 'login', loading: false })
      }
      else if (e.statusCode === 402 && !retried) {
        try {
          const user = await auth.fetchCurrentUser()
          if (user.isSubscribed) {
            await refreshSession()
            return this.load(true)
          }
        } catch (syncError) {}
        this.setData({ error: '您已看完 3 个免费教程，开通年度 VIP 即可解锁全部教程。', errorAction: 'vip', loading: false })
      }
      else if (e.statusCode === 402) this.setData({ error: '会员状态同步失败，请重新登录后再试。', errorAction: 'login', loading: false })
      else this.setData({ error: e.message || '教程加载失败', errorAction: 'retry', loading: false })
    }
  },
  handleErrorAction() {
    if (this.data.errorAction === 'login') return this.goLogin()
    if (this.data.errorAction === 'vip') return wx.navigateTo({ url: '/pages/vip/index' })
    this.load()
  },
  goLogin() {
    wx.setStorageSync('pendingTutorialPath', `/pages/tutorial/index?id=${encodeURIComponent(this.id || '')}`)
    wx.switchTab({ url: '/pages/profile/index' })
  },
  onShareAppMessage() {
    const tutorial = this.data.tutorial || {}
    const payload = {
      title: tutorial.title ? `${tutorial.title}｜AI应用学堂` : 'AI应用学堂场景教程',
      path: `/pages/tutorial/index?id=${encodeURIComponent(this.id || '')}`,
    }
    if (tutorial.imageUrl) payload.imageUrl = tutorial.imageUrl
    return payload
  },
  onShareTimeline() {
    const tutorial = this.data.tutorial || {}
    const payload = {
      title: tutorial.title ? `${tutorial.title}｜AI应用学堂` : 'AI应用学堂场景教程',
      query: `id=${encodeURIComponent(this.id || '')}`,
    }
    if (tutorial.imageUrl) payload.imageUrl = tutorial.imageUrl
    return payload
  },
  copyLink(event) { const value = this.data.tutorial[event.currentTarget.dataset.field]; if (!value) return wx.showToast({ title: '链接暂未配置', icon: 'none' }); wx.setClipboardData({ data: value, success: () => wx.showToast({ title: '链接已复制' }) }) },
  copyPrompt() {
    const value = this.data.tutorial && this.data.tutorial.prompt
    if (!value) return
    wx.setClipboardData({ data: value, success: () => wx.showToast({ title: '提示词已复制' }) })
  },
  previewCover(event) {
    const url = event.currentTarget.dataset.url
    if (url) wx.previewImage({ current: url, urls: [url] })
  },
  openRelated(event) { wx.redirectTo({ url: `/pages/tutorial/index?id=${event.currentTarget.dataset.id}` }) },
  async feedback(event) {
    const result = event.currentTarget.dataset.result
    this.setData({ submittingFeedback: true })
    try {
      await request(`/api/tutorials/${this.id}/feedback`, { method: 'POST', data: { result } })
      this.setData({ feedback: result })
      if (result === 'done' && wx.getStorageSync('accessToken')) {
        request('/api/progress/complete', { method: 'POST', data: { tutorialId: this.id } }).catch(() => {})
      }
      wx.showToast({ title: '感谢反馈' })
    } catch (e) {
      wx.showToast({ title: e.message || '反馈提交失败', icon: 'none' })
    } finally {
      this.setData({ submittingFeedback: false })
    }
  },
  retryTutorial() { this.setData({ feedback: '' }) },
  askCoach() {
    const title = this.data.tutorial ? this.data.tutorial.title : '当前教程'
    wx.navigateTo({ url: `/pages/coach/index?prompt=${encodeURIComponent(`我在学习“${title}”时遇到了困难，请帮我排查。`)}` })
  },
})
