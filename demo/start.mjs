/**
 * One command to try the panel with demo data:   npm run demo
 * Starts the demo API (port 8788) and the Next.js dev server on port 5180
 * pointed at it. Nothing here talks to a real system.
 */
import { spawn } from 'node:child_process';
import { createDemoServer, DEMO_PASSWORD } from './server.mjs';

const port = Number(process.env.DEMO_PORT || 8788);
createDemoServer().server.listen(port, () => {
  console.log(`\n  Demo API  http://localhost:${port}/api`);
  console.log(`  Password for every demo user: ${DEMO_PASSWORD}`);
  console.log('    admin@vd.demo     Super Admin (everything)');
  console.log('    billing@vd.demo   Billing Manager (invoices & payments)');
  console.log('    support@vd.demo   Support (companies, subscriptions, licences)');
  console.log('    viewer@vd.demo    Viewer (read only)');
  console.log('\n  Starting the panel on http://localhost:5180 …\n');
  const next = spawn('npx', ['next', 'dev', '-p', '5180'], {
    stdio: 'inherit', shell: true,
    env: { ...process.env, NEXT_PUBLIC_API_URL: `http://localhost:${port}/api` },
  });
  const stop = () => { next.kill(); process.exit(0); };
  process.on('SIGINT', stop); process.on('SIGTERM', stop);
  next.on('exit', () => process.exit(0));
});
