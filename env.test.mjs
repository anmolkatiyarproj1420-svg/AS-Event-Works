import assert from 'node:assert/strict';
import test from 'node:test';
import { getEnquiryQueueEncryptionKey } from './src/config/env.js';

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
