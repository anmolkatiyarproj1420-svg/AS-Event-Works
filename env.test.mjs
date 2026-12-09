import assert from 'node:assert/strict';
import test from 'node:test';
import { getEnquiryQueueEncryptionKey, getServerConfig } from './src/config/env.js';

test('server config uses the hosting port and binds production to all interfaces', () => {
  assert.deepEqual(getServerConfig({
    NODE_ENV: 'production',
    PORT: '3000',
    HOST: '127.0.0.1',
    FRONTEND_ORIGIN: 'https://as-event-works.getvoroa.com'
  }), {
    host: '0.0.0.0',
    port: 3000,
    frontendOrigin: 'https://as-event-works.getvoroa.com'
  });
});

test('server config defaults to a public bind while allowing a local development host', () => {
  assert.deepEqual(getServerConfig({}), {
    host: '127.0.0.1',
    port: 5000,
    frontendOrigin: 'http://localhost:5500'
  });
  assert.equal(getServerConfig({ HOST: '127.0.0.1' }).host, '127.0.0.1');
});

test('server config rejects an invalid hosting port', () => {
  assert.throws(() => getServerConfig({ PORT: 'not-a-port' }), {
    message: 'PORT must be an integer between 1 and 65535.'
  });
});

test('enquiry queue encryption key is missing when the variable is absent', () => {
  assert.equal(getEnquiryQueueEncryptionKey({}), null);
});

test('enquiry queue encryption key accepts a 64-character hexadecimal key', () => {
  const expectedKey = Buffer.alloc(32, 0x5a);
  const configured = { ENQUIRY_QUEUE_ENCRYPTION_KEY: expectedKey.toString('hex') };

  assert.deepEqual(getEnquiryQueueEncryptionKey(configured), expectedKey);
});

test('enquiry queue encryption key rejects invalid hexadecimal input', () => {
  const configured = { ENQUIRY_QUEUE_ENCRYPTION_KEY: 'g'.repeat(64) };

  assert.equal(getEnquiryQueueEncryptionKey(configured), null);
});

test('enquiry queue encryption key continues to accept canonical base64 keys', () => {
  const expectedKey = Buffer.alloc(32, 0x5a);
  const configured = { ENQUIRY_QUEUE_ENCRYPTION_KEY: expectedKey.toString('base64') };

  assert.deepEqual(getEnquiryQueueEncryptionKey(configured), expectedKey);
});
