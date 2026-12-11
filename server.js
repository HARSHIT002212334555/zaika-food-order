import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDatabase } from './src/db.js';
import { createAppHandler } from './src/router.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createServerInstance({ dbPath } = {}) {
  const resolvedDbPath = dbPath ?? path.join(__dirname, 'data', 'zaika.sqlite');
  const publicDir = path.join(__dirname, 'src', 'public');
  const db = createDatabase(resolvedDbPath);
  const handler = createAppHandler({ db, publicDir });
  const server = http.createServer(handler);

  return { server, db };
}

function getLanAddress() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        return net.address;
      }
    }
  }
  return null;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || '0.0.0.0';
  const { server, db } = createServerInstance();

  server.listen(port, host, () => {
    const lanIp = getLanAddress();
    console.log(`\n🍽️  Zaika Express Food Ordering App running!`);
    console.log(`   Local:   http://localhost:${port}`);
    if (lanIp) {
      console.log(`   Mobile:  http://${lanIp}:${port}  (open on phone over same Wi-Fi)`);
    }
    console.log('');
  });

  const shutdown = () => {
    server.close(() => {
      db.close();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
