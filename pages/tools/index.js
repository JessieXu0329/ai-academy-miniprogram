const { request, formatAssetUrl } = require('../../utils/request')

const CATEGORIES = [
  '全部', '对话助手', 'AI搜索', '智能体', 'AI知识库', 'AI视频', '视频剪辑', 'AI音乐', 'AI生图',
  'AI设计', 'AI编程', 'AI做PPT', 'AI数据分析', 'AI教辅', 'AI健康', 'AI数字人', 'Claw', '海外',
]

const CATEGORY_ALIASES = {
  对话助手: ['对话助手', '对话AI'],
  AI搜索: ['AI搜索'],
  智能体: ['智能体'],
  AI知识库: ['AI知识库'],
  AI视频: ['AI视频'],
  视频剪辑: ['视频剪辑', '视频制作'],
  AI音乐: ['AI音乐'],
  AI生图: ['AI生图', '图像生成'],
  AI设计: ['AI设计'],
  AI编程: ['AI编程'],
  AI做PPT: ['AI做PPT'],
  AI数据分析: ['AI数据分析', '数据分析'],
  AI教辅: ['AI教辅'],
  AI健康: ['AI健康'],
  AI数字人: ['AI数字人'],
  Claw: ['Claw'],
  海外: ['海外'],
}

function splitCategories(value) {
  return String(value || '')
    .split(/[,，]/)
    .map(item => item.trim())
    .filter(Boolean)
}

Page({
  data: {
    categories: CATEGORIES,
    activeCategory: '全部',
    query: '',
    tools: [],
    allTools: [],
    loading: true,
    loadFailed: false,
  },

  onLoad() {
    this.load()
  },

  onShow() {
    this.consumeCategoryEntry()
  },

  onPullDownRefresh() {
    this.load().finally(() => wx.stopPullDownRefresh())
  },

  async load() {
    this.setData({ loading: true, loadFailed: false })
    try {
      const tags = await request('/api/tags?type=tool')
      const tools = (Array.isArray(tags) ? tags : []).map(tag => ({
        id: tag.id || tag.name,
        name: tag.name || 'AI 工具',
        url: tag.url || '',
        category: tag.category || '其它',
        categoryList: splitCategories(tag.category || '其它'),
        description: tag.description || '全能 AI 工具助手',
        icon: tag.icon ? formatAssetUrl(tag.icon) : '',
        roleTag: '推荐工具',
        letter: String(tag.name || 'AI').slice(0, 1).toUpperCase(),
      }))
      this.setData({ allTools: tools }, () => this.filter())
    } catch (error) {
      this.setData({ loadFailed: true, tools: [], allTools: [] })
    } finally {
      this.setData({ loading: false })
    }
  },

  consumeCategoryEntry() {
    const entry = wx.getStorageSync('toolCategoryEntry')
    if (!entry) return
    wx.removeStorageSync('toolCategoryEntry')

    const requested = typeof entry === 'object' ? entry.category : entry
    const activeCategory = CATEGORIES.includes(requested) ? requested : '全部'
    this.setData({ activeCategory, query: '' }, () => this.filter())
  },

  search(event) {
    this.setData({ query: event.detail.value }, () => this.filter())
  },

  selectCategory(event) {
    const selected = event.currentTarget.dataset.category
    const activeCategory = selected !== '全部' && selected === this.data.activeCategory ? '全部' : selected
    this.setData({ activeCategory }, () => this.filter())
  },

  filter() {
    const { allTools, activeCategory, query } = this.data
    const keyword = String(query || '').trim().toLowerCase()
    const acceptedCategories = CATEGORY_ALIASES[activeCategory] || [activeCategory]
    const tools = allTools.filter(tool => {
      const categoryMatches = activeCategory === '全部' || tool.categoryList.some(category => acceptedCategories.includes(category))
      const textMatches = !keyword || `${tool.name}${tool.description}${tool.category}${tool.roleTag}`.toLowerCase().includes(keyword)
      return categoryMatches && textMatches
    })
    this.setData({ tools })
  },

  open(event) {
    const url = event.currentTarget.dataset.url
    if (!url) return wx.showToast({ title: '官网链接暂未配置', icon: 'none' })
    wx.setClipboardData({
      data: url,
      success: () => wx.showToast({ title: '官网链接已复制', icon: 'none' }),
    })
  },
})
