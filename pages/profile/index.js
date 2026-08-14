const { request, formatAssetUrl } = require('../../utils/request')
const auth = require('../../utils/auth')

Page({
  data: {
    user: null,
    avatarText: 'AI',
    avatarUrl: '',
    showLogin: false,
    phone: '',
    code: '',
    countdown: 0,
    loading: false,
    syncing: false,
    syncError: '',
    devCode: '',
    agreementAccepted: false,
  },
  onShow() {
    const waitingForTutorial = Boolean(wx.getStorageSync('pendingTutorialPath'))
    if (waitingForTutorial && !wx.getStorageSync('accessToken')) this.setData({ showLogin: true })
    this.syncUser()
  },
  async syncUser() {
    const cached = wx.getStorageSync('user') || null
    const hasToken = Boolean(wx.getStorageSync('accessToken'))
    this.setData({
      user: cached,
      avatarText: this.getAvatarText(cached),
      avatarUrl: formatAssetUrl(cached && cached.avatar),
      syncing: hasToken,
      syncError: '',
    })
    if (hasToken) {
      try {
        const user = await auth.fetchCurrentUser()
        this.setData({ user, avatarText: this.getAvatarText(user), avatarUrl: formatAssetUrl(user.avatar) })
      } catch (e) {
        if (!wx.getStorageSync('accessToken')) this.setData({ user: null, avatarText: 'AI', avatarUrl: '' })
        else this.setData({ syncError: e.message || '账号信息同步失败' })
      } finally {
        this.setData({ syncing: false })
      }
    }
  },
  retrySync() { this.syncUser() },
  showLogin() { this.setData({ showLogin: true, syncError: '' }) },
  hideLogin() {
    if (this.data.loading) return
    wx.removeStorageSync('pendingTutorialPath')
    this.setData({ showLogin: false })
  },
  phoneInput(e) { this.setData({ phone: e.detail.value }) },
  codeInput(e) { this.setData({ code: e.detail.value }) },
  async sendCode() {
    if (!/^1[3-9]\d{9}$/.test(this.data.phone)) return wx.showToast({ title: '请输入正确的手机号', icon: 'none' })
    this.setData({ loading: true })
    try {
      const data = await request('/api/auth/phone/send-code', { method: 'POST', data: { phone: this.data.phone } })
      this.setData({ devCode: data.devCode || '', code: data.devCode || this.data.code, countdown: 60 })
      if (this.timer) clearInterval(this.timer)
      this.timer = setInterval(() => { const countdown = this.data.countdown - 1; this.setData({ countdown }); if (countdown <= 0) { clearInterval(this.timer); this.timer = null } }, 1000)
      wx.showToast({ title: '验证码已发送', icon: 'success' })
    } catch (e) { wx.showToast({ title: e.message || '发送失败', icon: 'none' }) }
    this.setData({ loading: false })
  },
  async login() {
    if (!this.data.agreementAccepted) return wx.showToast({ title: '请先阅读并同意协议', icon: 'none' })
    if (!this.data.phone || !this.data.code) return wx.showToast({ title: '请输入手机号和验证码', icon: 'none' })
    this.setData({ loading: true })
    try {
      const user = await auth.phoneLogin(this.data.phone, this.data.code)
      this.setData({ user, avatarText: this.getAvatarText(user), avatarUrl: formatAssetUrl(user.avatar), showLogin: false, phone: '', code: '', devCode: '', syncError: '', agreementAccepted: false })
      wx.showToast({ title: user.isSubscribed ? 'VIP 身份已同步' : '登录成功', icon: 'success' })
      const pendingTutorialPath = wx.getStorageSync('pendingTutorialPath')
      if (pendingTutorialPath) {
        wx.removeStorageSync('pendingTutorialPath')
        setTimeout(() => wx.navigateTo({ url: pendingTutorialPath }), 450)
      } else if (user.justRegistered) {
        setTimeout(() => wx.navigateTo({ url: '/pages/questionnaire/index' }), 500)
      }
    } catch (e) { wx.showToast({ title: e.message || '登录失败', icon: 'none' }) }
    this.setData({ loading: false })
  },
  agreementChange(event) {
    this.setData({ agreementAccepted: Array.isArray(event.detail.value) && event.detail.value.includes('accepted') })
  },
  showServiceAgreement() {
    wx.showModal({
      title: '用户服务协议',
      content: '请在使用 AI 学堂前阅读并理解账号使用、内容服务、会员权益及用户责任等条款。继续登录前，请确认您已阅读并同意本协议。',
      showCancel: false,
      confirmText: '我知道了',
    })
  },
  openPrivacyPolicy() {
    if (wx.openPrivacyContract) {
      wx.openPrivacyContract({
        fail: () => wx.showModal({ title: '隐私政策', content: '请在小程序隐私保护指引中查看个人信息的收集、使用和保护规则。', showCancel: false }),
      })
      return
    }
    wx.showModal({ title: '隐私政策', content: '请在小程序隐私保护指引中查看个人信息的收集、使用和保护规则。', showCancel: false })
  },
  getAvatarText(user) { return user && user.nickname ? user.nickname.slice(0, 1) : 'AI' },
  openPage(e) {
    const url = e.currentTarget.dataset.url
    const tabPages = ['/pages/index/index', '/pages/cases/index', '/pages/knowledge/index', '/pages/tools/index', '/pages/profile/index']
    if (url === '/pages/cases/index') wx.setStorageSync('casesEntry', { mode: 'all', tag: '全部' })
    if (tabPages.includes(url)) wx.switchTab({ url })
    else wx.navigateTo({ url })
  },
  showAbout() { wx.showModal({ title: '关于 AI 学堂', content: 'AI应用学堂：让每一个中国人都能享受AI（智能）的陪伴。', showCancel: false }) },
  feedback() { wx.showModal({ title: '意见反馈', editable: true, placeholderText: '请描述你的建议', success: async res => { if (res.confirm && res.content) { try { await request('/api/demand', { method: 'POST', data: { query: res.content } }); wx.showToast({ title: '感谢反馈' }) } catch (e) { wx.showToast({ title: e.message, icon: 'none' }) } } } }) },
  logout() { wx.showModal({ title: '退出登录', content: '退出后可使用同一手机号再次登录。', success: res => { if (res.confirm) { auth.logout(); this.setData({ user: null, avatarUrl: '', avatarText: 'AI' }) } } }) },
  onUnload() { if (this.timer) clearInterval(this.timer) },
})
