const { request, upload, formatAssetUrl } = require('../../utils/request')
const auth = require('../../utils/auth')

const WEB_ADMIN_URL = 'https://aixt666.com/admin'

const tabs = [
  { key: 'overview', label: '数据大盘' },
  { key: 'tutorials', label: 'AI场景内容管理' },
  { key: 'tags', label: 'AI工具管理' },
  { key: 'live', label: '活动与直播管理' },
  { key: 'podcasts', label: '北辰AI播客管理' },
  { key: 'knowledge', label: 'AI知识库管理' },
  { key: 'users', label: '用户与权限管理' },
  { key: 'settings', label: '后台设置' },
]

const listEndpoints = {
  users: '/api/admin/users',
  tutorials: '/api/admin/tutorials',
  tags: '/api/admin/tags',
  knowledge: '/api/admin/knowledge',
  feedback: '/api/admin/feedback',
  demands: '/api/admin/demands',
  podcasts: '/api/admin/podcasts',
}

const editorEndpoints = {
  tutorials: '/api/admin/tutorials',
  tags: '/api/admin/tags',
  knowledge: '/api/admin/knowledge',
}

const defaultLiveSettings = {
  title: '',
  speaker: '',
  status: 'upcoming',
  startTime: '',
  joinUrl: '',
  description: '',
  liveImages: [],
  workshopTitle: '',
  workshopTime: '',
  workshopLocation: '',
  workshopDescription: '',
  workshopImages: [],
  heroVideoUrl: '',
  communityQrCode: '',
}

const editorSelectOptions = {
  difficulty: ['L1', 'L2', 'L3'],
  tutorialStatus: ['draft', 'published'],
  knowledgeStatus: ['draft', 'published'],
  tagType: ['scene', 'tool', 'role', 'overseas'],
}

const editorSelectLabels = {
  difficulty: ['入门 L1', '进阶 L2', '高级 L3'],
  tutorialStatus: ['草稿', '已发布'],
  knowledgeStatus: ['草稿', '已发布'],
  tagType: ['场景', '工具', '角色', '海外'],
}

Page({
  data: {
    authorized: false,
    adminName: '',
    username: 'admin',
    password: '',
    loginLoading: false,
    loginError: '',
    tabs,
    tab: 'overview',
    settingsTab: 'feedback',
    loading: false,
    saving: false,
    errorMessage: '',
    podcastUploading: false,
    podcastDraft: { title: '', description: '' },
    podcastFileName: '',
    podcastFilePath: '',
    podcastFileSize: 0,
    playingPodcastId: '',
    items: [],
    stats: {},
    editor: null,
    editorType: '',
    live: { ...defaultLiveSettings },
    webAdminUrl: WEB_ADMIN_URL,
    difficultyOptions: editorSelectOptions.difficulty,
    difficultyLabels: editorSelectLabels.difficulty,
    tutorialStatusOptions: editorSelectOptions.tutorialStatus,
    tutorialStatusLabels: editorSelectLabels.tutorialStatus,
    knowledgeStatusOptions: editorSelectOptions.knowledgeStatus,
    knowledgeStatusLabels: editorSelectLabels.knowledgeStatus,
    tagTypeOptions: editorSelectOptions.tagType,
    tagTypeLabels: editorSelectLabels.tagType,
    liveStatusOptions: ['upcoming', 'live', 'ended'],
    liveStatusLabels: ['即将开始', '直播中', '已结束'],
  },

  onLoad() {
    this.restoreAdmin()
  },

  onUnload() {
    if (this.podcastAudio) this.podcastAudio.destroy()
  },

  async restoreAdmin() {
    const storedUser = wx.getStorageSync('user')
    if (storedUser && storedUser.role === 'admin') {
      this.setData({ authorized: true, adminName: storedUser.nickname || storedUser.username || '管理员' })
      this.load()
      return
    }
    if (!wx.getStorageSync('accessToken')) return

    try {
      const user = await request('/api/auth/me')
      if (user && user.role === 'admin') {
        auth.applyUser(user)
        this.setData({ authorized: true, adminName: user.nickname || user.username || '管理员' })
        this.load()
      }
    } catch (error) {}
  },

  field(event) {
    this.setData({ [event.currentTarget.dataset.field]: event.detail.value })
  },

  async adminLogin() {
    const username = this.data.username.trim()
    const password = this.data.password
    if (!username || !password) {
      wx.showToast({ title: '请输入管理员用户名和密码', icon: 'none' })
      return
    }

    this.setData({ loginLoading: true, loginError: '' })
    try {
      const data = await request('/api/auth/admin/login', {
        method: 'POST',
        data: { username, password },
      })
      wx.setStorageSync('accessToken', data.accessToken)
      wx.setStorageSync('refreshToken', data.refreshToken)
      const user = await auth.fetchCurrentUser()
      if (user.role !== 'admin') throw new Error('没有管理员权限')
      this.setData({
        authorized: true,
        adminName: user.nickname || user.username || username,
        password: '',
        loginError: '',
      })
      this.load()
    } catch (error) {
      this.setData({ loginError: error.message || '登录失败' })
      wx.showToast({ title: error.message || '登录失败', icon: 'none' })
    } finally {
      this.setData({ loginLoading: false })
    }
  },

  logout() {
    if (this.podcastAudio) this.podcastAudio.stop()
    auth.logout()
    this.setData({
      authorized: false,
      adminName: '',
      password: '',
      items: [],
      stats: {},
      editor: null,
      tab: 'overview',
      loginError: '',
      errorMessage: '',
      settingsTab: 'feedback',
      podcastDraft: { title: '', description: '' },
      podcastFileName: '',
      podcastFilePath: '',
      podcastFileSize: 0,
      playingPodcastId: '',
    })
  },

  copyWebAdmin() {
    wx.setClipboardData({
      data: WEB_ADMIN_URL,
      success: () => wx.showToast({ title: '网页后台地址已复制', icon: 'none' }),
    })
  },

  switchTab(event) {
    const tab = event.currentTarget.dataset.key
    if (tab === this.data.tab) return
    if (this.data.tab === 'podcasts' && this.podcastAudio) this.podcastAudio.stop()
    this.setData({ tab, items: [], editor: null, playingPodcastId: '', errorMessage: '' })
    this.load()
  },

  switchSettings(event) {
    const settingsTab = event.currentTarget.dataset.key
    if (!['feedback', 'demands'].includes(settingsTab) || settingsTab === this.data.settingsTab) return
    this.setData({ settingsTab, items: [], errorMessage: '' })
    this.load()
  },

  async load() {
    if (!this.data.authorized) return
    const tab = this.data.tab
    this.setData({ loading: true, errorMessage: '' })
    try {
      if (tab === 'overview') {
        this.setData({ stats: await request('/api/admin/dashboard-stats') })
      } else if (tab === 'live') {
        const response = await request('/api/admin/live-settings')
        this.setData({
          live: {
            ...defaultLiveSettings,
            ...(response || {}),
            liveImages: Array.isArray(response && response.liveImages) ? response.liveImages : [],
            workshopImages: Array.isArray(response && response.workshopImages) ? response.workshopImages : [],
          },
        })
      } else {
        const listType = tab === 'settings' ? this.data.settingsTab : tab
        const endpoint = listEndpoints[listType]
        if (!endpoint) throw new Error('当前模块未配置管理接口')
        const response = await request(endpoint)
        let items = Array.isArray(response) ? response : []
        if (listType === 'feedback') {
          items = items.map(item => ({
            ...item,
            tutorialTitle: item.tutorial && item.tutorial.title ? item.tutorial.title : '已删除教程',
          }))
        } else if (listType === 'podcasts') {
          items = items.map(item => ({ ...item, playUrl: formatAssetUrl(item.audioUrl) }))
        }
        this.setData({ items })
      }
    } catch (error) {
      this.handleApiError(error, '加载失败')
    } finally {
      this.setData({ loading: false })
    }
  },

  handleApiError(error, fallback) {
    if (error && (error.statusCode === 401 || error.statusCode === 403)) {
      auth.logout()
      this.setData({ authorized: false, adminName: '', editor: null, errorMessage: '', loginError: '管理会话已失效，请重新登录' })
      wx.showToast({ title: '管理会话已失效，请重新登录', icon: 'none' })
      return
    }
    const message = (error && error.message) || fallback
    this.setData({ errorMessage: message })
    wx.showToast({ title: message, icon: 'none' })
  },

  editorField(event) {
    this.setData({ [`editor.${event.currentTarget.dataset.field}`]: event.detail.value })
  },

  liveField(event) {
    this.setData({ [`live.${event.currentTarget.dataset.field}`]: event.detail.value })
  },

  pickEditorField(event) {
    const field = event.currentTarget.dataset.field
    const optionsKey = event.currentTarget.dataset.options
    const options = editorSelectOptions[optionsKey] || []
    const value = options[Number(event.detail.value)]
    if (value !== undefined) this.setData({ [`editor.${field}`]: value })
  },

  pickLiveStatus(event) {
    const status = this.data.liveStatusOptions[Number(event.detail.value)]
    if (status) this.setData({ 'live.status': status })
  },

  create() {
    const type = this.data.tab
    let defaults
    if (type === 'tutorials') {
      defaults = {
        title: '', description: '', content: '', duration: 5, difficulty: 'L1',
        status: 'draft', toolName: '', imageUrl: '', videoUrl: '', tagIds: [],
      }
    } else if (type === 'tags') {
      defaults = {
        name: '', type: 'scene', description: '', category: '', url: '', icon: '', sortOrder: 0,
      }
    } else if (type === 'knowledge') {
      defaults = {
        title: '', description: '', content: '', category: '通用', tagsText: '', status: 'published',
      }
    } else {
      return
    }
    this.setData({ editor: defaults, editorType: type, errorMessage: '' })
  },

  edit(event) {
    const item = this.data.items.find(row => row.id === event.currentTarget.dataset.id)
    if (!item) return

    let editor = { ...item }
    if (this.data.tab === 'tutorials') {
      editor = {
        ...editor,
        tagIds: Array.isArray(item.tags) ? item.tags.map(relation => relation.tagId).filter(Boolean) : [],
      }
    } else if (this.data.tab === 'knowledge') {
      editor.tagsText = Array.isArray(item.tags) ? item.tags.join(', ') : ''
    } else if (this.data.tab === 'tags') {
      editor._originalType = item.type
    }
    this.setData({ editor, editorType: this.data.tab, errorMessage: '' })
  },

  closeEditor() {
    if (this.data.saving) return
    this.setData({ editor: null })
  },

  validateEditor(editor, editorType) {
    if (editorType === 'tags') {
      if (!String(editor.name || '').trim()) return '请输入工具或标签名称'
      if (!editorSelectOptions.tagType.includes(editor.type)) return '标签类型不正确'
      if (editor.id && editor.type === 'overseas' && editor._originalType !== 'overseas') {
        return '现有标签暂不支持改为海外类型'
      }
      return ''
    }
    if (!String(editor.title || '').trim()) return '请输入标题'
    if (editorType === 'tutorials' && !editorSelectOptions.difficulty.includes(editor.difficulty)) {
      return '教程难度不正确'
    }
    if (editorType === 'tutorials' && !editorSelectOptions.tutorialStatus.includes(editor.status)) {
      return '请选择教程发布状态'
    }
    if (editorType === 'knowledge' && !editorSelectOptions.knowledgeStatus.includes(editor.status)) {
      return '请选择知识文档发布状态'
    }
    return ''
  },

  async saveEditor() {
    const { editor, editorType } = this.data
    if (!editor || this.data.saving) return
    const validationError = this.validateEditor(editor, editorType)
    if (validationError) {
      wx.showToast({ title: validationError, icon: 'none' })
      return
    }

    const endpoint = editorEndpoints[editorType]
    if (!endpoint) return
    const editorId = editor.id
    const originalType = editor._originalType
    const payload = { ...editor }
    ;['id', 'createdAt', 'updatedAt', 'viewCount', 'doneCount', '_originalType'].forEach(key => delete payload[key])

    if (editorType === 'knowledge') {
      payload.tags = String(payload.tagsText || '')
        .split(/[,，]/)
        .map(value => value.trim())
        .filter(Boolean)
      delete payload.tagsText
    }
    if (editorType === 'tutorials') {
      payload.duration = Number(payload.duration) || 5
      payload.tagIds = Array.isArray(editor.tagIds) ? editor.tagIds : []
      delete payload.tags
      delete payload.tagsText
    }
    if (editorType === 'tags') {
      payload.sortOrder = Number(payload.sortOrder) || 0
      // 后端创建支持 overseas，但当前更新路由不接受；编辑既有海外标签时省略未变的 type。
      if (editorId && originalType === 'overseas' && payload.type === 'overseas') delete payload.type
    }

    this.setData({ saving: true, errorMessage: '' })
    try {
      await request(`${endpoint}${editorId ? `/${editorId}` : ''}`, {
        method: editorId ? 'PUT' : 'POST',
        data: payload,
      })
      this.setData({ editor: null })
      wx.showToast({ title: '内容已保存' })
      this.load()
    } catch (error) {
      this.handleApiError(error, '保存失败')
    } finally {
      this.setData({ saving: false })
    }
  },

  remove(event) {
    const endpoint = editorEndpoints[this.data.tab]
    const id = event.currentTarget.dataset.id
    if (!endpoint || !id) return
    wx.showModal({
      title: '确认删除',
      content: '删除后无法恢复，是否继续？',
      confirmColor: '#ef6464',
      success: async result => {
        if (!result.confirm) return
        try {
          await request(`${endpoint}/${id}`, { method: 'DELETE' })
          wx.showToast({ title: '已删除' })
          this.load()
        } catch (error) {
          this.handleApiError(error, '删除失败')
        }
      },
    })
  },

  changeRole(event) {
    const id = event.currentTarget.dataset.id
    wx.showActionSheet({
      itemList: ['免费用户', 'VIP 角色', '管理员'],
      success: async result => {
        const role = ['free', 'vip', 'admin'][result.tapIndex]
        try {
          await request(`/api/admin/users/${id}/role`, { method: 'PUT', data: { role } })
          wx.showToast({ title: '角色已更新' })
          this.load()
        } catch (error) {
          this.handleApiError(error, '角色更新失败')
        }
      },
    })
  },

  podcastDraftField(event) {
    this.setData({ [`podcastDraft.${event.currentTarget.dataset.field}`]: event.detail.value })
  },

  podcastItemField(event) {
    const index = Number(event.currentTarget.dataset.index)
    const field = event.currentTarget.dataset.field
    if (!Number.isInteger(index) || !['title', 'description'].includes(field) || !this.data.items[index]) return
    this.setData({ [`items[${index}].${field}`]: event.detail.value })
  },

  choosePodcastAudio() {
    wx.chooseMessageFile({
      count: 1,
      type: 'file',
      extension: ['mp3'],
      success: result => {
        const selected = result.tempFiles && result.tempFiles[0]
        if (!selected) return
        const name = selected.name || ''
        if (!/\.mp3$/i.test(name)) {
          wx.showToast({ title: '请选择 MP3 音频文件', icon: 'none' })
          return
        }
        if (Number(selected.size) > 200 * 1024 * 1024) {
          wx.showToast({ title: '音频不能超过 200MB', icon: 'none' })
          return
        }
        this.setData({
          podcastFileName: name,
          podcastFilePath: selected.path,
          podcastFileSize: Number(selected.size) || 0,
        })
      },
    })
  },

  async persistPodcasts(items) {
    const podcasts = items.map((item, index) => ({
      id: item.id,
      title: String(item.title || '').trim(),
      description: String(item.description || '').trim(),
      audioUrl: String(item.audioUrl || '').trim(),
      createdAt: item.createdAt,
      sortOrder: index,
    }))
    const response = await request('/api/admin/podcasts', {
      method: 'PUT',
      data: { podcasts },
    })
    const normalized = Array.isArray(response)
      ? response.map(item => ({ ...item, playUrl: formatAssetUrl(item.audioUrl) }))
      : []
    this.setData({ items: normalized })
    return normalized
  },

  async publishPodcast() {
    const title = String(this.data.podcastDraft.title || '').trim()
    if (!title) {
      wx.showToast({ title: '请填写播客标题', icon: 'none' })
      return
    }
    if (!this.data.podcastFilePath) {
      wx.showToast({ title: '请选择 MP3 音频文件', icon: 'none' })
      return
    }
    if (this.data.podcastUploading) return

    this.setData({ podcastUploading: true, errorMessage: '' })
    try {
      const uploaded = await upload('/api/upload/audio', this.data.podcastFilePath, 'audio', {}, { timeout: 600_000 })
      const next = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        title,
        description: String(this.data.podcastDraft.description || '').trim(),
        audioUrl: uploaded.url,
        createdAt: new Date().toISOString(),
        sortOrder: 0,
      }
      await this.persistPodcasts([next, ...this.data.items])
      this.setData({
        podcastDraft: { title: '', description: '' },
        podcastFileName: '',
        podcastFilePath: '',
        podcastFileSize: 0,
      })
      wx.showToast({ title: '播客已发布' })
    } catch (error) {
      this.handleApiError(error, '播客上传失败')
    } finally {
      this.setData({ podcastUploading: false })
    }
  },

  async savePodcasts() {
    if (this.data.saving) return
    if (this.data.items.some(item => !String(item.title || '').trim() || !String(item.audioUrl || '').trim())) {
      wx.showToast({ title: '标题和音频地址不能为空', icon: 'none' })
      return
    }
    this.setData({ saving: true, errorMessage: '' })
    try {
      await this.persistPodcasts(this.data.items)
      wx.showToast({ title: '播客内容已保存' })
    } catch (error) {
      this.handleApiError(error, '保存失败')
    } finally {
      this.setData({ saving: false })
    }
  },

  movePodcast(event) {
    const index = Number(event.currentTarget.dataset.index)
    const target = index + Number(event.currentTarget.dataset.offset)
    if (!Number.isInteger(index) || target < 0 || target >= this.data.items.length) return
    const items = [...this.data.items]
    ;[items[index], items[target]] = [items[target], items[index]]
    this.setData({ items })
  },

  removePodcast(event) {
    const index = Number(event.currentTarget.dataset.index)
    if (!Number.isInteger(index) || !this.data.items[index]) return
    wx.showModal({
      title: '移除播客节目',
      content: '移除后需点击“保存修改”才会同步到前台。',
      confirmColor: '#ef6464',
      success: result => {
        if (!result.confirm) return
        const items = [...this.data.items]
        items.splice(index, 1)
        this.setData({ items })
      },
    })
  },

  togglePodcastAudio(event) {
    const id = event.currentTarget.dataset.id
    const item = this.data.items.find(row => row.id === id)
    if (!item || !item.playUrl) return

    if (!this.podcastAudio) {
      this.podcastAudio = wx.createInnerAudioContext()
      this.podcastAudio.onEnded(() => this.setData({ playingPodcastId: '' }))
      this.podcastAudio.onError(() => {
        this.setData({ playingPodcastId: '' })
        wx.showToast({ title: '音频播放失败', icon: 'none' })
      })
    }

    if (this.data.playingPodcastId === id) {
      this.podcastAudio.pause()
      this.setData({ playingPodcastId: '' })
      return
    }

    this.podcastAudio.stop()
    this.podcastAudio.src = item.playUrl
    this.podcastAudio.play()
    this.setData({ playingPodcastId: id })
  },

  async saveLive() {
    if (this.data.saving) return
    if (!this.data.liveStatusOptions.includes(this.data.live.status)) {
      wx.showToast({ title: '直播状态不正确', icon: 'none' })
      return
    }
    this.setData({ saving: true, errorMessage: '' })
    try {
      await request('/api/admin/live-settings', { method: 'POST', data: this.data.live })
      wx.showToast({ title: '活动直播设置已保存' })
    } catch (error) {
      this.handleApiError(error, '保存失败')
    } finally {
      this.setData({ saving: false })
    }
  },

  uploadTutorialImage() {
    this.chooseAndUpload(['image'], '/api/upload/image', 'imageUrl')
  },

  uploadTutorialVideo() {
    this.chooseAndUpload(['video'], '/api/upload/video', 'videoUrl', 'video')
  },

  uploadTagIcon() {
    this.chooseAndUpload(['image'], '/api/upload/image', 'icon')
  },

  chooseAndUpload(mediaType, path, field, name = 'image') {
    wx.chooseMedia({
      count: 1,
      mediaType,
      success: async result => {
        const selected = result.tempFiles && result.tempFiles[0]
        if (!selected) return
        wx.showLoading({ title: '上传中' })
        try {
          const data = await upload(path, selected.tempFilePath, name)
          this.setData({ [`editor.${field}`]: data.url })
          wx.showToast({ title: '上传成功' })
        } catch (error) {
          this.handleApiError(error, '上传失败')
        } finally {
          wx.hideLoading()
        }
      },
    })
  },

  uploadLiveImages(event) {
    const field = event.currentTarget.dataset.field
    if (!['liveImages', 'workshopImages'].includes(field)) return
    wx.chooseMedia({
      count: 9,
      mediaType: ['image'],
      success: async result => {
        wx.showLoading({ title: '上传中' })
        try {
          const urls = []
          for (const file of result.tempFiles || []) {
            const data = await upload('/api/upload/image', file.tempFilePath, 'image')
            if (data.url) urls.push(data.url)
          }
          this.setData({ [`live.${field}`]: [...(this.data.live[field] || []), ...urls] })
          wx.showToast({ title: `已上传 ${urls.length} 张`, icon: 'none' })
        } catch (error) {
          this.handleApiError(error, '上传失败')
        } finally {
          wx.hideLoading()
        }
      },
    })
  },

  removeLiveImage(event) {
    const field = event.currentTarget.dataset.field
    const index = Number(event.currentTarget.dataset.index)
    if (!['liveImages', 'workshopImages'].includes(field) || !Number.isInteger(index)) return
    const images = [...(this.data.live[field] || [])]
    images.splice(index, 1)
    this.setData({ [`live.${field}`]: images })
  },

  uploadHeroVideo() {
    this.chooseLiveAsset(['video'], '/api/upload/video', 'heroVideoUrl', 'video')
  },

  uploadCommunityQr() {
    this.chooseLiveAsset(['image'], '/api/upload/image', 'communityQrCode', 'image')
  },

  chooseLiveAsset(mediaType, path, field, name) {
    wx.chooseMedia({
      count: 1,
      mediaType,
      success: async result => {
        const selected = result.tempFiles && result.tempFiles[0]
        if (!selected) return
        wx.showLoading({ title: '上传中' })
        try {
          const data = await upload(path, selected.tempFilePath, name)
          this.setData({ [`live.${field}`]: data.url })
          wx.showToast({ title: '上传成功' })
        } catch (error) {
          this.handleApiError(error, '上传失败')
        } finally {
          wx.hideLoading()
        }
      },
    })
  },
})
