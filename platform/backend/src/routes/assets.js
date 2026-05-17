import { Router } from 'express';
import { authenticate, isAdmin } from '../middleware/auth.js';
import { validateUuidParams } from '../middleware/validate.js';
import multer from 'multer';
import * as ctrl from '../controllers/assets.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml'];
    cb(null, allowed.includes(file.mimetype));
  },
});

const router = Router();

router.post('/upload', authenticate, isAdmin, upload.single('file'), ctrl.upload);
router.delete('/:id', authenticate, isAdmin, validateUuidParams('id'), ctrl.remove);

export default router;
