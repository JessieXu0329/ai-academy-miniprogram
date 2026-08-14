const extConfig = typeof wx !== 'undefined' && wx.getExtConfigSync ? wx.getExtConfigSync() : {}
const DEFAULT_API_BASE = 'https://aixt666.com'

function normalizeApiBase(value) {
  const configured = String(value || '').trim()
  if (!configured) return DEFAULT_API_BASE
  // Keep an old first-party HTTP override from downgrading production traffic.
  return configured.replace(/^http:\/\/(www\.)?aixt666\.com(?=\/|$)/i, 'https://$1aixt666.com').replace(/\/+$/, '')
}

module.exports = {
  // 体验版/正式版也可通过 extConfig.apiBase 覆盖，无需重新改业务代码。
  apiBase: normalizeApiBase(extConfig.apiBase),
}
