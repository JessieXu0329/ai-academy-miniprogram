const { request } = require('./request')

function applyUser(user) {
  const current = { ...user, isSubscribed: user.isSubscribed === true }
  wx.setStorageSync('user', current)
  getApp().globalData.user = current
  return current
}

async function fetchCurrentUser() {
  return applyUser(await request('/api/auth/me'))
}

async function phoneLogin(phone, code) {
  const data = await request('/api/auth/phone/verify', { method: 'POST', data: { phone, code } })
  wx.setStorageSync('accessToken', data.accessToken)
  wx.setStorageSync('refreshToken', data.refreshToken)
  // /me is authoritative for VIP and subscriptionPlan.
  const user = await fetchCurrentUser()
  user.justRegistered = data.isNew === true
  return user
}

function logout() {
  wx.removeStorageSync('accessToken')
  wx.removeStorageSync('refreshToken')
  wx.removeStorageSync('user')
  getApp().globalData.user = null
}

module.exports = { applyUser, fetchCurrentUser, phoneLogin, logout }
