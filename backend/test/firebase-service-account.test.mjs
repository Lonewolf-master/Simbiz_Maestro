import assert from 'node:assert/strict'
import test from 'node:test'
import { parseServiceAccountJson } from '../dist/platform/firebase/google-verifier.js'

test('parses a Firebase service account from secret JSON without changing its private key', () => {
  const account = {
    type: 'service_account',
    project_id: 'simbiz-test-project',
    client_email: 'test@simbiz-test-project.iam.gserviceaccount.com',
    private_key: '-----BEGIN PRIVATE KEY-----\\nexample\\n-----END PRIVATE KEY-----\\n',
  }

  assert.deepEqual(parseServiceAccountJson(JSON.stringify(account)), {
    project_id: account.project_id,
    client_email: account.client_email,
    private_key: account.private_key,
  })
})

test('rejects malformed or non-service-account JSON without echoing the supplied value', () => {
  assert.throws(
    () => parseServiceAccountJson('not-json'),
    { message: 'FIREBASE_SERVICE_ACCOUNT_JSON must contain valid JSON.' },
  )
  assert.throws(
    () => parseServiceAccountJson(JSON.stringify({ type: 'user', private_key: 'secret-value' })),
    { message: 'FIREBASE_SERVICE_ACCOUNT_JSON must be a Firebase service-account key (type "service_account").' },
  )
})
