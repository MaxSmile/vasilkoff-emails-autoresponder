import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https';
import type { FirestoreStateRepository } from '../adapters/firestoreStateRepository';

export const assertAuthenticated = <T>(request: CallableRequest<T>): string => {
  const uid = request.auth?.uid;
  if (!uid) {
    throw new HttpsError('unauthenticated', 'Authentication required');
  }
  return uid;
};

export const assertAdmin = async <T>(
  request: CallableRequest<T>,
  state: FirestoreStateRepository,
): Promise<string> => {
  const uid = assertAuthenticated(request);
  const allowed = await state.isAdmin(uid);
  if (!allowed) {
    throw new HttpsError('permission-denied', 'Admin authorization required');
  }
  return uid;
};
