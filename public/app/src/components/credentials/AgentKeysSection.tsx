import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Download,
  ExternalLink,
  Fingerprint,
  KeyRound,
  Plus,
  RefreshCw,
  ShieldOff,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useNotification } from '../../context/NotificationContext';
import { agentService } from '../../services/agentService';
import type { Agent, Credential } from '../../types/agent';
import type { Keypair } from '../../types/registration';
import { generateEd25519Keypair, inspectPublicKey } from '../../utils/crypto';
import { downloadTextFile } from '../../utils/download';
import { formatFingerprint, formatUtcDateTime, truncateMiddle } from '../../utils/formatting';
import { CopyButton } from '../common/CopyButton';
import { SecretRevealRow } from '../common/SecretControls';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { TextField } from '../ui/TextField';

interface AgentKeysSectionProps {
  agents: Agent[];
  loading: boolean;
  error: string;
  onRefresh: () => Promise<void>;
}

const STATUS_BADGE: Record<string, string> = {
  active: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  inactive: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
  revoked: 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300',
};

export const AgentKeysSection: React.FC<AgentKeysSectionProps> = ({
  agents,
  loading,
  error,
  onRefresh,
}) => {
  const { showToast, showConfirm } = useNotification();
  const [agentFilter, setAgentFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const [addOpen, setAddOpen] = useState(false);
  const [selectedAgentId, setSelectedAgentId] = useState('');
  const [mode, setMode] = useState<'generate' | 'import'>('generate');
  const [label, setLabel] = useState('');
  const [deactivateExisting, setDeactivateExisting] = useState(false);
  const [keypair, setKeypair] = useState<Keypair | null>(null);
  const [savedPrivateConfirmed, setSavedPrivateConfirmed] = useState(false);
  const [pastedKey, setPastedKey] = useState('');
  const [importedInfo, setImportedInfo] = useState<{ publicKey: string; fingerprint: string } | null>(null);
  const [importError, setImportError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [viewKeyTarget, setViewKeyTarget] = useState<{ agent: Agent; cred: Credential } | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<{ agent: Agent; cred: Credential } | null>(null);
  const [revokeReason, setRevokeReason] = useState('');
  const [revoking, setRevoking] = useState(false);

  const flattened = useMemo(
    () =>
      agents.flatMap((agent) =>
        agent.credentials.map((cred) => ({ agent, cred }))
      ),
    [agents]
  );

  const filtered = useMemo(
    () =>
      flattened.filter(({ agent, cred }) => {
        if (agentFilter !== 'all' && agent.id !== agentFilter) return false;
        if (statusFilter !== 'all' && cred.status !== statusFilter) return false;
        return true;
      }),
    [flattened, agentFilter, statusFilter]
  );

  const activeTargetAgentId = selectedAgentId || agents[0]?.id || '';

  const openAddModal = async () => {
    setSelectedAgentId(agents[0]?.id || '');
    setMode('generate');
    setLabel('');
    setDeactivateExisting(false);
    setPastedKey('');
    setImportedInfo(null);
    setImportError('');
    setSavedPrivateConfirmed(false);
    setAddOpen(true);
    const kp = await generateEd25519Keypair();
    setKeypair(kp);
  };

  const handleInspectPasted = async (value: string) => {
    setPastedKey(value);
    setImportError('');
    setImportedInfo(null);
    if (!value.trim()) return;
    try {
      const info = await inspectPublicKey(value);
      setImportedInfo({ publicKey: info.publicKey, fingerprint: info.fingerprint });
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Unrecognized Ed25519 public key');
    }
  };

  const handleAddCredential = async () => {
    const publicKey = mode === 'generate' ? keypair?.publicKey : importedInfo?.publicKey;
    if (!publicKey || !activeTargetAgentId) return;
    setSubmitting(true);
    try {
      await agentService.addCredential(activeTargetAgentId, {
        publicKey,
        label: label.trim() || undefined,
        deactivateExisting,
      });
      setAddOpen(false);
      await onRefresh();
      showToast('Agent public key registered.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to register agent key.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (agent: Agent, cred: Credential) => {
    const nextStatus = cred.status === 'active' ? 'inactive' : 'active';
    const confirmed = await showConfirm({
      title: nextStatus === 'inactive' ? 'Deactivate agent key?' : 'Reactivate agent key?',
      message:
        nextStatus === 'inactive'
          ? `Signatures from this key for ${agent.name} will be rejected while inactive.`
          : `Signatures from this key for ${agent.name} will be accepted again.`,
      confirmLabel: nextStatus === 'inactive' ? 'Deactivate' : 'Reactivate',
    });
    if (!confirmed) return;

    try {
      await agentService.updateCredential(agent.id, cred.id, { status: nextStatus });
      await onRefresh();
      showToast(`Agent credential marked ${nextStatus}.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update credential status.', 'error');
    }
  };

  const handleRevoke = async () => {
    if (!revokeTarget) return;
    setRevoking(true);
    try {
      await agentService.revokeCredential(
        revokeTarget.agent.id,
        revokeTarget.cred.id,
        revokeReason.trim() || undefined
      );
      setRevokeTarget(null);
      setRevokeReason('');
      await onRefresh();
      showToast('Agent key permanently revoked.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to revoke credential.', 'error');
    } finally {
      setRevoking(false);
    }
  };

  return (
    <section
      aria-labelledby="agent-keys-heading"
      className="rounded-xl border border-base-200 bg-white dark:border-base-800 dark:bg-base-900 overflow-hidden"
    >
      <div className="px-6 py-5 border-b border-base-200 dark:border-base-800 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Fingerprint className="h-4 w-4 text-descript-600 dark:text-descript-400" />
            <h2 id="agent-keys-heading" className="text-base font-semibold text-base-950 dark:text-white">
              Agent Keys
            </h2>
          </div>
          <p className="text-xs text-base-500 dark:text-base-400 mt-1">
            Ed25519 public keys registered for your agents. Private keys stay in your agent runtime.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" icon={<RefreshCw className="h-3.5 w-3.5" />} onClick={() => void onRefresh()}>
            Refresh
          </Button>
          <Button
            size="sm"
            disabled={agents.length === 0}
            icon={<Plus className="h-4 w-4" />}
            onClick={() => void openAddModal()}
          >
            Add Agent Key
          </Button>
        </div>
      </div>

      <div className="p-6 space-y-4">
        {error && (
          <div role="alert" className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {agents.length > 0 && (
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <label htmlFor="agent-key-filter" className="text-xs font-medium text-base-500 dark:text-base-400">
                Agent
              </label>
              <select
                id="agent-key-filter"
                value={agentFilter}
                onChange={(e) => setAgentFilter(e.target.value)}
                className="h-9 rounded-lg border border-base-300 dark:border-base-700 bg-white dark:bg-base-950 px-3 text-xs text-base-900 dark:text-base-100"
              >
                <option value="all">All agents ({agents.length})</option>
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.residence})
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2">
              <label htmlFor="agent-status-filter" className="text-xs font-medium text-base-500 dark:text-base-400">
                Status
              </label>
              <select
                id="agent-status-filter"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-9 rounded-lg border border-base-300 dark:border-base-700 bg-white dark:bg-base-950 px-3 text-xs text-base-900 dark:text-base-100"
              >
                <option value="all">All statuses</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="revoked">Revoked</option>
              </select>
            </div>
          </div>
        )}

        {loading && flattened.length === 0 ? (
          <div className="py-10 text-center text-sm text-base-500 dark:text-base-400">
            Loading agent public keys…
          </div>
        ) : agents.length === 0 ? (
          <div className="rounded-xl border border-dashed border-base-300 dark:border-base-700 py-10 px-6 text-center">
            <KeyRound className="h-6 w-6 mx-auto text-base-400 mb-2" />
            <p className="text-sm font-medium text-base-900 dark:text-base-100">No agents registered yet</p>
            <p className="text-xs text-base-500 dark:text-base-400 mt-1 mb-4">
              Register an agent first to bind Ed25519 credentials to its permanent Residence.
            </p>
            <Link
              to="/agents/new"
              className="inline-flex items-center gap-1.5 rounded-lg bg-descript-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-descript-500"
            >
              <Plus className="h-3.5 w-3.5" />
              Register Agent
            </Link>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-8 text-center text-xs text-base-500 dark:text-base-400">
            No agent credentials match the selected filters.
          </div>
        ) : (
          <div className="divide-y divide-base-200 dark:divide-base-800 rounded-xl border border-base-200 dark:border-base-800">
            {filtered.map(({ agent, cred }) => (
              <div
                key={cred.id}
                className="p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-base-950 dark:text-white">
                      {cred.label || 'Ed25519 Key'}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium capitalize ${
                        STATUS_BADGE[cred.status] ?? STATUS_BADGE.inactive
                      }`}
                    >
                      {cred.status}
                    </span>
                    <span className="rounded bg-base-100 dark:bg-base-800 px-2 py-0.5 font-mono text-[11px] uppercase text-base-700 dark:text-base-300">
                      {cred.algorithm}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-base-600 dark:text-base-300">
                    <Link
                      to={`/agents/${agent.id}`}
                      className="inline-flex items-center gap-1 font-medium text-descript-600 hover:underline dark:text-descript-400"
                    >
                      {agent.name}
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                    <span className="text-base-400">·</span>
                    <span className="font-mono text-[11px]">
                      {agent.bytecript?.address || `${agent.residence}@${agent.byteNetwork}`}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-base-500 dark:text-base-400">
                    <span>Fingerprint:</span>
                    <code className="font-mono text-base-700 dark:text-base-200">
                      {truncateMiddle(cred.fingerprint, 16, 12)}
                    </code>
                    <CopyButton text={cred.fingerprint} label="Copy Fingerprint" copiedMessage="Fingerprint copied" />
                  </div>

                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-base-500 dark:text-base-400">
                    <span>Added: {formatUtcDateTime(cred.createdAt)}</span>
                    {cred.expiresAt && <span>Expires: {formatUtcDateTime(cred.expiresAt)}</span>}
                    {cred.revokedAt && (
                      <span className="text-red-600 dark:text-red-400">
                        Revoked: {formatUtcDateTime(cred.revokedAt)}
                        {cred.revocationReason ? ` (${cred.revocationReason})` : ''}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <CopyButton text={cred.publicKey} label="Copy Public Key" copiedMessage="Public key copied" />
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setViewKeyTarget({ agent, cred })}
                  >
                    View Key
                  </Button>
                  {cred.status !== 'revoked' && (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void handleToggleStatus(agent, cred)}
                      >
                        {cred.status === 'active' ? 'Deactivate' : 'Reactivate'}
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        icon={<ShieldOff className="h-3.5 w-3.5" />}
                        onClick={() => setRevokeTarget({ agent, cred })}
                      >
                        Revoke
                      </Button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add Agent Public Key Modal */}
      <Modal
        isOpen={addOpen}
        onClose={() => setAddOpen(false)}
        title="Register Agent Public Key"
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button
              loading={submitting}
              disabled={
                !activeTargetAgentId ||
                (mode === 'generate' ? !keypair || !savedPrivateConfirmed : !importedInfo)
              }
              onClick={() => void handleAddCredential()}
            >
              Register Public Key
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label htmlFor="target-agent-select" className="block text-sm font-medium text-base-700 dark:text-base-200 mb-1.5">
              Target Agent
            </label>
            <select
              id="target-agent-select"
              value={activeTargetAgentId}
              onChange={(e) => setSelectedAgentId(e.target.value)}
              className="w-full h-10 rounded-lg border border-base-300 dark:border-base-700 bg-white dark:bg-base-950 px-3 text-sm text-base-900 dark:text-base-100"
            >
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.bytecript?.address || `${a.residence}@${a.byteNetwork}`})
                </option>
              ))}
            </select>
          </div>

          <div className="flex gap-2 p-1 rounded-xl bg-base-100 dark:bg-base-800 w-fit">
            <button
              type="button"
              onClick={() => setMode('generate')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                mode === 'generate'
                  ? 'bg-white dark:bg-base-900 text-base-900 dark:text-white shadow-xs'
                  : 'text-base-500'
              }`}
            >
              Generate New Keypair
            </button>
            <button
              type="button"
              onClick={() => setMode('import')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                mode === 'import'
                  ? 'bg-white dark:bg-base-900 text-base-900 dark:text-white shadow-xs'
                  : 'text-base-500'
              }`}
            >
              Paste Existing Public Key
            </button>
          </div>

          <TextField
            label="Credential Label"
            placeholder="e.g. Production Runtime Key"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
          />

          {mode === 'generate' && keypair ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                  Private Key (generated in browser, never transmitted to Descript)
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  icon={<Download className="h-3.5 w-3.5" />}
                  onClick={() => downloadTextFile('descript-agent-key.pem', keypair.privateKeyPem)}
                >
                  Download .pem
                </Button>
              </div>
              <div className="rounded-lg bg-base-950 p-3 text-base-100">
                <SecretRevealRow
                  value={keypair.privateKeyPem}
                  maskedValue={'-----BEGIN PRIVATE KEY-----\n••••••••••••••••••••••••••••••••••••••••••••••••\n-----END PRIVATE KEY-----'}
                  copyLabel="Copy PEM"
                  copiedMessage="Private key PEM copied"
                  multiline
                  codeClassName="text-base-100 text-[11px]"
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-medium text-base-700 dark:text-base-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={savedPrivateConfirmed}
                  onChange={(e) => setSavedPrivateConfirmed(e.target.checked)}
                />
                I have securely saved the private key
              </label>
            </div>
          ) : (
            <div className="space-y-2">
              <label className="block text-sm font-medium text-base-700 dark:text-base-200">
                Public Key (Base64, SPKI PEM, or OpenSSH)
              </label>
              <textarea
                rows={4}
                value={pastedKey}
                onChange={(e) => void handleInspectPasted(e.target.value)}
                placeholder="Paste Base64, -----BEGIN PUBLIC KEY-----, or ssh-ed25519 ..."
                className="w-full p-3 rounded-lg border border-base-300 dark:border-base-700 bg-white dark:bg-base-950 font-mono text-xs text-base-900 dark:text-base-100"
              />
              {importError && <p className="text-xs text-red-600">{importError}</p>}
              {importedInfo && (
                <p className="text-xs font-mono text-emerald-700 dark:text-emerald-300">
                  Valid Ed25519 key · SHA-256: {formatFingerprint(importedInfo.fingerprint)}
                </p>
              )}
            </div>
          )}

          <label className="flex items-center gap-2 text-xs text-base-600 dark:text-base-300 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={deactivateExisting}
              onChange={(e) => setDeactivateExisting(e.target.checked)}
            />
            Deactivate existing active keys on this agent after adding
          </label>
        </div>
      </Modal>

      {/* View Key Modal */}
      <Modal
        isOpen={Boolean(viewKeyTarget)}
        onClose={() => setViewKeyTarget(null)}
        title={viewKeyTarget ? `${viewKeyTarget.cred.label || 'Agent Key'} — ${viewKeyTarget.agent.name}` : 'Agent Key'}
        size="lg"
        footer={
          <Button variant="outline" onClick={() => setViewKeyTarget(null)}>
            Close
          </Button>
        }
      >
        {viewKeyTarget && (
          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-medium text-base-500 dark:text-base-400">
                  Base64 Public Key (canonical format)
                </span>
                <CopyButton text={viewKeyTarget.cred.publicKey} label="Copy Base64" />
              </div>
              <pre className="p-3 rounded-lg bg-base-50 dark:bg-base-950 border border-base-200 dark:border-base-800 font-mono text-xs break-all whitespace-pre-wrap">
                {viewKeyTarget.cred.publicKey}
              </pre>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-medium text-base-500 dark:text-base-400">
                  SPKI PEM Format
                </span>
                <CopyButton text={viewKeyTarget.cred.publicKeyPem} label="Copy PEM" />
              </div>
              <pre className="p-3 rounded-lg bg-base-50 dark:bg-base-950 border border-base-200 dark:border-base-800 font-mono text-xs break-all whitespace-pre-wrap">
                {viewKeyTarget.cred.publicKeyPem}
              </pre>
            </div>
          </div>
        )}
      </Modal>

      {/* Revoke Agent Key Modal */}
      <Modal
        isOpen={Boolean(revokeTarget)}
        onClose={() => {
          setRevokeTarget(null);
          setRevokeReason('');
        }}
        title="Revoke Agent Public Key"
        footer={
          <>
            <Button variant="outline" onClick={() => setRevokeTarget(null)}>
              Cancel
            </Button>
            <Button variant="danger" loading={revoking} onClick={() => void handleRevoke()}>
              Revoke Key Permanently
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-base-600 dark:text-base-300">
            This credential for <strong>{revokeTarget?.agent.name}</strong> will be permanently revoked and cannot be reactivated.
          </p>
          <TextField
            label="Reason (optional)"
            value={revokeReason}
            onChange={(e) => setRevokeReason(e.target.value)}
            placeholder="e.g. Scheduled rotation or compromised runtime"
          />
        </div>
      </Modal>
    </section>
  );
};
