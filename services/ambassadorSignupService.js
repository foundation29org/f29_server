'use strict'

const crypto = require('crypto')
const AmbassadorSignup = require('../models/ambassadorSignup')

function hashEmail(email) {
  const normalized = String(email || '').trim().toLowerCase()
  if (!normalized) return ''
  return crypto.createHash('sha256').update(normalized).digest('hex')
}

function normalizeType(value) {
  if (value === 'patient') return 'patient'
  if (value === 'healthcare') return 'healthcare'
  if (value === 'general') return 'general'
  return null
}

async function createSignup(payload = {}) {
  const name = String(payload.name || '').trim().slice(0, 200)
  const email = String(payload.email || '').trim().slice(0, 254)
  const emailHash = hashEmail(email)
  const type = normalizeType(payload.type)
  const message = String(payload.message || '').trim().slice(0, 2000)

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { error: 'invalid_email' }
  }
  if (!type) {
    return { error: 'invalid_type' }
  }

  // The form has no login, so anyone can type somebody else's email: an existing
  // signup is never changed, and the answer is the same whether it existed or not.
  const existing = await AmbassadorSignup.findOne({ emailHash })
  if (!existing) {
    try {
      await AmbassadorSignup.create({
        name,
        email,
        emailHash,
        type,
        message,
        locale: payload.locale === 'en' ? 'en' : 'es',
        source: String(payload.source || 'apadrina').trim().slice(0, 100) || 'apadrina',
        status: 'pending',
      })
    } catch (error) {
      // Two signups with the same email at once: the first one stays
      if (error.code !== 11000) throw error
    }
  }

  return { signup: { status: 'pending' } }
}

module.exports = {
  createSignup,
}
