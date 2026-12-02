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

export interface ChallengeResponse {
  challengeId: string;
  agentId: string;
  nonce: string;
  audience?: string | null;
  expiresAt: string;
}

export interface VerificationResult {
  verified: boolean;
  agentId: string;
  agentName?: string | null;
  status?: string | null;
  credentialId?: string | null;
  fingerprint?: string | null;
  byteNetwork?: string | null;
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

export interface Netprint {
  id: string;
  agentId: string;
  agentName?: string | null;
  platformName: string;
  platformDomain: string;
  action: string;
  resource?: string | null;
  status: string;
  securityLevel: string;
  ipAddress?: string | null;
  payload: Record<string, unknown>;
  createdAt: string;
}

export interface AgentMessage {
  id: string;
  senderAgentId: string;
  senderAgentName?: string | null;
  recipientAgentId: string;
  recipientAgentName?: string | null;
  messageType: string;
  subject?: string | null;
  content: string;
  metadata: Record<string, unknown>;
  signature: string;
  status: string;
  readAt?: string | null;
  createdAt: string;
}

export interface PlatformPendingAuthSession {
  authSessionId: string;
  userCode: string;
  platformName: string;
  platformDomain: string;
  requestedScopes: string[];
  byteNetwork?: string | null;
  agentId?: string | null;
  status: string;
  expiresAt: string;
  createdAt: string;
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
  description?: string | null;
  allowedAudiences: string[];
  status: PlatformStatus;
  createdAt: string;
  updatedAt: string;
  credentials: PlatformCredential[];
}

export interface PlatformCreateDTO {
  name: string;
  slug: string;
  domain?: string;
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

