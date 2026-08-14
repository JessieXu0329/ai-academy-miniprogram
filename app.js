const auth = require('./utils/auth')
const config = require('./config/index')

App({
  globalData: {
    apiBase: config.apiBase,
    user: null,
  },

  onLaunch() {
    this.globalData.user = wx.getStorageSync('user') || null
    this.syncCurrentUser()
  },

  onShow() {
    this.syncCurrentUser()
  },

  async syncCurrentUser() {
    if (!wx.getStorageSync('accessToken')) return null
    if (this.userSyncPromise) return this.userSyncPromise

    this.userSyncPromise = auth.fetchCurrentUser()
      .then(user => {
        this.globalData.user = user
        return user
      })
      .catch(error => {
        console.warn('Unable to sync current user', error)
        return null
      })
      .finally(() => {
        this.userSyncPromise = null
      })

    return this.userSyncPromise
  },
})
