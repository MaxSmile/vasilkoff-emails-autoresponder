import crypto from 'node:crypto';
import http from 'node:http';
import { spawnSync } from 'node:child_process';
import { google } from 'googleapis';

const main = async (): Promise<void> => {
  const clientId = process.env.GMAIL_CLIENT_ID;
  const clientSecret = process.env.GMAIL_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error('Set GMAIL_CLIENT_ID and GMAIL_CLIENT_SECRET');
  }

  const redirectUri = 'http://127.0.0.1:8089/oauth2callback';
  const oauth2Client = new google.auth.OAuth2(clientId, clientSecret, redirectUri);

  const state = crypto.randomBytes(16).toString('hex');
  const verifier = crypto.randomBytes(64).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');

  const authUrl = oauth2Client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: ['https://www.googleapis.com/auth/gmail.modify'],
    state,
    code_challenge_method: 'S256' as never,
    code_challenge: challenge,
  });

  console.log('Open this URL in your browser:\n');
  console.log(authUrl);
  console.log('\nWaiting for callback on http://127.0.0.1:8089/oauth2callback ...');

  await new Promise<void>((resolvePromise, rejectPromise) => {
    const server = http.createServer(async (req, res) => {
      try {
        const url = new URL(req.url ?? '', redirectUri);
        if (url.pathname !== '/oauth2callback') {
          res.statusCode = 404;
          res.end('Not found');
          return;
        }

        const returnedState = url.searchParams.get('state');
        const code = url.searchParams.get('code');
        if (!code || !returnedState || returnedState !== state) {
          throw new Error('state or code mismatch');
        }

        const token = await oauth2Client.getToken({
          code,
          codeVerifier: verifier,
          redirect_uri: redirectUri,
        });

        const refreshToken = token.tokens.refresh_token;
        if (!refreshToken) {
          throw new Error('No refresh token returned. Re-run and ensure consent prompt appears.');
        }

        res.end('Authorization complete. You can close this tab.');
        const project = process.env.GCP_PROJECT_ID ?? 'vasilkoff-emails-autoresponder';
        const stored = spawnSync(
          'gcloud',
          [
            'secrets',
            'versions',
            'add',
            'GMAIL_REFRESH_TOKEN',
            '--project',
            project,
            '--data-file=-',
          ],
          { input: refreshToken, encoding: 'utf8' },
        );
        if (stored.status !== 0) {
          throw new Error(
            'Refresh token was obtained but could not be stored. It has not been printed.',
          );
        }
        console.log(
          '\nRefresh token stored as a new Secret Manager version; no token was printed.',
        );
        server.close(() => resolvePromise());
      } catch (error) {
        res.statusCode = 500;
        res.end('Authorization failed. Check terminal.');
        server.close(() => rejectPromise(error));
      }
    });

    server.listen(8089, '127.0.0.1');
  });
};

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
