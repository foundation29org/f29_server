// file that contains the routes of the api
'use strict'

const express = require('express')
const supportCtrl = require('../controllers/all/support')
const openAIserviceCtrl = require('../services/openai')
const bookCtrl = require('../services/book')
const iaClaroServiceCtrl = require('../controllers/iaclaro')
const evalGradoCtrl = require('../controllers/evalgrado')
const apadrinaCtrl = require('../controllers/apadrina')
const sponsorshipsCtrl = require('../controllers/sponsorships')
const ambassadorsCtrl = require('../controllers/ambassadors')
const cors = require('cors');
const { limitByIp, limitTotal } = require('../services/rateLimit')

const api = express.Router()
const config= require('../config')
const myApiKey = config.Server_Key;
const whitelist = config.allowedOrigins;

  // Middleware personalizado para CORS
  function corsWithOptions(req, res, next) {
    const corsOptions = {
      origin: function (origin, callback) {
        // No origin = server-to-server (e.g. Next.js proxy on GET) — same rule as app.js setCrossDomain
        if (!origin || whitelist.includes(origin)) {
          callback(null, true);
        } else {
          callback(new Error('Not allowed by CORS'));
        }
      },
    };

    cors(corsOptions)(req, res, next);
  }

  const checkApiKey = (req, res, next) => {
    // Permitir explícitamente solicitudes de tipo OPTIONS para el "preflight" de CORS
    if (req.method === 'OPTIONS') {
      return next();
    } else {
      const apiKey = req.get('x-api-key');
      if (apiKey && apiKey === myApiKey) {
        return next();
      } else {
        return res.status(401).json({ error: 'API Key no válida o ausente' });
      }
    }
  };

// Rutas que gastan en IA. La IP viaja en una cabecera que se puede falsear: el tope conjunto es el que acota el gasto.
const WINDOW = 10 * 60 * 1000
const limitQuestions = [limitByIp(40, WINDOW), limitTotal(300, WINDOW)]
const limitDocuments = [limitByIp(10, WINDOW), limitTotal(40, WINDOW)]
const limitDiseaseDetail = [limitByIp(40, WINDOW), limitTotal(300, WINDOW)]
// Joint limit only: the website calls through its own server, so the IP is not the visitor's
const limitSponsorships = limitTotal(200, WINDOW)
const limitSignups = [limitByIp(5, WINDOW), limitTotal(100, WINDOW)]

//services OPENAI
api.post('/callopenai', corsWithOptions, checkApiKey, limitQuestions, openAIserviceCtrl.callOpenAi)
api.post('/callbook', corsWithOptions, checkApiKey, limitQuestions, bookCtrl.callBook)
api.post('/callguia', corsWithOptions, checkApiKey, limitQuestions, bookCtrl.callguia)
api.post('/calliaClaro', corsWithOptions, checkApiKey, limitDocuments, iaClaroServiceCtrl.calliaClaro)
api.post('/callevalgrado', corsWithOptions, checkApiKey, limitDocuments, evalGradoCtrl.callEvalGrado)

//Support
api.post('/homesupport/', corsWithOptions, checkApiKey, supportCtrl.sendMsgLogoutSupport)

// Apadrina campaign
api.get('/apadrina/diseases', corsWithOptions, checkApiKey, apadrinaCtrl.getDiseases)
api.get('/apadrina/diseases/random', corsWithOptions, checkApiKey, apadrinaCtrl.getRandomDisease)
api.get('/apadrina/diseases/:code/detail', corsWithOptions, checkApiKey, limitDiseaseDetail, apadrinaCtrl.getDiseaseDetail)
api.post('/apadrina/ambassadors', corsWithOptions, checkApiKey, limitSignups, ambassadorsCtrl.createSignup)

// Apadrina sponsorships (Fase 2)
api.post('/sponsorships', corsWithOptions, checkApiKey, limitSponsorships, sponsorshipsCtrl.createSponsorship)
api.get('/sponsorships/stats', corsWithOptions, checkApiKey, sponsorshipsCtrl.getStats)
api.post('/sponsorships/webhook/donorbox', corsWithOptions, sponsorshipsCtrl.donorboxWebhook)

module.exports = api
