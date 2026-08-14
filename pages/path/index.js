const { request, formatAssetUrl } = require('../../utils/request')

Page({
  data: { settings: null, loading: true, loadFailed: false, isLearningPath: false },
  onLoad(options) {
    this.section = options.section || ''
    const isLearningPath = !this.section
    this.setData({ isLearningPath, loading: !isLearningPath })
    wx.setNavigationBarTitle({ title: isLearningPath ? '学习路径' : '活动与社群' })
    if (isLearningPath) return
    this.load()
  },
  onPullDownRefresh() {
    if (this.data.isLearningPath) return wx.stopPullDownRefresh()
    this.load().finally(() => wx.stopPullDownRefresh())
  },
  async load() {
    this.setData({ loading: true, loadFailed: false })
    try {
      const settings = await request('/api/live-settings')
      settings.workshopImages = (settings.workshopImages || []).map(formatAssetUrl)
      settings.communityQrCode = formatAssetUrl(settings.communityQrCode)
      this.setData({ settings })
      if (this.section === 'community') setTimeout(() => wx.pageScrollTo({ selector: '#community', duration: 250 }), 100)
    } catch (error) {
      this.setData({ loadFailed: true })
    } finally {
      this.setData({ loading: false })
    }
  },
  reserve() {
    const images = this.data.settings && this.data.settings.workshopImages
    if (!images || !images.length) return wx.showToast({ title: '活动预约暂未开放', icon: 'none' })
    wx.previewImage({ current: images[0], urls: images })
  },
  previewWorkshop(event) {
    wx.previewImage({ current: event.currentTarget.dataset.url, urls: this.data.settings.workshopImages })
  },
  joinCommunity() {
    const qrCode = this.data.settings && this.data.settings.communityQrCode
    if (!qrCode) return wx.showToast({ title: '社群二维码暂未配置', icon: 'none' })
    wx.previewImage({ current: qrCode, urls: [qrCode] })
  },
  goHome() {
    wx.switchTab({ url: '/pages/index/index' })
  },
})
