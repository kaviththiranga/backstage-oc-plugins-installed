import {
  ConfigApi,
  FetchApi,
  IdentityApi,
  OAuthApi,
} from '@backstage/core-plugin-api';

const OPENCHOREO_TOKEN_HEADER = 'x-openchoreo-token';
const DIRECT_MODE_HEADER = 'x-openchoreo-direct';

export class OpenChoreoFetchApi implements FetchApi {
  private readonly authEnabled: boolean;

  constructor(
    private readonly identityApi: IdentityApi,
    private readonly oauthApi: OAuthApi,
    configApi: ConfigApi,
  ) {
    this.authEnabled =
      configApi.getOptionalBoolean('openchoreo.features.auth.enabled') ?? true;
    this.fetch = this.fetch.bind(this);
  }

  async fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    const headers = new Headers(init?.headers);

    const isDirect = headers.has(DIRECT_MODE_HEADER);
    if (isDirect) headers.delete(DIRECT_MODE_HEADER);

    if (isDirect) {
      if (this.authEnabled) {
        try {
          const idpToken = await this.oauthApi.getAccessToken();
          if (idpToken) headers.set('Authorization', `Bearer ${idpToken}`);
        } catch {
          // No IDP token — proceed unauthenticated.
        }
      }
    } else {
      const { token: backstageToken } = await this.identityApi.getCredentials();
      if (backstageToken)
        headers.set('Authorization', `Bearer ${backstageToken}`);

      if (this.authEnabled) {
        try {
          const idpToken = await this.oauthApi.getAccessToken();
          if (idpToken) headers.set(OPENCHOREO_TOKEN_HEADER, idpToken);
        } catch {
          // No IDP token available — proceed with just the Backstage token.
        }
      }
    }

    return fetch(input, { ...init, headers });
  }
}
