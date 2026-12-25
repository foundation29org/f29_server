'use strict'

const Stripe = require('stripe')
const sponsorshipService = require('../services/sponsorshipService')
const config = require('../config')

function createSponsorship(req, res) {
  sponsorshipService.createSponsorship(req.body)
    .then((result) => {
      if (result.error === 'invalid_disease_code') {
        return res.status(400).json({ error: result.error })
      }
      if (result.error === 'invalid_email') {
        return res.status(400).json({ error: result.error })
      }
      if (result.error === 'invalid_amount') {
        return res.status(400).json({ error: result.error })
      }
      return res.status(201).json(result)
    })
    .catch((error) => {
      console.error('Error creating sponsorship:', error.message)
      res.status(500).json({ error: 'sponsorship_create_failed' })
    })
}

function getStats(req, res) {
  sponsorshipService.getStats()
    .then((stats) => res.json(stats))
    .catch((error) => {
      console.error('Error loading sponsorship stats:', error.message)
      res.status(500).json({ error: 'sponsorship_stats_unavailable' })
    })
}

function donorboxWebhook(req, res) {
  // Without a configured secret anyone could confirm a sponsorship: refuse, as the Stripe webhook does.
  const secret = config.DONORBOX_WEBHOOK_SECRET
  if (!secret) {
    return res.status(503).json({ error: 'donorbox_webhook_not_configured' })
  }
  const provided = String(req.get('x-donorbox-secret') || req.query.secret || '')
  const a = Buffer.from(provided), b = Buffer.from(secret)
  if (a.length !== b.length || !require('crypto').timingSafeEqual(a, b)) {
    return res.status(401).json({ error: 'invalid_webhook_secret' })
  }

  sponsorshipService.confirmFromWebhook(req.body)
    .then((result) => {
      if (result.error === 'missing_sponsorship_id') {
        return res.status(400).json({ error: result.error })
      }
      if (result.error === 'not_found') {
        return res.status(404).json({ error: result.error })
      }
      return res.json(result)
    })
    .catch((error) => {
      console.error('Donorbox webhook error:', error.message)
      res.status(500).json({ error: 'webhook_failed' })
    })
}

function stripeWebhook(req, res) {
  const secret = config.STRIPE_WEBHOOK_SECRET
  if (!secret) {
    console.error('STRIPE_WEBHOOK_SECRET is not configured')
    return res.status(503).json({ error: 'stripe_webhook_not_configured' })
  }

  const signature = req.get('stripe-signature')
  if (!signature) {
    return res.status(400).json({ error: 'missing_stripe_signature' })
  }

  let event
  try {
    event = Stripe.webhooks.constructEvent(req.body, signature, secret)
  } catch (error) {
    console.error('Stripe webhook signature verification failed:', error.message)
    return res.status(400).json({ error: 'invalid_stripe_signature' })
  }

  if (event.type !== 'charge.succeeded') {
    return res.json({ received: true, ignored: true, type: event.type })
  }

  sponsorshipService.confirmFromStripeCharge(event.data.object)
    .then((result) => {
      if (result.error === 'missing_charge_id') {
        return res.status(400).json({ error: result.error })
      }
      return res.json(result)
    })
    .catch((error) => {
      console.error('Stripe webhook error:', error.message)
      res.status(500).json({ error: 'stripe_webhook_failed' })
    })
}

module.exports = {
  createSponsorship,
  getStats,
  donorboxWebhook,
  stripeWebhook,
}
