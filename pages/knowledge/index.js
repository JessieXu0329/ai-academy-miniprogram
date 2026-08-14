const { request } = require('../../utils/request')
Page({
  data: { query: '', docs: [], allDocs: [], loading: true, loadFailed: false, categories: ['全部'], category: '全部' },
  onLoad() { this.load() },
  onPullDownRefresh() { this.load().finally(() => wx.stopPullDownRefresh()) },
  async load() {
    this.setData({ loading: true, loadFailed: false })
    try {
      const result = await request('/api/knowledge')
      const docs = Array.isArray(result) ? result : []
      const categories = ['全部', ...new Set(docs.map(item => item.category).filter(Boolean))]
      this.setData({ docs, allDocs: docs, categories })
    } catch (e) {
      this.setData({ loadFailed: true, docs: [], allDocs: [] })
    } finally {
      this.setData({ loading: false })
    }
  },
  search(e) { this.setData({ query: e.detail.value }); this.filter() },
  selectCategory(e) { this.setData({ category: e.currentTarget.dataset.value }); this.filter() },
  filter() { const { query, category, allDocs } = this.data; const q = query.trim().toLowerCase(); this.setData({ docs: allDocs.filter(item => (category === '全部' || item.category === category) && (!q || `${item.title}${item.description || ''}${item.content || ''}`.toLowerCase().includes(q))) }) },
  open(e) { wx.navigateTo({ url: `/pages/knowledge-detail/index?id=${e.currentTarget.dataset.id}` }) },
})
