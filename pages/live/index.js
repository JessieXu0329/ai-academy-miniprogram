const { request, formatAssetUrl } = require('../../utils/request')

Page({
  data: { settings: null, statusText: '', loading: true, loadFailed: false },
  onLoad() { this.load() },
  onPullDownRefresh() { this.load().finally(() => wx.stopPullDownRefresh()) },
  async load() {
    this.setData({ loading: true, loadFailed: false })
    try {
      const settings = await request('/api/live-settings')
      settings.liveImages = (settings.liveImages || []).map(formatAssetUrl)
      settings.joinUrl = formatAssetUrl(settings.joinUrl)
      const statusText = settings.status === 'live' ? '直播进行中' : settings.status === 'ended' ? '直播已结束' : '直播预告中'
      this.setData({ settings, statusText })
    } catch (error) {
      this.setData({ loadFailed: true })
    } finally {
      this.setData({ loading: false })
    }
  },
  join() {
    const url = this.data.settings && this.data.settings.joinUrl
    if (!url) return wx.showToast({ title: '直播链接暂未开放', icon: 'none' })
    wx.setClipboardData({ data: url, success: () => wx.showToast({ title: '直播链接已复制', icon: 'none' }) })
  },
  goHome() { wx.switchTab({ url: '/pages/index/index' }) },
  preview(event) {
    wx.previewImage({ current: event.currentTarget.dataset.url, urls: this.data.settings.liveImages })
  },
})
