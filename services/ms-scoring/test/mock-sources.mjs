import { createServer } from 'node:http';

const profiles = {
  '6012345': { buro: .92, serviciosPublicos: .89, billeteras: .83, ecommerce: .79, recargas: .86 },
  '7045678': { buro: .5, serviciosPublicos: .76, billeteras: .71, ecommerce: .43, recargas: .68 },
  '8098765': { buro: .12, serviciosPublicos: .18, billeteras: .25, ecommerce: .2, recargas: .24 },
};
let failBureau = false;
let delay = 0;

createServer(async (req, res) => {
  if (req.method === 'PUT' && req.url?.startsWith('/fixture/')) {
    const query = new URL(req.url, 'http://localhost').searchParams;
    failBureau = query.get('fail') === '1';
    delay = Math.min(15_000, Math.max(0, Number(query.get('ms')) || 0));
    res.writeHead(204).end();
    return;
  }
  if (req.method === 'POST' && req.url === '/buro/soap') {
    let body = '';
    for await (const chunk of req) body += chunk;
    const ci = /<ci>([^<]+)<\/ci>/.exec(body)?.[1];
    const profile = ci && profiles[ci];
    if (failBureau) {
      res.writeHead(503).end();
      return;
    }
    if (delay) await new Promise(resolve => setTimeout(resolve, delay));
    res.writeHead(200, { 'Content-Type': 'text/xml' }).end(
      '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body>' +
      '<ConsultarBuroResponse><calidad>' + (profile?.buro ?? .5) + '</calidad></ConsultarBuroResponse>' +
      '</soap:Body></soap:Envelope>',
    );
    return;
  }
  if (req.method === 'GET' && req.url?.startsWith('/fuentes/')) {
    const p = profiles[req.url.slice('/fuentes/'.length)];
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(
      p ?? { serviciosPublicos: .7, billeteras: .65, ecommerce: .55, recargas: .6 },
    ));
    return;
  }
  res.writeHead(404).end();
}).listen(58210, '127.0.0.1');
