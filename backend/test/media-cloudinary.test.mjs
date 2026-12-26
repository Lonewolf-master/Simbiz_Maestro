// Cloudinary pipeline (DEC-0037) without network access: the provider runs
// against a stubbed fetch, and the controller against a fake provider and
// repository. The real account was checked by hand; these pin the contract.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test, { afterEach } from 'node:test'
import { createCloudinaryProvider } from '../dist/modules/media/index.js'
import { createMediaController } from '../dist/modules/media/media.controller.js'

const CREDENTIALS = { cloudName: 'demo-cloud', apiKey: 'key-123', apiSecret: 'secret-xyz' }
const realFetch = globalThis.fetch

afterEach(() => {
  globalThis.fetch = realFetch
})

function expectedSignature(params) {
  const payload = Object.keys(params).sort().map((key) => `${key}=${params[key]}`).join('&') + CREDENTIALS.apiSecret
  return createHash('sha1').update(payload, 'utf8').digest('hex')
}

function stubFetch(status, body) {
  const calls = []
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init })
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
  }
  return calls
}

test('upload ticket signs allowed_formats with public_id and timestamp, never exposing the secret', async () => {
  const provider = createCloudinaryProvider(CREDENTIALS)
  const ticket = await provider.createUploadTicket({ kind: 'video', filename: 'a.mp4', contentType: 'video/mp4', bytes: 10 }, 900)
  assert.equal(ticket.uploadUrl, 'https://api.cloudinary.com/v1_1/demo-cloud/video/upload')
  assert.ok(ticket.publicId.startsWith('simbiz/'))
  assert.equal(ticket.params.allowed_formats, 'mp4,webm,mov')
  const { allowed_formats, public_id, timestamp, signature } = ticket.params
  assert.equal(signature, expectedSignature({ allowed_formats, public_id, timestamp }))
  assert.equal(JSON.stringify(ticket).includes(CREDENTIALS.apiSecret), false)

  const image = await provider.createUploadTicket({ kind: 'image', filename: 'a.png', contentType: 'image/png', bytes: 10 }, 900)
  assert.equal(image.params.allowed_formats, 'jpg,jpeg,png,webp,gif')
})

test('verifyAsset uses the signed explicit call and reads the measured video duration', async () => {
  const calls = stubFetch(200, {
    public_id: 'simbiz/abc',
    secure_url: 'https://res.cloudinary.com/demo-cloud/video/upload/v1/simbiz/abc.mp4',
    url: 'http://res.cloudinary.com/demo-cloud/video/upload/v1/simbiz/abc.mp4',
    width: 720,
    height: 1280,
    bytes: 123456,
    duration: 12.345,
    format: 'mp4',
  })
  const provider = createCloudinaryProvider(CREDENTIALS)
  const asset = await provider.verifyAsset('simbiz/abc', 'video')

  assert.equal(calls.length, 1)
  assert.equal(calls[0].url, 'https://api.cloudinary.com/v1_1/demo-cloud/video/explicit')
  assert.equal(calls[0].init.method, 'POST')
  const sent = Object.fromEntries(new URLSearchParams(calls[0].init.body))
  assert.equal(sent.type, 'upload')
  assert.equal(sent.media_metadata, 'true')
  assert.equal(sent.api_key, CREDENTIALS.apiKey)
  assert.equal(sent.api_secret, undefined)
  const signed = { ...sent }
  delete signed.api_key
  delete signed.signature
  assert.equal(sent.signature, expectedSignature(signed))

  assert.equal(asset.durationSec, 12.345)
  assert.equal(asset.widthPx, 720)
  assert.equal(asset.format, 'mp4')
  assert.equal(asset.secureUrl.startsWith('https://res.cloudinary.com/'), true)
})

test('verifyAsset asks for media metadata only for video', async () => {
  const calls = stubFetch(200, { public_id: 'simbiz/img', secure_url: 'https://x/y.png', format: 'png' })
  await createCloudinaryProvider(CREDENTIALS).verifyAsset('simbiz/img', 'image')
  assert.ok(calls[0].url.endsWith('/image/explicit'))
  assert.equal(new URLSearchParams(calls[0].init.body).get('media_metadata'), null)
})

test('verifyAsset returns null for a missing asset and throws on provider errors', async () => {
  stubFetch(404, { error: { message: 'Resource not found' } })
  assert.equal(await createCloudinaryProvider(CREDENTIALS).verifyAsset('simbiz/missing', 'image'), null)

  stubFetch(500, { error: { message: 'boom' } })
  await assert.rejects(() => createCloudinaryProvider(CREDENTIALS).verifyAsset('simbiz/x', 'image'), /status 500/)
})

// ---------------------------------------------------------------------------
// Controller: 30-second video limit on the provider's measurement
// ---------------------------------------------------------------------------

function fakeProvider({ durationSec, name = 'cloudinary' }) {
  const destroyed = []
  return {
    destroyed,
    provider: {
      name,
      publicIdPrefix: name === 'cloudinary' ? 'simbiz/' : 'mock/',
      async createUploadTicket() { throw new Error('not used') },
      async verifyAsset(publicId, kind) {
        return { publicId, kind, secureUrl: `https://res.cloudinary.com/x/${publicId}`, url: null, widthPx: 720, heightPx: 1280, bytes: 1000, durationSec, format: 'mp4' }
      },
      async destroyAsset(publicId, kind) { destroyed.push({ publicId, kind }) },
    },
  }
}

function fakeRepository() {
  const created = []
  return {
    created,
    async storeBelongsToUser() { return true },
    async createMediaAsset(input) {
      created.push(input)
      return {
        id: '00000000-0000-4000-8000-000000000001', provider: input.provider, provider_public_id: input.providerPublicId,
        url: input.url, secure_url: input.secureUrl, owner_user_id: input.ownerUserId, store_id: input.storeId,
        kind: input.kind, mime_type: input.mimeType, width_px: input.widthPx, height_px: input.heightPx,
        file_size_bytes: input.fileSizeBytes, status: input.status, rights_attested: true, rights_attested_at: new Date(), moderation_reason: null,
        created_at: new Date(), updated_at: new Date(), deleted_at: null,
      }
    },
    async insertAudit() {},
  }
}

function controllerWith(durationSec, options = {}) {
  const { provider, destroyed } = fakeProvider({ durationSec, ...options })
  const repository = fakeRepository()
  const controller = createMediaController({ repository, provider, maxUploadBytes: 10 * 1024 * 1024, uploadTtlSeconds: 900, maxVideoSeconds: 30, autoApprove: true })
  return { controller, destroyed, repository }
}

async function confirm(controller, body) {
  const request = { auth: { userId: 'user-1', permissions: [] }, body, requestId: 'req-1', params: {}, query: {} }
  const response = {
    statusCode: 0,
    payload: null,
    status(code) { this.statusCode = code; return this },
    json(payload) { this.payload = payload; return this },
  }
  await controller.confirmUpload(request, response)
  return response
}

test('confirm rejects a video longer than 30 s and removes it from the provider', async () => {
  const { controller, destroyed, repository } = controllerWith(32.924)
  const response = await confirm(controller, { public_id: 'simbiz/long', kind: 'video' })
  assert.equal(response.statusCode, 400)
  assert.equal(response.payload.error.code, 'VIDEO_TOO_LONG')
  assert.match(response.payload.error.message, /at most 30 seconds.*32\.9 seconds/)
  assert.deepEqual(destroyed, [{ publicId: 'simbiz/long', kind: 'video' }])
  assert.equal(repository.created.length, 0)
})

test('confirm accepts a video within the half-second tolerance and stores its exact length', async () => {
  const { controller, destroyed, repository } = controllerWith(30.4)
  const response = await confirm(controller, { public_id: 'simbiz/ok', kind: 'video' })
  assert.equal(response.statusCode, 201, JSON.stringify(response.payload))
  assert.equal(destroyed.length, 0)
  assert.equal(repository.created[0].durationSec, 30.4)
  assert.equal(repository.created[0].status, 'approved')
})

test('confirm rejects a Cloudinary video whose length cannot be read', async () => {
  const { controller, destroyed } = controllerWith(null)
  const response = await confirm(controller, { public_id: 'simbiz/odd', kind: 'video' })
  assert.equal(response.statusCode, 400)
  assert.equal(response.payload.error.code, 'VIDEO_DURATION_UNKNOWN')
  assert.equal(destroyed.length, 1)
})

test('confirm refuses public ids outside the API folder', async () => {
  const { controller, repository } = controllerWith(5)
  const response = await confirm(controller, { public_id: 'someone-else/asset', kind: 'video' })
  assert.equal(response.statusCode, 404)
  assert.equal(response.payload.error.code, 'UPLOAD_NOT_FOUND')
  assert.equal(repository.created.length, 0)
})
