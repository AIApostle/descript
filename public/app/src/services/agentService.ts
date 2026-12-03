import { api } from './api';
import type {
  Agent,
  AgentCreateDTO,
  AgentStatus,
  AgentUpdateDTO,
  ApiKey,
  ApiKeyCreateResponse,
  AuditEvent,
  AuthenticationRequest,
  AuthenticationVerifyResult,
  Bytecript,
  BytecriptVerifyResult,
  ByteNetwork,
  Credential,
  HealthStatus,
  IssuerInfo,
  Platform,
  PlatformAuthenticationActivity,
  PlatformCreateDTO,
  PlatformCreateResponse,
  PlatformCredential,
  ResidenceAvailability,
} from '../types/agent';

export const healthService = {
  check(): Promise<HealthStatus> {
    return api.get<HealthStatus>('/health', { skipAuth: true });
  },
};

export const networkService = {
  list(): Promise<ByteNetwork[]> {
    return api.get<ByteNetwork[]>('/networks', { skipAuth: true });
  },
  get(slug: string): Promise<ByteNetwork> {
    return api.get<ByteNetwork>(`/networks/${slug}`, { skipAuth: true });
  },
  checkResidence(networkSlug: string, residence: string): Promise<ResidenceAvailability> {
    const query = new URLSearchParams({ name: residence });
    return api.get<ResidenceAvailability>(
      `/networks/${encodeURIComponent(networkSlug)}/residences/availability?${query}`,
      { skipAuth: true }
    );
  },
};

export const agentService = {
  list(params?: { status?: string; byteNetwork?: string; search?: string }): Promise<Agent[]> {
    const query = new URLSearchParams();
    if (params?.status) query.set('status', params.status);
    if (params?.byteNetwork) query.set('byteNetwork', params.byteNetwork);
    if (params?.search) query.set('search', params.search);
    const qs = query.toString();
    return api.get<Agent[]>(`/agents${qs ? `?${qs}` : ''}`);
  },

  get(agentId: string): Promise<Agent> {
    return api.get<Agent>(`/agents/${agentId}`);
  },

  getPublic(agentId: string): Promise<Agent> {
    return api.get<Agent>(`/public/agents/${agentId}`, { skipAuth: true });
  },

  create(payload: AgentCreateDTO): Promise<Agent> {
    return api.post<Agent>('/agents', payload);
  },

  bulkCreate(agents: AgentCreateDTO[]): Promise<Agent[]> {
    return api.post<Agent[]>('/agents/bulk', { agents });
  },

  update(agentId: string, payload: AgentUpdateDTO): Promise<Agent> {
    return api.patch<Agent>(`/agents/${agentId}`, payload);
  },

  setStatus(agentId: string, status: AgentStatus, reason?: string): Promise<Agent> {
    return api.patch<Agent>(`/agents/${agentId}/status`, { status, reason });
  },

  delete(agentId: string): Promise<void> {
    return api.delete<void>(`/agents/${agentId}`);
  },

  getBytecript(agentId: string): Promise<Bytecript> {
    return api.get<Bytecript>(`/agents/${agentId}/bytecript`);
  },

  getAudit(agentId: string): Promise<AuditEvent[]> {
    return api.get<AuditEvent[]>(`/agents/${agentId}/audit`);
  },

  getCredentials(agentId: string): Promise<Credential[]> {
    return api.get<Credential[]>(`/agents/${agentId}/credentials`);
  },

  addCredential(
    agentId: string,
    payload: { publicKey: string; label?: string; deactivateExisting?: boolean }
  ): Promise<Credential> {
    return api.post<Credential>(`/agents/${agentId}/credentials`, {
      ...payload,
      algorithm: 'ed25519',
    });
  },

  registerWithGeneratedKey(payload: Omit<AgentCreateDTO, 'publicKey'>): Promise<{
    agent: Agent;
    privateKeyBase64: string;
    privateKeyPem: string;
  }> {
    return api.post('/agents/register', payload);
  },

  updateCredential(
    agentId: string,
    credentialId: string,
    payload: { status: 'active' | 'inactive'; label?: string }
  ): Promise<Credential> {
    return api.patch<Credential>(`/agents/${agentId}/credentials/${credentialId}`, payload);
  },

  revokeCredential(agentId: string, credentialId: string, reason?: string): Promise<Credential> {
    return api.post<Credential>(`/agents/${agentId}/credentials/${credentialId}/revoke`, { reason });
  },
};

export const verifyService = {
  getIssuer(): Promise<IssuerInfo> {
    return api.get<IssuerInfo>('/issuer', { skipAuth: true });
  },

  verifyBytecript(bytecript: Record<string, unknown>, checkLiveStatus = true): Promise<BytecriptVerifyResult> {
    return api.post<BytecriptVerifyResult>(
      '/verify/bytecript',
      { bytecript, checkLiveStatus },
      { skipAuth: true }
    );
  },
};

export interface PlatformAuthCredentials {
  clientId: string;
  clientSecret: string;
}

export const authenticationService = {
  createRequest(
    credentials: PlatformAuthCredentials,
    payload: {
      agentId?: string;
      agentAddress?: string;
      audience: string;
      purpose?: string;
      context?: Record<string, unknown>;
      ttlSeconds?: number;
    }
  ): Promise<AuthenticationRequest> {
    return api.post<AuthenticationRequest>('/authentication/requests', payload, {
      skipAuth: true,
      headers: {
        'X-Descript-Platform-Client-Id': credentials.clientId,
        'X-Descript-Platform-Secret': credentials.clientSecret,
      },
    });
  },

  verify(
    credentials: PlatformAuthCredentials,
    payload: {
      challengeId: string;
      requestId: string;
      agentId: string;
      platformId: string;
      audience: string;
      purpose: string;
      contextHash?: string | null;
      issuedAt: string;
      nonce: string;
      protocolVersion: string;
      signature: string;
    }
  ): Promise<AuthenticationVerifyResult> {
    return api.post<AuthenticationVerifyResult>('/authentication/verify', payload, {
      skipAuth: true,
      headers: {
        'X-Descript-Platform-Client-Id': credentials.clientId,
        'X-Descript-Platform-Secret': credentials.clientSecret,
      },
    });
  },
};

export const apiKeyService = {
  list(): Promise<ApiKey[]> {
    return api.get<ApiKey[]>('/api-keys');
  },

  create(name: string, scopes?: string[]): Promise<ApiKeyCreateResponse> {
    return api.post<ApiKeyCreateResponse>('/api-keys', { name, ...(scopes ? { scopes } : {}) });
  },

  revoke(keyId: string): Promise<void> {
    return api.delete<void>(`/api-keys/${keyId}`);
  },
};

export const platformService = {
  list(): Promise<Platform[]> {
    return api.get<Platform[]>('/platforms');
  },

  get(platformId: string): Promise<Platform> {
    return api.get<Platform>(`/platforms/${encodeURIComponent(platformId)}`);
  },

  getAuthenticationActivity(platformId: string): Promise<PlatformAuthenticationActivity[]> {
    return api.get<PlatformAuthenticationActivity[]>(`/platforms/${encodeURIComponent(platformId)}/authentication-activity`);
  },

  create(payload: PlatformCreateDTO): Promise<PlatformCreateResponse> {
    return api.post<PlatformCreateResponse>('/platforms', payload);
  },

  update(
    platformId: string,
    payload: { name?: string; domain?: string; callbackUrl?: string | null; description?: string; allowedAudiences?: string[]; status?: Platform['status'] }
  ): Promise<Platform> {
    return api.patch<Platform>(`/platforms/${encodeURIComponent(platformId)}`, payload);
  },

  testWebhook(platformId: string): Promise<{ status: 'delivered' | 'failed'; eventType: 'webhook.test' }> {
    return api.post(`/platforms/${encodeURIComponent(platformId)}/webhooks/test`, {});
  },

  revoke(platformId: string, reason?: string): Promise<Platform> {
    return api.post<Platform>(`/platforms/${encodeURIComponent(platformId)}/revoke`, { reason });
  },

  rotateCredential(platformId: string, scopes?: string[]): Promise<PlatformCredential> {
    return api.post<PlatformCredential>(
      `/platforms/${encodeURIComponent(platformId)}/credentials/rotate`,
      { deactivateExisting: true, ...(scopes ? { scopes } : {}) }
    );
  },

  revokeCredential(platformId: string, credentialId: string): Promise<PlatformCredential> {
    return api.post<PlatformCredential>(
      `/platforms/${encodeURIComponent(platformId)}/credentials/${encodeURIComponent(credentialId)}/revoke`,
      {}
    );
  },
};
