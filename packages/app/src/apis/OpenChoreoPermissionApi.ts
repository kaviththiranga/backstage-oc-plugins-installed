import { Config } from '@backstage/config';
import {
  DiscoveryApi,
  IdentityApi,
  OAuthApi,
} from '@backstage/core-plugin-api';
import { AuthorizeResult } from '@backstage/plugin-permission-common';

const OPENCHOREO_TOKEN_HEADER = 'x-openchoreo-token';

export class OpenChoreoPermissionApi {
  private readonly enabled: boolean;
  private readonly authEnabled: boolean;
  private readonly discovery: DiscoveryApi;
  private readonly identityApi: IdentityApi;
  private readonly oauthApi: OAuthApi;

  constructor(options: {
    config: Config;
    discovery: DiscoveryApi;
    identity: IdentityApi;
    oauthApi: OAuthApi;
  }) {
    this.discovery = options.discovery;
    this.identityApi = options.identity;
    this.oauthApi = options.oauthApi;
    this.enabled =
      options.config.getOptionalBoolean('permission.enabled') ?? false;
    this.authEnabled =
      options.config.getOptionalBoolean('openchoreo.features.auth.enabled') ??
      true;
  }

  async authorize(request: {
    permission: { name: string };
    resourceRef?: string;
  }) {
    if (!this.enabled) return { result: AuthorizeResult.ALLOW };

    const permissionApiUrl = await this.discovery.getBaseUrl('permission');
    const { token: backstageToken } = await this.identityApi.getCredentials();

    let idpToken: string | undefined;
    if (this.authEnabled) {
      try {
        idpToken = await this.oauthApi.getAccessToken();
      } catch {
        // No IDP token — proceed with just the Backstage token.
      }
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (backstageToken) headers.Authorization = `Bearer ${backstageToken}`;
    if (idpToken) headers[OPENCHOREO_TOKEN_HEADER] = idpToken;

    const response = await fetch(`${permissionApiUrl}/authorize`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        items: [{ id: crypto.randomUUID(), ...request }],
      }),
    });

    if (!response.ok) {
      throw new Error(`Permission request failed: ${response.statusText}`);
    }

    const data = await response.json();
    return data.items[0];
  }
}
