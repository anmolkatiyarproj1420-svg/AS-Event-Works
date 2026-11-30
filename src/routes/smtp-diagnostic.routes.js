import { isIP } from 'node:net';
import { Router } from 'express';
import { verifySmtpConnection } from '../services/email.service.js';

function isLoopbackAddress(address) {
  if (typeof address !== 'string') return false;
  if (address === '::1') return true;

  const normalizedAddress = address.startsWith('::ffff:')
    ? address.slice('::ffff:'.length)
    : address;
  return isIP(normalizedAddress) === 4 && normalizedAddress.startsWith('127.');
}

export function createSmtpDiagnosticRouter({
  verify = verifySmtpConnection,
  enabled = process.env.NODE_ENV !== 'production'
} = {}) {
  const router = Router();
  if (!enabled) return router;

  router.get('/', async (request, response) => {
    if (!isLoopbackAddress(request.ip)) {
      response.sendStatus(404);
      return;
    }
    response.json(await verify());
  });

  return router;
}
