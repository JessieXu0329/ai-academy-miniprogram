const { request, formatAssetUrl } = require('../../utils/request')

const MODES = [
  { key: 'gallery', label: 'AI 场景落地空间' },
  { key: 'role', label: '按岗位找教程' },
  { key: 'scene', label: '按场景找教程' },
]

const ROLE_CATEGORIES = ['市场营销', '产品经理', '程序员', 'HR & 行政', '内容运营', '其它']
const SCENE_CATEGORIES = ['办公应用', '创意设计', '影音制作', '数据分析', '客服与支持', '其它']

function normalizeTags(tags) {
  if (!Array.isArray(tags)) return []
  return tags
    .map(relation => relation && (relation.tag || relation))
    .filter(tag => tag && tag.name)
    .map(tag => ({ id: tag.id || `${tag.type || 'tag'}-${tag.name}`, name: tag.name, type: tag.type || '' }))
}

function getTutorialIcon(title) {
  const value = String(title || '').toLowerCase()
  if (value.includes('会议') || value.includes('客服')) return '/assets/chat.svg'
  if (value.includes('视频') || value.includes('影音')) return '/assets/video.svg'
  if (value.includes('数据') || value.includes('分析')) return '/assets/knowledge.svg'
  return '/assets/ai-platform.svg'
}

function resolveEntryMode(mode, tag) {
  const value = String(mode || '').trim()
  if (['role', 'roleTag', '岗位', '按岗位找教程'].includes(value)) return 'role'
  if (['scene', 'sceneTag', '场景', '按场景找教程'].includes(value)) return 'scene'
  if (ROLE_CATEGORIES.includes(tag)) return 'role'
  if (SCENE_CATEGORIES.includes(tag)) return 'scene'
  return 'gallery'
}

Page({
  data: {
    modes: MODES,
    roleCategories: ROLE_CATEGORIES,
    sceneCategories: SCENE_CATEGORIES,
    activeMode: 'gallery',
    activeRoleTag: '全部',
    activeSceneTag: '全部',
    query: '',
    tutorials: [],
    allTutorials: [],
    galleryImages: [],
    loadingTutorials: true,
    loadingGallery: true,
    tutorialFailed: false,
    galleryFailed: false,
  },

  onLoad() {
    this.load()
  },

  onShow() {
    this.consumeEntry()
  },

  onPullDownRefresh() {
    this.load().finally(() => wx.stopPullDownRefresh())
  },

  load() {
    return Promise.all([this.loadTutorials(), this.loadGallery()])
  },

  async loadTutorials() {
    this.setData({ loadingTutorials: true, tutorialFailed: false })
    try {
      const list = await request('/api/tutorials')
      const tutorials = (Array.isArray(list) ? list : []).map(item => {
        const normalizedTags = normalizeTags(item.tags)
        return {
          ...item,
          normalizedTags,
          displayTags: normalizedTags.slice(0, 3),
          iconUrl: getTutorialIcon(item.title),
        }
      })
      this.setData({ allTutorials: tutorials }, () => this.applyFilters())
    } catch (error) {
      this.setData({ tutorialFailed: true, tutorials: [], allTutorials: [] })
    } finally {
      this.setData({ loadingTutorials: false })
    }
  },

  async loadGallery() {
    this.setData({ loadingGallery: true, galleryFailed: false })
    try {
      const list = await request('/api/scene-gallery')
      const galleryImages = (Array.isArray(list) ? list : [])
        .filter(item => item && item.url)
        .map(item => ({ ...item, url: formatAssetUrl(item.url) }))
      this.setData({ galleryImages })
    } catch (error) {
      this.setData({ galleryFailed: true, galleryImages: [] })
    } finally {
      this.setData({ loadingGallery: false })
    }
  },

  consumeEntry() {
    const entry = wx.getStorageSync('casesEntry')
    if (!entry || typeof entry !== 'object') return
    wx.removeStorageSync('casesEntry')

    const tag = String(entry.tag || '').trim()
    const activeMode = resolveEntryMode(entry.mode, tag)
    const nextData = { activeMode }
    if (activeMode === 'role') {
      nextData.activeRoleTag = tag || '全部'
      nextData.activeSceneTag = '全部'
    } else if (activeMode === 'scene') {
      nextData.activeSceneTag = tag || '全部'
      nextData.activeRoleTag = '全部'
    } else {
      nextData.activeRoleTag = '全部'
      nextData.activeSceneTag = '全部'
    }
    this.setData(nextData, () => this.applyFilters())
  },

  selectMode(event) {
    const activeMode = event.currentTarget.dataset.mode
    const nextData = { activeMode }
    if (activeMode !== 'role') nextData.activeRoleTag = '全部'
    if (activeMode !== 'scene') nextData.activeSceneTag = '全部'
    this.setData(nextData, () => this.applyFilters())
  },

  selectRoleTag(event) {
    this.setData({
      activeMode: 'role',
      activeRoleTag: event.currentTarget.dataset.value,
      activeSceneTag: '全部',
    }, () => this.applyFilters())
  },

  selectSceneTag(event) {
    this.setData({
      activeMode: 'scene',
      activeRoleTag: '全部',
      activeSceneTag: event.currentTarget.dataset.value,
    }, () => this.applyFilters())
  },

  search(event) {
    this.setData({ query: event.detail.value }, () => this.applyFilters())
  },

  applyFilters() {
    const { query, activeMode, activeRoleTag, activeSceneTag, allTutorials } = this.data
    const keyword = String(query || '').trim().toLowerCase()
    const tutorials = allTutorials.filter(item => {
      const textMatches = !keyword || `${item.title || ''}${item.description || ''}`.toLowerCase().includes(keyword)
      if (!textMatches) return false
      if (activeMode === 'role' && activeRoleTag !== '全部') {
        return item.normalizedTags.some(tag => tag.type === 'role' && tag.name === activeRoleTag)
      }
      if (activeMode === 'scene' && activeSceneTag !== '全部') {
        return item.normalizedTags.some(tag => tag.type === 'scene' && tag.name === activeSceneTag)
      }
      return true
    })
    this.setData({ tutorials })
  },

  previewImage(event) {
    const current = event.currentTarget.dataset.url
    const urls = this.data.galleryImages.map(item => item.url).filter(Boolean)
    if (!current || !urls.length) return
    wx.previewImage({ current, urls })
  },

  open(event) {
    wx.navigateTo({ url: `/pages/tutorial/index?id=${event.currentTarget.dataset.id}` })
  },
})
