const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const API_KEY = process.env.GEMINI_API_KEY;
const MODEL = 'gemini-3.5-flash-lite';

const server = http.createServer((req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }

  if (req.method === 'GET' && !req.url.startsWith('/api/')) {
  const pathname = new URL(req.url, 'http://localhost').pathname;

  const filePath = pathname === '/'
    ? path.join(__dirname, 'index.html')
    : path.resolve(__dirname, '.' + pathname);

  const root = path.resolve(__dirname);

  if (!filePath.startsWith(root + path.sep)) {
    res.writeHead(403);
    return res.end(JSON.stringify({ error: 'Accès interdit' }));
  }

  const types = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.json': 'application/json; charset=utf-8',
    '.webmanifest': 'application/manifest+json',
    '.png': 'image/png',
    '.ico': 'image/x-icon'
  };

  fs.readFile(filePath, (error, content) => {
    if (error) {
      res.writeHead(404);
      return res.end(JSON.stringify({ error: 'Fichier introuvable' }));
    }

    const extension = path.extname(filePath);
    res.writeHead(200, {
      'Content-Type': types[extension] || 'application/octet-stream'
    });
    res.end(content);
  });

  return;
}

  if (req.url === '/api/chat' && req.method === 'POST') {
    let body = '';

    req.on('data', chunk => {
      body += chunk;
      if (body.length > 100000) {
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
            error: 'La clé Gemini manque dans la configuration du serveur.'
          }));
        }

        const history = Array.isArray(data.history)
          ? data.history.slice(-12)
          : [];

        const conversation = history.map(item => {
          const role = item.role === 'assistant' ? 'Cok.Ai' : 'Utilisateur';
          return role + ': ' + String(item.content || '').slice(0, 4000);
        }).join('\n\n');

        const response = await fetch(
          'https://generativelanguage.googleapis.com/v1beta/interactions',
          {
            method: 'POST',
           headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': API_KEY,
              'Api-Revision': '2026-05-20'
            },
            body: JSON.stringify({
              model: MODEL,
              system_instruction:
                'Tu es Cok.Ai, un assistant utile, clair, bienveillant et francophone. Tu expliques simplement et tu adaptes tes réponses à la question.',
              input: conversation || message,
              generation_config: {
                max_output_tokens: 700
              }
            })
          }
        );

        const result = await response.json();

        if (!response.ok) {
          console.error('Erreur Gemini :', response.status, JSON.stringify(result));
          res.writeHead(502);
          return res.end(JSON.stringify({
            error: 'Gemini n’a pas pu répondre. Vérifie les quotas et la configuration.'
          }));
        }

        const answer = result.output_text;

        if (!answer) {
          throw new Error('Réponse Gemini vide.');
        }

        res.writeHead(200);
        res.end(JSON.stringify({ text: answer }));

      } catch (error) {
        console.error('Erreur serveur :', error.message);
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

  res.writeHead(404);
  res.end(JSON.stringify({ error: 'Page introuvable' }));
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Cok AI est lancé sur le port ${PORT}`);
});
