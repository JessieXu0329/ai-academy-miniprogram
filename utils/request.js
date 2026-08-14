const REQUEST_TIMEOUT = 15_000
const UPLOAD_TIMEOUT = 120_000

let refreshPromise = null

function normalizeFirstPartyUrl(value) {
  return String(value || '').replace(/^http:\/\/(www\.)?aixt666\.com(?=\/|$)/i, 'https://$1aixt666.com')
}

function getApiBase() {
  const app = getApp()
  const apiBase = app && app.globalData && app.globalData.apiBase
  if (!apiBase) throw new Error('API_BASE_NOT_CONFIGURED')
  return normalizeFirstPartyUrl(apiBase).replace(/\/+$/, '')
}

function getBaseProtocol() {
  const matched = getApiBase().match(/^(https?:)/i)
  return matched ? matched[1] : 'https:'
}

function buildUrl(path) {
  const value = String(path || '')
  if (/^https?:\/\//i.test(value)) return normalizeFirstPartyUrl(value)
  if (value.startsWith('//')) return `${getBaseProtocol()}${value}`
  return `${getApiBase()}${value.startsWith('/') ? '' : '/'}${value}`
}

function formatAssetUrl(url) {
  if (!url) return ''
  const value = String(url).trim()
  if (!value) return ''
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) return normalizeFirstPartyUrl(value)
  if (value.startsWith('//')) return `${getBaseProtocol()}${value}`
  return `${getApiBase()}${value.startsWith('/') ? '' : '/'}${value}`
}

function clearSession() {
  wx.removeStorageSync('accessToken')
  wx.removeStorageSync('refreshToken')
  wx.removeStorageSync('user')
  try {
    const app = getApp()
    if (app && app.globalData) app.globalData.user = null
  } catch (error) {}
}

function normalizeFailure(error, fallbackMessage) {
  if (error instanceof Error) return error
  const normalized = new Error((error && error.errMsg) || fallbackMessage)
  if (error && typeof error === 'object') Object.assign(normalized, error)
  return normalized
}

function parseResponseData(data) {
  if (typeof data !== 'string') return data
  try {
    return JSON.parse(data)
  } catch (error) {
    return data
  }
}

function createHttpError(response, fallbackMessage = '请求失败') {
  const data = parseResponseData(response && response.data)
  const message = data && typeof data === 'object' && data.error ? data.error : fallbackMessage
  const error = new Error(message)
  error.statusCode = response && response.statusCode
  error.data = data
  return error
}

function rawRequest(options) {
  return new Promise((resolve, reject) => {
    wx.request({
      timeout: REQUEST_TIMEOUT,
      ...options,
      success: resolve,
      fail: error => reject(normalizeFailure(error, '网络请求失败')),
    })
  })
}

function rawUpload(options) {
  return new Promise((resolve, reject) => {
    wx.uploadFile({
      timeout: UPLOAD_TIMEOUT,
      ...options,
      success: resolve,
      fail: error => reject(normalizeFailure(error, '上传失败')),
    })
  })
}

async function refreshSession() {
  if (refreshPromise) return refreshPromise

  refreshPromise = (async () => {
    const refreshToken = wx.getStorageSync('refreshToken')
    if (!refreshToken) throw new Error('NO_REFRESH_TOKEN')

    const response = await rawRequest({
      url: buildUrl('/api/auth/refresh'),
      method: 'POST',
      data: { refreshToken },
      header: { 'content-type': 'application/json' },
    })
    const data = parseResponseData(response.data)
    if (response.statusCode < 200 || response.statusCode >= 300 || !data || !data.accessToken || !data.refreshToken) {
      throw createHttpError({ ...response, data }, '登录状态已失效')
    }

    wx.setStorageSync('accessToken', data.accessToken)
    wx.setStorageSync('refreshToken', data.refreshToken)
    return data.accessToken
  })()

  try {
    return await refreshPromise
  } catch (error) {
    clearSession()
    throw error
  } finally {
    refreshPromise = null
  }
}

async function recoverFromUnauthorized(tokenAtRequest) {
  const latestToken = wx.getStorageSync('accessToken')
  if (latestToken && latestToken !== tokenAtRequest) return latestToken
  return refreshSession()
}

async function request(path, options = {}) {
  const { retried = false, header: customHeader = {}, timeout = REQUEST_TIMEOUT, ...requestOptions } = options
  const tokenAtRequest = wx.getStorageSync('accessToken')
  const header = { 'content-type': 'application/json', ...customHeader }
  if (tokenAtRequest && !header.Authorization) header.Authorization = `Bearer ${tokenAtRequest}`

  const response = await rawRequest({
    ...requestOptions,
    url: buildUrl(path),
    method: options.method || 'GET',
    header,
    timeout,
  })
  response.data = parseResponseData(response.data)

  if (response.statusCode === 401) {
    if (retried || !wx.getStorageSync('refreshToken')) {
      clearSession()
      throw createHttpError(response, '登录状态已失效')
    }

    try {
      await recoverFromUnauthorized(tokenAtRequest)
    } catch (error) {
      clearSession()
      const sessionError = createHttpError(response, '登录状态已失效')
      sessionError.cause = error
      throw sessionError
    }
    return request(path, { ...options, retried: true })
  }

  if (response.statusCode < 200 || response.statusCode >= 300) {
    throw createHttpError(response)
  }
  return response.data
}

async function upload(path, filePath, name = 'image', formData = {}, options = {}) {
  const { retried = false, header: customHeader = {}, timeout = UPLOAD_TIMEOUT } = options
  const tokenAtRequest = wx.getStorageSync('accessToken')
  const header = { ...customHeader }
  if (tokenAtRequest && !header.Authorization) header.Authorization = `Bearer ${tokenAtRequest}`

  const response = await rawUpload({
    url: buildUrl(path),
    filePath,
    name,
    formData,
    header,
    timeout,
  })
  response.data = parseResponseData(response.data)

  if (response.statusCode === 401) {
    if (retried || !wx.getStorageSync('refreshToken')) {
      clearSession()
      throw createHttpError(response, '登录状态已失效')
    }

    try {
      await recoverFromUnauthorized(tokenAtRequest)
    } catch (error) {
      clearSession()
      const sessionError = createHttpError(response, '登录状态已失效')
      sessionError.cause = error
      throw sessionError
    }
    return upload(path, filePath, name, formData, { ...options, retried: true })
  }

  if (response.statusCode < 200 || response.statusCode >= 300) {
    throw createHttpError(response, '上传失败')
  }
  return response.data
}

module.exports = { request, upload, refreshSession, getApiBase, formatAssetUrl }
