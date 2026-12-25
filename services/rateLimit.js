'use strict'

const MAX_KEYS = 20000

function clientIp (req) {
  const first = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()
  const ip = first || (req.socket && req.socket.remoteAddress) || 'unknown'
  return ip.replace(/^(\d+\.\d+\.\d+\.\d+):\d+$/, '$1').slice(0, 64)
}

// Cuenta en memoria, por instancia
function limitBy (getKey, max, windowMs) {
  const hits = new Map()
  return function (req, res, next) {
    const now = Date.now()
    if (hits.size > MAX_KEYS) hits.clear()
    const key = getKey(req)
    let hit = hits.get(key)
    if (!hit || hit.reset <= now) {
      hit = { count: 0, reset: now + windowMs }
      hits.set(key, hit)
    }
    if (++hit.count > max) {
      res.set('Retry-After', String(Math.ceil((hit.reset - now) / 1000)))
      return res.status(429).json({ error: 'Too many requests' })
    }
    next()
  }
}

const limitByIp = (max, windowMs) => limitBy(clientIp, max, windowMs)
const limitTotal = (max, windowMs) => limitBy(() => 'all', max, windowMs)

module.exports = { limitByIp, limitTotal }
