import { HttpsError, onCall, type CallableRequest } from 'firebase-functions/v2/https';
import { z } from 'zod';
import { APP_REGION } from '../config';

export const callable = <I, O>(
  schema: z.ZodType<I>,
  handler: (request: CallableRequest<I>) => Promise<O>,
) =>
  onCall({ region: APP_REGION }, async (request) => {
    try {
      const parsed = schema.parse(request.data);
      return await handler({ ...request, data: parsed });
    } catch (error) {
      if (error instanceof HttpsError) {
        throw error;
      }
      if (error instanceof z.ZodError) {
        throw new HttpsError('invalid-argument', 'Invalid request payload');
      }
      throw new HttpsError('internal', 'Request failed');
    }
  });
