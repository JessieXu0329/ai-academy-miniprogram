const { request, upload, formatAssetUrl } = require('../../utils/request')
const auth = require('../../utils/auth')

Page({
  data: {
    user: null,
    nickname: '',
    avatar: '',
    avatarPath: '',
    loading: false,
    errorMessage: '',
  },

  onLoad() {
    const user = wx.getStorageSync('user')
    if (!user) return wx.switchTab({ url: '/pages/profile/index' })
    const avatarPath = user.avatar || ''
    this.setData({
      user,
      nickname: user.nickname || '',
      avatarPath,
      avatar: formatAssetUrl(avatarPath),
    })
  },

  nickname(event) {
    this.setData({ nickname: event.detail.value })
  },

  chooseAvatar() {
    if (this.data.loading) return
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      success: async result => {
        const selected = result.tempFiles && result.tempFiles[0]
        if (!selected) return
        this.setData({ loading: true, errorMessage: '' })
        try {
          const data = await upload('/api/upload/avatar', selected.tempFilePath)
          const avatarPath = data.url || data.path
          if (!avatarPath) throw new Error('头像上传结果无效')
          await this.saveWithAvatar(avatarPath)
          wx.showToast({ title: '头像已更新' })
        } catch (error) {
          this.setData({ errorMessage: error.message || '头像更新失败' })
          wx.showToast({ title: error.message || '头像更新失败', icon: 'none' })
        } finally {
          this.setData({ loading: false })
        }
      },
    })
  },

  async saveWithAvatar(avatarPath) {
    await request('/api/auth/profile', {
      method: 'PUT',
      data: { nickname: this.data.nickname, avatar: avatarPath },
    })
    const user = await auth.fetchCurrentUser()
    const savedAvatarPath = user.avatar || avatarPath || ''
    this.setData({
      user,
      avatarPath: savedAvatarPath,
      avatar: formatAssetUrl(savedAvatarPath),
    })
    return user
  },

  async save() {
    this.setData({ loading: true, errorMessage: '' })
    try {
      await this.saveWithAvatar(this.data.avatarPath)
      wx.showToast({ title: '资料已保存' })
      setTimeout(() => wx.navigateBack(), 500)
    } catch (error) {
      this.setData({ errorMessage: error.message || '保存失败' })
      wx.showToast({ title: error.message || '保存失败', icon: 'none' })
    } finally {
      this.setData({ loading: false })
    }
  },
})
