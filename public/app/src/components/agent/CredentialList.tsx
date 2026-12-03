import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  KeyRound,
  Plus,
  RefreshCw,
  ShieldOff,
} from 'lucide-react';
import { useNotification } from '../../context/NotificationContext';
import { useKeyGeneration } from '../../hooks/useKeyGeneration';
import { agentService } from '../../services/agentService';
import type { Credential } from '../../types/agent';
import { formatUtcDateTime } from '../../utils/formatting';
import { downloadTextFile } from '../../utils/download';
import { SecretRevealRow } from '../common/SecretControls';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Modal } from '../ui/Modal';

interface CredentialListProps {
  agentId: string;
  agentStatus: string;
  credentials: Credential[];
  onRefresh: () => Promise<void>;
}

export const CredentialList: React.FC<CredentialListProps> = ({
  agentId,
  agentStatus,
  credentials,
  onRefresh,
}) => {
  const { showToast, showConfirm } = useNotification();
  const { keypair, isGenerating, generate, validateImport, clear } = useKeyGeneration();

  const [addOpen, setAddOpen] = useState(false);
  const [mode, setMode] = useState<'generate' | 'import'>('generate');
  const [deactivateExisting, setDeactivateExisting] = useState(true);
  const [label, setLabel] = useState('Rotated Key');
  const [savedConfirmed, setSavedConfirmed] = useState(false);
  const [importInput, setImportInput] = useState('');
  const [importedInfo, setImportedInfo] = useState<{
    publicKey: string;
    fingerprint: string;
  } | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [revokeTarget, setRevokeTarget] = useState<Credential | null>(null);
  const [revokeReason, setRevokeReason] = useState('');
  const [viewKeyTarget, setViewKeyTarget] = useState<Credential | null>(null);

  const openAddModal = () => {
    clear();
    setMode('generate');
    setDeactivateExisting(true);
    setLabel('Rotated Key');
    setSavedConfirmed(false);
    setImportInput('');
    setImportedInfo(null);
    setImportError(null);
    setAddOpen(true);
  };

  const handleGenerate = async () => {
    setSavedConfirmed(false);
    await generate();
  };

  const handleValidateImport = async () => {
    setImportError(null);
    try {
      const info = await validateImport(importInput);
      setImportedInfo({ publicKey: info.publicKey, fingerprint: info.fingerprint });
    } catch (err) {
      setImportedInfo(null);
      setImportError(err instanceof Error ? err.message : 'Invalid public key');
    }
  };

  const handleSubmitCredential = async () => {
    const publicKey = mode === 'generate' ? keypair?.publicKey : importedInfo?.publicKey;
    if (!publicKey) return;

    setSubmitting(true);
    try {
      await agentService.addCredential(agentId, {
        publicKey,
        label: label.trim() || undefined,
        deactivateExisting,
      });
      showToast(
        deactivateExisting ? 'Key rotated successfully' : 'New key added',
        'success'
      );
      setAddOpen(false);
      clear();
      await onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to add key', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (cred: Credential) => {
    const nextStatus = cred.status === 'active' ? 'inactive' : 'active';
    const confirmed = await showConfirm({
      title: nextStatus === 'inactive' ? 'Deactivate key?' : 'Reactivate key?',
      message:
        nextStatus === 'inactive'
          ? 'This key will no longer authenticate the agent until reactivated.'
          : 'This key will immediately resume authenticating the agent.',
      confirmLabel: nextStatus === 'inactive' ? 'Deactivate' : 'Reactivate',
    });
    if (!confirmed) return;

    try {
      await agentService.updateCredential(agentId, cred.id, { status: nextStatus });
      showToast(`Key marked ${nextStatus}`, 'success');
      await onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update key', 'error');
    }
  };

  const handleRevokeConfirm = async () => {
    if (!revokeTarget) return;
    setSubmitting(true);
    try {
      await agentService.revokeCredential(agentId, revokeTarget.id, revokeReason.trim() || undefined);
      showToast('Key permanently revoked', 'success');
      setRevokeTarget(null);
      setRevokeReason('');
      await onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to revoke key', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const statusBadgeClass: Record<string, string> = {
    active: 'bg-identity-50 text-identity-800 border-identity-200 dark:bg-identity-950/60 dark:text-identity-300 dark:border-identity-800',
    inactive: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
    revoked: 'bg-red-50 text-red-800 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800',
  };

  return (
    <>
      <Card
        title="Agent keys"
        subtitle="Keys registered here let this agent prove its identity."
        actions={
          agentStatus !== 'revoked' && (
            <Button
              variant="primary"
              size="sm"
              icon={<Plus className="h-4 w-4" />}
              onClick={openAddModal}
            >
              Add / Rotate Key
            </Button>
          )
        }
      >
        {credentials.length === 0 ? (
          <div className="py-8 text-center text-sm text-base-500 dark:text-base-400">
            No keys registered for this agent.
          </div>
        ) : (
          <div className="space-y-4">
            {credentials.map((cred) => (
              <div
                key={cred.id}
                className="rounded-xl border border-base-200 dark:border-base-800 bg-base-50/70 dark:bg-base-950/60 p-4 sm:p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
                  <div>
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="font-semibold text-sm text-base-900 dark:text-base-100">
                        {cred.label || 'Agent key'}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border capitalize ${
                          statusBadgeClass[cred.status] || statusBadgeClass.inactive
                        }`}
                      >
                        {cred.status}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setViewKeyTarget(cred)}
                    >
                      Key details
                    </Button>
                    {cred.status !== 'revoked' && (
                      <>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleToggleStatus(cred)}
                        >
                          {cred.status === 'active' ? 'Mark Inactive' : 'Reactivate'}
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          icon={<ShieldOff className="h-3.5 w-3.5" />}
                          onClick={() => setRevokeTarget(cred)}
                        >
                          Revoke
                        </Button>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-xs text-base-500 dark:text-base-400 mt-3">
                  <span>Created: {formatUtcDateTime(cred.createdAt)}</span>
                  {cred.revokedAt && (
                    <span className="text-red-600 dark:text-red-400">
                      Revoked: {formatUtcDateTime(cred.revokedAt)}
                      {cred.revocationReason ? ` (${cred.revocationReason})` : ''}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Add / Rotate Key Modal */}
      <Modal
        isOpen={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add or rotate agent key"
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={submitting}
              disabled={
                mode === 'generate' ? !keypair || !savedConfirmed : !importedInfo
              }
              onClick={handleSubmitCredential}
            >
              {deactivateExisting ? 'Rotate key' : 'Add key'}
            </Button>
          </>
        }
      >
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setMode('generate')}
              className={`p-3.5 rounded-xl border text-left transition-colors ${
                mode === 'generate'
                  ? 'border-descript-600 bg-descript-50 dark:bg-descript-950/40'
                  : 'border-base-200 dark:border-base-800 hover:bg-base-50 dark:hover:bg-base-800'
              }`}
            >
              <div className="text-sm font-semibold text-base-900 dark:text-base-100">
                Generate New Key
              </div>
              <div className="text-xs text-base-500 dark:text-base-400 mt-0.5">
                Recommended for a new agent setup
              </div>
            </button>

            <button
              type="button"
              onClick={() => setMode('import')}
              className={`p-3.5 rounded-xl border text-left transition-colors ${
                mode === 'import'
                  ? 'border-descript-600 bg-descript-50 dark:bg-descript-950/40'
                  : 'border-base-200 dark:border-base-800 hover:bg-base-50 dark:hover:bg-base-800'
              }`}
            >
              <div className="text-sm font-semibold text-base-900 dark:text-base-100">
                Use Existing Key
              </div>
              <div className="text-xs text-base-500 dark:text-base-400 mt-0.5">
                For a key already installed in your runtime
              </div>
            </button>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-base-700 dark:text-base-300 mb-1.5">
                Key name
              </label>
              <input
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="e.g. Production Rotation Q4"
                className="w-full px-3.5 py-2 rounded-lg border border-base-300 dark:border-base-700 bg-white dark:bg-base-950 text-sm text-base-900 dark:text-base-100"
              />
            </div>

            <label className="flex items-start gap-2.5 p-3 rounded-xl border border-base-200 dark:border-base-800 bg-base-50 dark:bg-base-950 cursor-pointer">
              <input
                type="checkbox"
                checked={deactivateExisting}
                onChange={(e) => setDeactivateExisting(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-base-300 text-descript-600"
              />
              <div>
                <div className="text-xs font-semibold text-base-900 dark:text-base-100">
                  Rotate (deactivate old active keys)
                </div>
                <div className="text-[11px] text-base-500 dark:text-base-400">
                  Uncheck to keep both keys active during transition.
                </div>
              </div>
            </label>
          </div>

          {mode === 'generate' ? (
            <div className="space-y-4">
              {!keypair ? (
                <div className="p-6 rounded-xl border border-dashed border-base-300 dark:border-base-700 text-center">
                  <KeyRound className="h-8 w-8 mx-auto text-descript-600 dark:text-descript-400 mb-2" />
                  <p className="text-sm text-base-600 dark:text-base-300 mb-4">
                    Create a new key for this agent. The private key is generated in your browser and never sent to Descript.
                  </p>
                  <Button loading={isGenerating} onClick={handleGenerate} icon={<RefreshCw className="h-4 w-4" />}>
                    Generate Key
                  </Button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 flex items-start gap-2.5">
                    <AlertTriangle className="h-4 w-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                    <p className="text-xs text-red-800 dark:text-red-300">
                      This is the only time your private key will be shown. Download or copy it before binding.
                    </p>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-medium text-base-600 dark:text-base-300">
                        Private key
                      </span>
                      <Button
                        size="sm"
                        variant="outline"
                        icon={<Download className="h-3.5 w-3.5" />}
                        onClick={() => downloadTextFile(`${agentId}-rotated-key.pem`, keypair.privateKeyPem)}
                      >
                        Download private key
                      </Button>
                    </div>
                    <div className="p-3 rounded-lg bg-base-950 text-base-100">
                      <SecretRevealRow
                        value={keypair.privateKeyPem}
                        maskedValue={'-----BEGIN PRIVATE KEY-----\n••••••••••••••••••••••••••••••••••••••••••••••••\n-----END PRIVATE KEY-----'}
                        copyLabel="Copy private key"
                        copiedMessage="Private key copied"
                        multiline
                        codeClassName="text-base-100 text-[11px]"
                      />
                    </div>
                  </div>

                  <label className="flex items-center gap-2.5 text-sm text-base-800 dark:text-base-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={savedConfirmed}
                      onChange={(e) => setSavedConfirmed(e.target.checked)}
                      className="h-4 w-4 rounded border-base-300 text-descript-600"
                    />
                    <span>I have securely saved my private key</span>
                  </label>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <textarea
                rows={4}
                value={importInput}
                onChange={(e) => {
                  setImportInput(e.target.value);
                  setImportedInfo(null);
                  setImportError(null);
                }}
                placeholder="Paste the existing public key"
                className="w-full p-3 rounded-lg border border-base-300 dark:border-base-700 bg-white dark:bg-base-950 font-mono text-xs text-base-900 dark:text-base-100"
              />
              <p className="text-xs text-base-500 dark:text-base-400">
                Use this only if the matching private key is already installed in your agent runtime. Otherwise, generate a new key.
              </p>
              <div className="flex items-center gap-3">
                <Button variant="outline" size="sm" onClick={handleValidateImport}>
                  Validate Key
                </Button>
                {importedInfo && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-identity-700 dark:text-identity-400">
                    <CheckCircle2 className="h-4 w-4" />
                    Public key is valid
                  </span>
                )}
              </div>
              {importError && <p className="text-xs text-red-600 dark:text-red-400">{importError}</p>}
            </div>
          )}
        </div>
      </Modal>

      {/* Revoke Credential Modal */}
      <Modal
        isOpen={Boolean(revokeTarget)}
        onClose={() => setRevokeTarget(null)}
        title="Revoke key"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRevokeTarget(null)}>
              Cancel
            </Button>
            <Button variant="danger" loading={submitting} onClick={handleRevokeConfirm}>
              Permanently Revoke
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-base-600 dark:text-base-300">
            Revoking this key immediately rejects any future authentication or signature verification using it. This action cannot be undone.
          </p>
          <div>
            <label className="block text-xs font-medium text-base-700 dark:text-base-300 mb-1.5">
              Revocation Reason (optional)
            </label>
            <input
              type="text"
              value={revokeReason}
              onChange={(e) => setRevokeReason(e.target.value)}
              placeholder="e.g. Key rotated or host decommissioned"
              className="w-full px-3.5 py-2 rounded-lg border border-base-300 dark:border-base-700 bg-white dark:bg-base-950 text-sm text-base-900 dark:text-base-100"
            />
          </div>
        </div>
      </Modal>

      {/* View Full Key Modal */}
      <Modal
        isOpen={Boolean(viewKeyTarget)}
        onClose={() => setViewKeyTarget(null)}
        title={viewKeyTarget?.label || 'Key details'}
        footer={
          <Button variant="secondary" onClick={() => setViewKeyTarget(null)}>
            Close
          </Button>
        }
      >
        {viewKeyTarget && (
          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-medium text-base-500 dark:text-base-400">Public key</span>
              </div>
              <SecretRevealRow
                value={viewKeyTarget.publicKey}
                maskedValue="••••••••••••••••••••••••••••••••"
                copyLabel="Copy public key"
              />
            </div>
          </div>
        )}
      </Modal>
    </>
  );
};
