const { request, formatAssetUrl } = require('../../utils/request')

const TOOL_CATEGORIES = [
  { key: '对话助手', label: '对话助手', icon: '💬' },
  { key: 'AI搜索', label: 'AI搜索', icon: '🔍' },
  { key: '智能体', label: '智能体', icon: '🤖' },
  { key: 'AI知识库', label: 'AI知识库', icon: '📄' },
  { key: 'AI视频', label: 'AI视频', icon: '📹' },
  { key: '视频剪辑', label: '视频剪辑', icon: '🎬' },
  { key: 'AI音乐', label: 'AI音乐', icon: '🎵' },
  { key: 'AI生图', label: 'AI生图', icon: '🖼️' },
  { key: 'AI设计', label: 'AI设计', icon: '⚡' },
  { key: 'AI编程', label: 'AI编程', icon: '💻' },
  { key: 'AI做PPT', label: 'AI做PPT', icon: '📺' },
  { key: 'AI数据分析', label: 'AI数据分析', icon: '📊' },
  { key: 'AI教辅', label: 'AI教辅', icon: '🎓' },
  { key: 'AI健康', label: 'AI健康', icon: '❤️' },
  { key: 'AI数字人', label: 'AI数字人', icon: '👤' },
  { key: 'Claw', label: 'Claw', icon: '🤖' },
  { key: '海外', label: '海外', icon: '🌐' },
]

const SCENARIO_CARDS = [
  {
    name: '办公应用',
    icon: '办',
    desc: 'PPT 制作、简历修改、商务邮件等日常办公提效应用',
  },
  {
    name: '创意设计',
    icon: '创',
    desc: '小红书文案生成、头脑风暴与 AI 创意绘图设计',
  },
  {
    name: '影音制作',
    icon: '影',
    desc: '视频脚本创作、AI 剪辑、音频配音与人声生成',
  },
  {
    name: '数据分析',
    icon: '数',
    desc: 'Excel 公式助手、智能报表统计与数据可视化分析',
  },
  {
    name: '客服与支持',
    icon: '答',
    desc: '智能客服话术设计、日常会议纪要与在线业务支持',
  },
]

function defaultLiveSettings() {
  return {
    title: '暂未发布直播主题',
    status: 'upcoming',
    startTime: '时间待定',
    workshopTitle: '线下 AI 实践工作坊',
    communityQrCode: '',
  }
}

function splitCategories(value) {
  return String(value || '')
    .split(/[,，]/)
    .map(item => item.trim())
    .filter(Boolean)
}

Page({
  data: {
    prompt: '',
    scenarioCards: SCENARIO_CARDS,
    toolCategories: TOOL_CATEGORIES,
    toolPreview: [],
    knowledgePreview: [],
    liveSettings: defaultLiveSettings(),
    pageLoading: true,
    liveLoading: true,
    toolsLoading: true,
    knowledgeLoading: true,
    liveFailed: false,
    toolsFailed: false,
    knowledgeFailed: false,
    hasPartialFailure: false,
  },

  onLoad() {
    this.loadHome()
  },

  onPullDownRefresh() {
    this.loadHome().finally(() => wx.stopPullDownRefresh())
  },

  async loadHome() {
    this.setData({
      pageLoading: true,
      liveLoading: true,
      toolsLoading: true,
      knowledgeLoading: true,
      liveFailed: false,
      toolsFailed: false,
      knowledgeFailed: false,
      hasPartialFailure: false,
    })

    const results = await Promise.all([
      this.loadLiveSettings(),
      this.loadToolPreview(),
      this.loadKnowledgePreview(),
    ])
    this.setData({
      pageLoading: false,
      hasPartialFailure: results.some(result => !result),
    })
  },

  async loadLiveSettings() {
    try {
      const response = await request('/api/live-settings')
      const settings = response && typeof response === 'object' ? response : {}
      this.setData({
        liveSettings: {
          ...defaultLiveSettings(),
          ...settings,
          communityQrCode: formatAssetUrl(settings.communityQrCode),
        },
        liveFailed: false,
      })
      return true
    } catch (error) {
      console.warn('首页活动配置加载失败', error)
      this.setData({ liveSettings: defaultLiveSettings(), liveFailed: true })
      return false
    } finally {
      this.setData({ liveLoading: false })
    }
  },

  async loadToolPreview() {
    try {
      const response = await request('/api/tags?type=tool')
      const toolPreview = (Array.isArray(response) ? response : []).slice(0, 9).map(tool => {
        const categoryLabels = splitCategories(tool.category).slice(0, 2)
        return {
          id: tool.id || tool.name,
          name: tool.name || 'AI 工具',
          description: tool.description || '管理员精选 AI 工具',
          icon: formatAssetUrl(tool.icon),
          letter: String(tool.name || 'AI').slice(0, 1),
          categoryLabels,
        }
      })
      this.setData({ toolPreview, toolsFailed: false })
      return true
    } catch (error) {
      console.warn('首页工具预览加载失败', error)
      this.setData({ toolPreview: [], toolsFailed: true })
      return false
    } finally {
      this.setData({ toolsLoading: false })
    }
  },

  async loadKnowledgePreview() {
    try {
      const response = await request('/api/knowledge')
      const knowledgePreview = (Array.isArray(response) ? response : []).slice(0, 6).map(doc => ({
        id: doc.id,
        title: doc.title || 'AI 知识笔记',
        description: doc.description || '查看完整知识内容与实践方法',
      }))
      this.setData({ knowledgePreview, knowledgeFailed: false })
      return true
    } catch (error) {
      console.warn('首页知识预览加载失败', error)
      this.setData({ knowledgePreview: [], knowledgeFailed: true })
      return false
    } finally {
      this.setData({ knowledgeLoading: false })
    }
  },

  handlePromptInput(event) {
    this.setData({ prompt: event.detail.value })
  },

  submitPrompt() {
    const prompt = this.data.prompt.trim()
    if (!prompt) {
      wx.showToast({ title: '请先描述你的需求', icon: 'none' })
      return
    }
    wx.navigateTo({ url: `/pages/coach/index?prompt=${encodeURIComponent(prompt)}` })
  },

  goLive() {
    wx.navigateTo({ url: '/pages/live/index' })
  },

  goPodcast() {
    wx.navigateTo({ url: '/pages/podcast/index' })
  },

  goWorkshop() {
    wx.navigateTo({ url: '/pages/path/index?section=workshop' })
  },

  goCommunity() {
    wx.navigateTo({ url: '/pages/path/index?section=community' })
  },

  goScenario(event) {
    const tag = event.currentTarget.dataset.tag
    wx.setStorageSync('casesEntry', { mode: 'scene', type: 'scene', tag, value: tag })
    wx.switchTab({ url: '/pages/cases/index' })
  },

  goCases() {
    wx.setStorageSync('casesEntry', { mode: 'all', type: 'all', tag: '全部', value: '全部' })
    wx.switchTab({ url: '/pages/cases/index' })
  },

  chooseToolCategory(event) {
    const category = event.currentTarget.dataset.category || '全部'
    wx.setStorageSync('toolCategoryEntry', category)
    wx.switchTab({ url: '/pages/tools/index' })
  },

  goTools() {
    wx.setStorageSync('toolCategoryEntry', '全部')
    wx.switchTab({ url: '/pages/tools/index' })
  },

  goKnowledge() {
    wx.switchTab({ url: '/pages/knowledge/index' })
  },

  openKnowledge(event) {
    const id = event.currentTarget.dataset.id
    if (id) wx.navigateTo({ url: `/pages/knowledge-detail/index?id=${id}` })
  },

  async retryAll() {
    await this.loadHome()
  },

  async retryTools() {
    this.setData({ toolsLoading: true, toolsFailed: false })
    const ok = await this.loadToolPreview()
    this.setData({ hasPartialFailure: !ok || this.data.liveFailed || this.data.knowledgeFailed })
  },

  async retryKnowledge() {
    this.setData({ knowledgeLoading: true, knowledgeFailed: false })
    const ok = await this.loadKnowledgePreview()
    this.setData({ hasPartialFailure: !ok || this.data.liveFailed || this.data.toolsFailed })
  },
})
