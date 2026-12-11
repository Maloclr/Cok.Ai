
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const API_KEY = process.env.OPENAI_API_KEY;
const MODEL = 'gpt-6.2-sol';

const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }

  const pathname = new URL(
    req.url,
    'http://localhost'
  ).pathname;

  // Affichage du site
  if (req.method === 'GET' && !pathname.startsWith('/api/')) {
    const filePath = pathname === '/'
      ? path.join(__dirname, 'index.html')
      : path.resolve(__dirname, '.' + pathname);

    const root = path.resolve(__dirname);

    if (!filePath.startsWith(root + path.sep)) {
      res.writeHead(403, {
        'Content-Type': 'application/json; charset=utf-8'
      });
      return res.end(JSON.stringify({
        error: 'Accès interdit'
      }));
    }

    const types = {
      '.html': 'text/html; charset=utf-8',
      '.css': 'text/css; charset=utf-8',
      '.js': 'application/javascript; charset=utf-8',
      '.svg': 'image/svg+xml',
      '.json': 'application/json; charset=utf-8',
      '.webmanifest': 'application/manifest+json',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.ico': 'image/x-icon'
    };

    fs.readFile(filePath, (error, content) => {
      if (error) {
        res.writeHead(404, {
          'Content-Type': 'application/json; charset=utf-8'
        });
        return res.end(JSON.stringify({
          error: 'Fichier introuvable'
        }));
      }

      const extension = path.extname(filePath);

      res.writeHead(200, {
        'Content-Type':
          types[extension] || 'application/octet-stream'
      });

      res.end(content);
    });

    return;
  }

  // API de discussion
  if (pathname === '/api/chat' && req.method === 'POST') {
    res.setHeader(
      'Content-Type',
      'application/json; charset=utf-8'
    );

    let body = '';

    req.on('data', chunk => {
      body += chunk;

      if (body.length > 100000) {
        res.writeHead(413);
        res.end(JSON.stringify({
          error: 'Message trop volumineux.'
        }));
        req.destroy();
      }
    });

    req.on('end', async () => {
      try {
        const data = JSON.parse(body);
        const message = String(data.message || '').trim();

        if (!message) {
          res.writeHead(400);
          return res.end(JSON.stringify({
            error: 'Écris un message avant de l’envoyer.'
          }));
        }

        if (!API_KEY) {
          res.writeHead(500);
          return res.end(JSON.stringify({
            error: 'La clé OpenAI manque dans Render.'
          }));
        }

        const history = Array.isArray(data.history)
          ? data.history.slice(-12)
          : [];

        const input = history
          .filter(item =>
            item &&
            (item.role === 'user' || item.role === 'assistant')
          )
          .map(item => ({
            role: item.role,
            content: String(
              item.content || item.text || ''
            ).slice(0, 4000)
          }))
          .filter(item => item.content.trim() !== '');

        // Ajouter le message actuel
        input.push({
          role: 'user',
          content: message
        });

        const response = await fetch(
          'https://api.openai.com/v1/responses',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${API_KEY}`
            },
            body: JSON.stringify({
              model: MODEL,
              instructions:
                'Tu es Cok.Ai, un assistant utile, clair, bienveillant et francophone. Tu expliques simplement et tu adaptes tes réponses à la question.',
              input: input,
              max_output_tokens: 700
            })
          }
        );

        const result = await response.json();

        if (!response.ok) {
          console.error(
            'Erreur OpenAI :',
            response.status,
            JSON.stringify(result)
          );

          res.writeHead(502);
          return res.end(JSON.stringify({
            error: 'OpenAI n’a pas pu répondre. Vérifie la configuration et les quotas.'
          }));
        }

        // Récupérer le texte de la réponse
        const answer = (result.output || [])
          .filter(item => item.type === 'message')
          .flatMap(item => item.content || [])
          .filter(item => item.type === 'output_text')
          .map(item => item.text)
          .join('\n');

        if (!answer) {
          console.error(
            'Réponse OpenAI sans texte :',
            JSON.stringify(result)
          );

          throw new Error('Réponse OpenAI vide.');
        }

        res.writeHead(200);
        res.end(JSON.stringify({
          text: answer
        }));

      } catch (error) {
        console.error(
          'Erreur serveur :',
          error.message
        );

        if (!res.headersSent) {
          res.writeHead(500);
          res.end(JSON.stringify({
            error: 'Une erreur est survenue pendant la réponse de Cok.Ai.'
          }));
        }
      }
    });

    return;
  }

  res.writeHead(404, {
    'Content-Type': 'application/json; charset=utf-8'
  });

  res.end(JSON.stringify({
    error: 'Page introuvable'
  }));
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Cok AI est lancé sur le port ${PORT}`);
});

