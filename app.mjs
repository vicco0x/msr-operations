import { createServer } from 'http';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

// Serve static files from entra-vercel/build (Next.js) or entra-vercel/ (static)
function serveStaticFile(req, res, path) {
  const filePath = join(__dirname, 'entra-vercel', path);
  const ext = path.split('.').pop().toLowerCase();
  
  const mimeTypes = {
    'js': 'application/javascript',
    'css': 'text/css',
    'html': 'text/html',
    'json': 'application/json',
    'png': 'image/png',
    'jpg': 'image/jpeg',
    'gif': 'image/gif'
  };
  
  const contentType = mimeTypes[ext] || 'application/octet-stream';
  
  const fs = await import('fs');
  fs.readFile(filePath, (err, data) => {
    if (err) {
      if (err.code === 'ENOENT') {
        res.writeHead(404);
        res.end('Not Found');
      } else {
        res.writeHead(500);
        res.end('Server Error');
      }
    } else {
      res.writeHead(200, { 'Content-Type': contentType });
      res.end(data);
    }
  });
}

// Serve API routes
function handleApiRoute(req, res) {
  const path = new URL(req.url, `http://${req.headers.host}`).pathname;
  
  if (path.startsWith('/api/')) {
    // Forward to the API subdirectory
    const apiUrl = path.replace('/api', '/api/' + path.substring('/api/'.length));
    serveStaticFile(req, res, 'api' + apiUrl);
  } else {
    // Default: serve from entra-vercel/
    serveStaticFile(req, res, 'index.html');
  }
}

const server = createServer(handleApiRoute);

const port = process.env.PORT || 3000;
server.listen(port, () => {
  console.log(`Server running on port ${port}`);
});
