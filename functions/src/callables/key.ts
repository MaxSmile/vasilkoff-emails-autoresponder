import { z } from 'zod';
import { container } from '../app/container';
import { assertAdmin } from '../util/auth';
import { callable } from './helpers';

export const adminKeyTest = callable(
  z.object({ candidate: z.string().trim().min(1).max(8192) }),
  async (request) => {
    const uid = await assertAdmin(request, container.state);
    return container.adminService.testGeminiKey(request.data.candidate, uid);
  },
);

export const adminKeyRotate = callable(
  z.object({ candidate: z.string().trim().min(1).max(8192) }),
  async (request) => {
    const uid = await assertAdmin(request, container.state);
    return container.adminService.rotateGeminiKey(request.data.candidate, uid);
  },
);

export const adminKeyRemove = callable(
  z.object({ confirm: z.literal('REMOVE') }),
  async (request) => {
    const uid = await assertAdmin(request, container.state);
    await container.adminService.removeGeminiKeys(uid);
    return { ok: true };
  },
);
