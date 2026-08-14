const { request } = require('../../utils/request')

Page({
  data: {
    levels: ['刚开始了解', '使用过一些工具', '能独立完成任务'],
    level: '',
    interests: ['办公提效', '内容创作', '数据分析', '营销增长', '智能体'],
    selected: [],
    selectedMap: {},
    times: ['每天 10 分钟', '每天 30 分钟', '每周集中学习'],
    dailyTime: '',
    loading: false,
    errorMessage: '',
  },

  selectLevel(event) {
    this.setData({ level: event.currentTarget.dataset.value, errorMessage: '' })
  },

  toggleInterest(event) {
    const value = event.currentTarget.dataset.value
    const selected = [...this.data.selected]
    const index = selected.indexOf(value)
    if (index >= 0) selected.splice(index, 1)
    else selected.push(value)
    const selectedMap = {}
    selected.forEach(item => { selectedMap[item] = true })
    this.setData({ selected, selectedMap, errorMessage: '' })
  },

  selectTime(event) {
    this.setData({ dailyTime: event.currentTarget.dataset.value, errorMessage: '' })
  },

  async submit() {
    if (!this.data.level || !this.data.selected.length || !this.data.dailyTime) {
      return wx.showToast({ title: '请完成全部选择', icon: 'none' })
    }
    this.setData({ loading: true, errorMessage: '' })
    try {
      await request('/api/auth/questionnaire', {
        method: 'POST',
        data: {
          aiExperienceLevel: this.data.level,
          interests: this.data.selected,
          dailyTime: this.data.dailyTime,
        },
      })
      wx.showToast({ title: '学习偏好已保存' })
      setTimeout(() => wx.navigateBack(), 500)
    } catch (error) {
      this.setData({ errorMessage: error.message || '保存失败' })
      wx.showToast({ title: error.message || '保存失败', icon: 'none' })
    } finally {
      this.setData({ loading: false })
    }
  },
})
