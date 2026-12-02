'use strict';

const { randomUUID } = require('node:crypto');

const extensions = new Map([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['video/mp4', 'mp4'],
  ['video/webm', 'webm']
]);
const expiresIn = 300;
let client;

function createUploadTicket(contentType) {
  const { CHUSE_OBS_ENABLED, OBS_ENDPOINT, OBS_BUCKET, OBS_ACCESS_KEY_ID,
    OBS_SECRET_ACCESS_KEY, OBS_SECURITY_TOKEN } = process.env;
  if (CHUSE_OBS_ENABLED !== '1' || !OBS_ENDPOINT || !OBS_BUCKET ||
      !OBS_ACCESS_KEY_ID || !OBS_SECRET_ACCESS_KEY) return null;

  if (!client) {
    const endpoint = new URL(OBS_ENDPOINT);
    if (endpoint.protocol !== 'https:') throw new Error('OBS requires HTTPS');
    const ObsClient = require('esdk-obs-nodejs');
    client = new ObsClient({
      server: endpoint.origin,
      access_key_id: OBS_ACCESS_KEY_ID,
      secret_access_key: OBS_SECRET_ACCESS_KEY,
      security_token: OBS_SECURITY_TOKEN
    });
  }
  const objectKey = 'ai-media/' + randomUUID() + '.' + extensions.get(contentType);
  const signed = client.createSignedUrlSync({
    Bucket: OBS_BUCKET,
    Key: objectKey,
    Method: 'PUT',
    Expires: expiresIn,
    Headers: { 'Content-Type': contentType }
  });
  if (!signed.SignedUrl) throw new Error('Missing OBS upload URL');
  return {
    objectKey, method: 'PUT', expiresIn, uploadUrl: signed.SignedUrl,
    headers: { 'Content-Type': contentType }
  };
}

module.exports = { createUploadTicket, supportsMediaType: type => extensions.has(type) };
