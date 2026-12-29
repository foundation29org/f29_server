'use strict'

const Module = require('module')
const path = require('path')

const calls = { created: [], found: null, createError: null }
const fakeModel = {
  findOne: async () => calls.found,
  create: async (doc) => {
    if (calls.createError) throw calls.createError
    calls.created.push(doc)
    return doc
  },
}

function loadService () {
  const file = path.join(__dirname, '../services/ambassadorSignupService.js')
  delete require.cache[file]
  const original = Module._load
  Module._load = function (request, ...rest) {
    return request === '../models/ambassadorSignup' ? fakeModel : original.call(this, request, ...rest)
  }
  try { return require(file) } finally { Module._load = original }
}

describe('ambassador signup', () => {
  const payload = { name: 'Ana', email: 'ana@example.com', type: 'patient', message: 'hola' }
  let service

  beforeEach(() => {
    calls.created = []
    calls.found = null
    calls.createError = null
    service = loadService()
  })

  it('creates a new signup', async () => {
    const result = await service.createSignup(payload)
    expect(calls.created.length).toBe(1)
    expect(result).toEqual({ signup: { status: 'pending' } })
  })

  it('never changes an existing signup and answers the same', async () => {
    calls.found = { name: 'Original', save: () => { throw new Error('must not save') } }
    const result = await service.createSignup({ ...payload, name: 'Otro' })
    expect(calls.found.name).toBe('Original')
    expect(calls.created.length).toBe(0)
    expect(result).toEqual({ signup: { status: 'pending' } })
  })

  it('accepts two signups at once and rethrows other errors', async () => {
    calls.createError = Object.assign(new Error('dup'), { code: 11000 })
    expect(await service.createSignup(payload)).toEqual({ signup: { status: 'pending' } })
    calls.createError = new Error('db down')
    await expectAsync(service.createSignup(payload)).toBeRejectedWithError('db down')
  })

  it('rejects a bad email or type', async () => {
    expect(await service.createSignup({ ...payload, email: 'x' })).toEqual({ error: 'invalid_email' })
    expect(await service.createSignup({ ...payload, type: 'admin' })).toEqual({ error: 'invalid_type' })
  })
})
