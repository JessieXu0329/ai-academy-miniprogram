const { request } = require('../../utils/request')
const { markdownToNodes } = require('../../utils/markdown')

Page({
  data: { doc: null, contentNodes: [], loading: true, error: '' },
  onLoad(options) {
    this.id = options.id
    wx.showShareMenu({ menus: ['shareAppMessage', 'shareTimeline'] })
    this.load()
  },
  async load() {
    this.setData({ loading: true, error: '' })
    try {
      const doc = await request(`/api/knowledge/${this.id}`)
      this.setData({ doc, contentNodes: markdownToNodes(doc.content || doc.description || '') })
      wx.setNavigationBarTitle({ title: doc.title || '知识详情' })
    } catch (e) {
      this.setData({ doc: null, contentNodes: [], error: e.message || '知识内容加载失败' })
    }
    this.setData({ loading: false })
  },
  onShareAppMessage() {
    const doc = this.data.doc || {}
    return {
      title: doc.title ? `${doc.title}｜AI知识库` : 'AI应用学堂知识库',
      path: `/pages/knowledge-detail/index?id=${encodeURIComponent(this.id || '')}`,
    }
  },
  onShareTimeline() {
    const doc = this.data.doc || {}
    return {
      title: doc.title ? `${doc.title}｜AI知识库` : 'AI应用学堂知识库',
      query: `id=${encodeURIComponent(this.id || '')}`,
    }
  },
})
