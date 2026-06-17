import { prisma } from '../config/db.js';
import { ok, created, notFound, fail } from '../utils/response.js';
import { writeFile, unlink } from 'fs/promises';
import { join } from 'path';
import { randomUUID } from 'crypto';

const UPLOAD_DIR = process.env.UPLOAD_DIR || './uploads';

const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml']);
const MIME_TO_EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/svg+xml': 'svg' };

export async function upload(req, res) {
  if (!req.file) return ok(res, {}, 'No file provided');

  // Validate MIME type — never trust client-supplied extension
  if (!ALLOWED_MIME.has(req.file.mimetype)) {
    return fail(res, 400, 'INVALID_FILE', 'File type not allowed');
  }

  // Derive extension from MIME — prevents path traversal via filename
  const ext = MIME_TO_EXT[req.file.mimetype];
  const filename = `${randomUUID()}.${ext}`;
  const filepath = join(UPLOAD_DIR, filename);

  // Ensure resolved path stays within UPLOAD_DIR
  const resolved = join(UPLOAD_DIR, filename);
  if (!resolved.startsWith(join(UPLOAD_DIR))) {
    return fail(res, 400, 'INVALID_FILE', 'Invalid file path');
  }

  await writeFile(filepath, req.file.buffer);

  const asset = await prisma.uploadedAsset.create({
    data: {
      type: req.body.type || 'misc',
      eventId: req.body.eventId || null,
      filename,
      url: `/uploads/${filename}`,
      size: req.file.size,
      mimeType: req.file.mimetype,
      uploadedById: req.user.id,
    },
  });

  return created(res, { asset });
}

export async function remove(req, res) {
  const asset = await prisma.uploadedAsset.findUnique({ where: { id: req.params.id } });
  if (!asset) return notFound(res, 'Asset not found');

  try { await unlink(join(UPLOAD_DIR, asset.filename)); } catch { /* already gone */ }

  await prisma.uploadedAsset.delete({ where: { id: req.params.id } });
  return ok(res, {}, 'Asset deleted');
}
