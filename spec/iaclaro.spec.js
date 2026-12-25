'use strict';

const http = require('http');
const path = require('path');
const express = require('express');
const axios = require('axios');

const ctrlPath = path.resolve(__dirname, '../controllers/iaclaro.js');
const { limitByIp, limitTotal } = require('../services/rateLimit');

function response() {
  return {
    code: 0, body: null,
    status(c) { this.code = c; return this; },
    json(b) { this.body = b; return this; },
  };
}

const PDF = 'application/pdf';

describe('iaclaro', () => {
  let posted, logged;

  beforeEach(() => {
    posted = [];
    logged = [];
    spyOn(console, 'log').and.callFake((...a) => logged.push(a.join(' ')));
    spyOn(console, 'error').and.callFake((...a) => logged.push(a.join(' ')));
    spyOn(axios, 'get').and.resolveTo({ data: { status: 'succeeded', analyzeResult: { content: 'texto del informe medico' } } });
    spyOn(axios, 'delete').and.resolveTo({});
    spyOn(axios, 'post').and.callFake(async (url, body) => {
      posted.push({ url, body });
      if (url.includes('documentintelligence')) return { headers: { 'operation-location': 'https://x/op' } };
      return { data: { choices: [{ message: { content: 'respuesta' } }] } };
    });
  });

  const call = async (files) => {
    const res = response();
    await require(ctrlPath).calliaClaro({ files, body: {} }, res);
    return res;
  };

  it('sends the file itself and deletes the analysis, without storing or logging the report', async () => {
    const data = Buffer.from('%PDF contenido');
    const res = await call({ file: { name: 'Informe de Ana.pdf', mimetype: PDF, size: 14, data } });
    expect(res.code).toBe(200);
    expect(res.body.originalText).toBe('texto del informe medico');
    expect(posted[0].body).toBe(data);
    expect(axios.delete).toHaveBeenCalledTimes(1);
    expect(posted.filter((p) => !/documentintelligence|openai/.test(p.url))).toEqual([]);
    expect(logged.join('\n')).not.toContain('Ana');
  });

  it('does not leak error details', async () => {
    axios.post.and.rejectWith(Object.assign(new Error('fallo'), { config: { headers: { key: 'SECRETO' } } }));
    const res = await call({ file: { name: 'a.pdf', mimetype: PDF, size: 1, data: Buffer.from('a') } });
    expect(res.code).toBe(500);
    expect(JSON.stringify(res.body) + logged.join()).not.toContain('SECRETO');
  });

  it('reads txt directly and rejects several files or other types', async () => {
    const txt = { name: 'a.txt', mimetype: 'text/plain', size: 30, data: Buffer.from('un informe suficientemente largo') };
    expect((await call({ file: txt })).code).toBe(200);
    expect((await call({ file: [txt, txt] })).code).toBe(400);
    expect((await call({ other: txt })).code).toBe(400);
    expect((await call({ file: Object.assign({}, txt, { mimetype: 'image/png' }) })).code).toBe(400);
  });
});

describe('rate limit', () => {
  it('limits per ip, and in total when the header is forged', async () => {
    const app = express();
    app.post('/x', limitByIp(3, 60000), limitTotal(8, 60000), (req, res) => res.json({}));
    const server = http.createServer(app);
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const go = async (ip) => (await fetch(`http://127.0.0.1:${server.address().port}/x`, { method: 'POST', headers: { 'x-forwarded-for': ip } })).status;
    const same = [], forged = [];
    for (let i = 0; i < 5; i++) same.push(await go('1.1.1.1:50' + i));
    for (let i = 0; i < 8; i++) forged.push(await go('2.2.2.' + i));
    server.close();
    expect(same).toEqual([200, 200, 200, 429, 429]);
    expect(forged.filter((c) => c === 200).length).toBe(5);
  });
});
