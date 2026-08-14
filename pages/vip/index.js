const auth = require('../../utils/auth')
const { request } = require('../../utils/request')

function wxLoginCode() {
  return new Promise((resolve, reject) => wx.login({
    success: result => result.code ? resolve(result.code) : reject(new Error('微信登录凭证获取失败')),
    fail: reject,
  }))
}

function pay(params) {
  return new Promise((resolve, reject) => wx.requestPayment({ ...params, success: resolve, fail: reject }))
}

function formatExpiry(value) {
  if (!value) return '以账号实际会员状态为准'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '以账号实际会员状态为准'
  return `${date.getFullYear()}年${String(date.getMonth() + 1).padStart(2, '0')}月${String(date.getDate()).padStart(2, '0')}日`
}

Page({
  data: { user: null, expiryText: '', syncing: false, errorMessage: '', paying: false },
  onShow() { this.sync() },
  setUser(user) { this.setData({ user, expiryText: formatExpiry(user && user.subscriptionExpiresAt) }) },
  async sync() {
    const token = wx.getStorageSync('accessToken')
    if (!token) { this.setUser(null); this.setData({ syncing: false, errorMessage: '' }); return }
    this.setUser(wx.getStorageSync('user') || this.data.user)
    this.setData({ syncing: true, errorMessage: '' })
    try { this.setUser(await auth.fetchCurrentUser()) } catch (error) {
      if (!wx.getStorageSync('accessToken')) this.setUser(null)
      else this.setData({ errorMessage: error.message || '会员状态同步失败' })
    } finally { this.setData({ syncing: false }) }
  },
  retrySync() { this.sync() },
  goLogin() { wx.switchTab({ url: '/pages/profile/index' }) },
  async checkout() {
    if (!this.data.user) return this.goLogin()
    if (this.data.paying) return
    this.setData({ paying: true, errorMessage: '' })
    wx.showLoading({ title: '正在创建订单', mask: true })
    try {
      const code = await wxLoginCode()
      const payment = await request('/api/payment/mini/orders', { method: 'POST', data: { code } })
      wx.hideLoading()
      await pay(payment)
      wx.showLoading({ title: '确认支付结果', mask: true })
      let status = null
      for (let i = 0; i < 6; i += 1) {
        const result = await request(`/api/payment/mini/orders/${encodeURIComponent(payment.orderId)}`)
        status = result.status
        if (status === 'SUCCESS') break
        await new Promise(resolve => setTimeout(resolve, 1200))
      }
      wx.hideLoading()
      if (status !== 'SUCCESS') throw new Error('支付结果确认中，请稍后刷新会员页')
      this.setUser(await auth.fetchCurrentUser())
      wx.showToast({ title: 'VIP已开通', icon: 'success' })
    } catch (error) {
      wx.hideLoading()
      const cancelled = error && error.errMsg && error.errMsg.indexOf('cancel') >= 0
      if (!cancelled) this.setData({ errorMessage: error.message || '支付失败，请稍后重试' })
    } finally { this.setData({ paying: false }) }
  },
})
