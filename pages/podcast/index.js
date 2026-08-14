const { request, formatAssetUrl } = require('../../utils/request')

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 2]
const SIGNAL_HEIGHTS = [34, 62, 86, 52, 100, 72, 44, 78, 58]

function pad(value) {
  return String(value).padStart(2, '0')
}

function formatDate(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return `${date.getFullYear()}/${pad(date.getMonth() + 1)}/${pad(date.getDate())}`
}

function formatTime(value) {
  const seconds = Number.isFinite(Number(value)) ? Math.max(0, Math.floor(Number(value))) : 0
  return `${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}`
}

function normalizePodcasts(list) {
  return (Array.isArray(list) ? list : []).map((item, index) => ({
    ...item,
    id: String(item.id || `podcast-${index}`),
    title: item.title || '未命名节目',
    description: item.description || '',
    audioUrl: formatAssetUrl(item.audioUrl),
    displayNumber: pad(index + 1),
    displayDate: formatDate(item.createdAt),
    playbackRate: 1,
  }))
}

Page({
  data: {
    podcasts: [],
    allPodcasts: [],
    query: '',
    loading: true,
    loadError: '',
    latestPodcastDate: '',
    activeAudioId: '',
    playingAudioId: '',
    currentTime: 0,
    duration: 0,
    currentTimeText: '00:00',
    durationText: '00:00',
    speedMenuId: '',
    speedOptions: SPEED_OPTIONS,
    signalHeights: SIGNAL_HEIGHTS,
  },

  onLoad() {
    this.createAudioContext()
    this.load()
  },

  onPullDownRefresh() {
    this.load().finally(() => wx.stopPullDownRefresh())
  },

  onHide() {
    this.setData({ speedMenuId: '' })
  },

  onUnload() {
    this.destroyed = true
    if (this.audioContext) {
      this.audioContext.destroy()
      this.audioContext = null
    }
  },

  createAudioContext() {
    const audio = wx.createInnerAudioContext()
    this.audioContext = audio
    this.destroyed = false
    this.seeking = false

    audio.onPlay(() => {
      if (!this.destroyed) this.setData({ playingAudioId: this.data.activeAudioId })
    })
    audio.onPause(() => {
      if (!this.destroyed) this.setData({ playingAudioId: '' })
    })
    audio.onTimeUpdate(() => {
      if (this.destroyed || this.seeking) return
      const currentTime = Number(audio.currentTime) || 0
      const duration = Number(audio.duration) || this.data.duration || 0
      this.setData({
        currentTime,
        duration,
        currentTimeText: formatTime(currentTime),
        durationText: formatTime(duration),
      })
    })
    audio.onCanplay(() => {
      if (this.destroyed) return
      setTimeout(() => {
        if (this.destroyed || !this.audioContext) return
        const duration = Number(this.audioContext.duration) || 0
        if (duration) this.setData({ duration, durationText: formatTime(duration) })
      }, 150)
    })
    audio.onEnded(() => {
      if (this.destroyed) return
      this.setData({
        playingAudioId: '',
        currentTime: 0,
        currentTimeText: '00:00',
      })
    })
    audio.onError(() => {
      if (this.destroyed) return
      this.setData({ playingAudioId: '' })
      wx.showToast({ title: '音频播放失败，请稍后重试', icon: 'none' })
    })
  },

  async load() {
    this.stopPlayback()
    this.setData({ loading: true, loadError: '', speedMenuId: '' })
    try {
      const data = await request('/api/podcasts')
      const allPodcasts = normalizePodcasts(data)
      const timestamps = allPodcasts
        .map(item => new Date(item.createdAt).getTime())
        .filter(value => Number.isFinite(value))
      const latestPodcastDate = timestamps.length
        ? formatDate(new Date(Math.max(...timestamps)).toISOString())
        : ''

      this.setData({ allPodcasts, latestPodcastDate })
      this.applySearch(this.data.query, allPodcasts)
    } catch (error) {
      this.setData({
        allPodcasts: [],
        podcasts: [],
        loadError: error.message || '播客内容加载失败，请稍后重试',
      })
    } finally {
      this.setData({ loading: false })
    }
  },

  onSearch(event) {
    const query = event.detail.value || ''
    this.setData({ query })
    this.applySearch(query)
  },

  clearSearch() {
    this.setData({ query: '' })
    this.applySearch('')
  },

  noop() {},

  applySearch(query, source) {
    const allPodcasts = source || this.data.allPodcasts
    const keyword = String(query || '').trim().toLowerCase()
    const podcasts = keyword
      ? allPodcasts.filter(item => `${item.title}${item.description}`.toLowerCase().includes(keyword))
      : allPodcasts

    if (this.data.activeAudioId && !podcasts.some(item => item.id === this.data.activeAudioId)) {
      this.stopPlayback()
    }
    this.setData({ podcasts })
  },

  togglePlayback(event) {
    const id = String(event.currentTarget.dataset.id)
    const item = this.data.allPodcasts.find(row => row.id === id)
    if (!item || !item.audioUrl || !this.audioContext) {
      wx.showToast({ title: '该节目暂无可播放音频', icon: 'none' })
      return
    }

    if (this.data.activeAudioId === id) {
      if (this.data.playingAudioId === id) this.audioContext.pause()
      else this.audioContext.play()
      return
    }

    this.audioContext.stop()
    this.audioContext.src = item.audioUrl
    this.audioContext.playbackRate = Number(item.playbackRate) || 1
    this.setData({
      activeAudioId: id,
      playingAudioId: '',
      currentTime: 0,
      duration: 0,
      currentTimeText: '00:00',
      durationText: '00:00',
      speedMenuId: '',
    })
    this.audioContext.play()
  },

  stopPlayback() {
    if (this.audioContext) this.audioContext.stop()
    this.setData({
      activeAudioId: '',
      playingAudioId: '',
      currentTime: 0,
      duration: 0,
      currentTimeText: '00:00',
      durationText: '00:00',
    })
  },

  toggleSpeedMenu(event) {
    const id = String(event.currentTarget.dataset.id)
    this.setData({ speedMenuId: this.data.speedMenuId === id ? '' : id })
  },

  selectSpeed(event) {
    const id = String(event.currentTarget.dataset.id)
    const rate = Number(event.currentTarget.dataset.rate)
    if (!SPEED_OPTIONS.includes(rate)) return

    const allPodcasts = this.data.allPodcasts.map(item => (
      item.id === id ? { ...item, playbackRate: rate } : item
    ))
    this.setData({ allPodcasts, speedMenuId: '' })
    this.applySearch(this.data.query, allPodcasts)
    if (this.data.activeAudioId === id && this.audioContext) this.audioContext.playbackRate = rate
  },

  onSeekChanging(event) {
    const currentTime = Number(event.detail.value) || 0
    this.seeking = true
    this.setData({ currentTime, currentTimeText: formatTime(currentTime) })
  },

  onSeekChange(event) {
    const currentTime = Number(event.detail.value) || 0
    if (this.audioContext && this.data.activeAudioId) this.audioContext.seek(currentTime)
    this.seeking = false
    this.setData({ currentTime, currentTimeText: formatTime(currentTime) })
  },
})
