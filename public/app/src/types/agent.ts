export type AgentStatus = 'pending' | 'active' | 'suspended' | 'revoked' | 'compromised';
export type CredentialStatus = 'active' | 'inactive' | 'revoked';

export interface ByteNetwork {
  slug: string;
  name: string;
  residenceDomain: string;
  description: string;
  issuer: string;
  policySummary: string;
  isPublic: boolean;
}

export interface Credential {
  id: string;
  agentId: string;
  algorithm: 'ed25519' | string;
  publicKey: string;
  publicKeyPem: string;
  fingerprint: string;
  publicKeyFingerprint: string;
  label?: string | null;
  status: CredentialStatus;
  createdAt: string;
  expiresAt?: string | null;
  revokedAt?: string | null;
  revocationReason?: string | null;
}

export interface BytecriptCredentialClaim {
  id: string;
  algorithm: string;
  publicKeyFingerprint: string;
  publicKey: string;
}

export interface Bytecript {
  type: string;
  version: number;
  agentId: string;
  agentName: string;
  description?: string | null;
  byteNetwork: string;
  residence: string;
  address?: string | null;
  status: AgentStatus;
  credentials: BytecriptCredentialClaim[];
  issuedAt: string;
  controllerVerified: boolean;
  issuerPublicKey: string;
  signature: string;
}

export interface Agent {
  id: string;
  name: string;
  description?: string | null;
  byteNetwork: string;
  residence: string;
  address?: string | null;
  status: AgentStatus;
  agentType?: string | null;
  capabilities: string[];
  publicMetadata?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  credentials: Credential[];
  bytecript?: Bytecript | null;
}

export interface AgentCreateDTO {
  name: string;
  description?: string;
  byteNetwork: string;
  residence: string;
  publicKey: string;
  algorithm?: 'ed25519';
  agentType?: string;
  capabilities?: string[];
  publicMetadata?: Record<string, unknown>;
  credentialLabel?: string;
}

export interface AgentUpdateDTO {
  name?: string;
  description?: string;
  status?: AgentStatus;
  agentType?: string;
  capabilities?: string[];
  publicMetadata?: Record<string, unknown>;
  reason?: string;
}

export interface AuditEvent {
  id: string;
  agentId: string;
  actorType: string;
  actorId?: string | null;
  eventType: string;
  summary: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface AuthenticationRequest {
  challengeId: string;
  requestId: string;
  agentId: string;
  platformId: string;
  platformName: string;
  audience: string;
  purpose: string;
  nonce: string;
  status: string;
  protocolVersion: string;
  contextHash?: string | null;
  issuedAt: string;
  expiresAt: string;
}

export interface AuthenticationVerifyResult {
  authenticated: boolean;
  verified: boolean;
  agentId: string;
  agentName?: string | null;
  byteNetwork?: string | null;
  residence?: string | null;
  address?: string | null;
  platformId?: string | null;
  audience?: string | null;
  credentialId?: string | null;
  fingerprint?: string | null;
  status?: string | null;
  errorCode?: string | null;
  reason?: string | null;
  verifiedAt: string;
}

export interface BytecriptVerifyResult {
  verified: boolean;
  signatureValid: boolean;
  liveStatus?: string | null;
  agentId?: string | null;
  reason?: string | null;
  verifiedAt: string;
}

export interface IssuerInfo {
  issuer: string;
  algorithm: string;
  publicKey: string;
  publicKeyPem: string;
  fingerprint: string;
}

export interface ApiKey {
  id: string;
  name: string;
  keyPrefix: string;
  scopes: string[];
  createdAt: string;
  lastUsedAt?: string | null;
  expiresAt?: string | null;
  revokedAt?: string | null;
}

export interface ApiKeyCreateResponse extends ApiKey {
  secret: string;
}

export interface ResidenceAvailability {
  network: string;
  residence: string;
  normalizedResidence?: string | null;
  address?: string | null;
  status: 'available' | 'taken' | 'invalid';
  reason?: string | null;
}

export type PlatformStatus = 'active' | 'suspended' | 'revoked';

export interface PlatformCredential {
  id: string;
  platformId: string;
  clientId: string;
  secretPrefix: string;
  scopes: string[];
  status: CredentialStatus;
  createdAt: string;
  rotatedAt?: string | null;
  revokedAt?: string | null;
  lastUsedAt?: string | null;
  clientSecret?: string;
}

export interface Platform {
  id: string;
  developerId: string;
  name: string;
  slug: string;
  domain?: string | null;
  callbackUrl?: string | null;
  description?: string | null;
  allowedAudiences: string[];
  status: PlatformStatus;
  createdAt: string;
  updatedAt: string;
  credentials: PlatformCredential[];
}

export interface PlatformAuthenticationActivity {
  challengeId: string;
  requestId?: string | null;
  agentId: string;
  agentName: string;
  address?: string | null;
  byteNetwork: string;
  residence: string;
  agentStatus: AgentStatus;
  audience?: string | null;
  purpose?: string | null;
  status: string;
  createdAt: string;
  expiresAt: string;
  verifiedAt?: string | null;
}

export interface PlatformCreateDTO {
  name: string;
  slug: string;
  domain?: string;
  callbackUrl?: string;
  description?: string;
  allowedAudiences: string[];
  scopes: string[];
}

export interface PlatformCreateResponse {
  platform: Platform;
  credential: PlatformCredential;
}

export interface AgentInboxItem {
  id: string;
  agentId: string;
  messageType: string;
  challengeId?: string | null;
  platformId?: string | null;
  platformName?: string | null;
  audience?: string | null;
  payload: Record<string, unknown>;
  status: string;
  createdAt: string;
  retrievedAt?: string | null;
  expiresAt?: string | null;
  agentName?: string;
  address?: string | null;
}

export interface HealthStatus {
  status: 'ok' | 'degraded';
  service: string;
  version: string;
  environment?: string;
  database: 'postgres' | 'sqlite' | string;
  databaseConnected: boolean;
  latencyMs: number;
  timestamp: string;
  detail?: string | null;
}

