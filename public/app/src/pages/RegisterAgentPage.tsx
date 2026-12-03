import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  Info,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { CopyButton } from '../components/common/CopyButton';
import { SecretRevealRow } from '../components/common/SecretControls';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { TextField } from '../components/ui/TextField';
import { useAgents } from '../context/AgentContext';
import { useNotification } from '../context/NotificationContext';
import { useKeyGeneration } from '../hooks/useKeyGeneration';
import { networkService } from '../services/agentService';
import type { Agent, ResidenceAvailability } from '../types/agent';
import { downloadTextFile } from '../utils/download';
import { formatFingerprint } from '../utils/formatting';
import { validateAgentName, validateDescription } from '../utils/validators';

type WizardStep = 'details' | 'choice' | 'generate' | 'import' | 'confirmed';

export default function RegisterAgentPage() {
  const {
    networks,
    isNetworksLoading,
    networkError,
    loadNetworks,
    registrationData,
    setRegistrationData,
    createAgent,
    resetRegistration,
  } = useAgents();
  const { showToast } = useNotification();
  const { keypair, isGenerating, generate, validateImport, clear } = useKeyGeneration();
  const navigate = useNavigate();

  const [step, setStep] = useState<WizardStep>('details');
  const [capabilitiesInput, setCapabilitiesInput] = useState(
    registrationData.capabilities.join(', ')
  );
  const [nameError, setNameError] = useState<string | undefined>();
  const [descError, setDescError] = useState<string | undefined>();

  // Step 3a (Generate)
  const [savedConfirmed, setSavedConfirmed] = useState(false);

  // Step 3b (Import)
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [validatedImport, setValidatedImport] = useState<{
    publicKey: string;
    fingerprint: string;
  } | null>(null);

  // Step 4 (Confirmed)
  const [submitting, setSubmitting] = useState(false);
  const [createdAgent, setCreatedAgent] = useState<Agent | null>(null);
  const [permanentConfirmed, setPermanentConfirmed] = useState(false);
  const [residenceAvailability, setResidenceAvailability] = useState<{
    key: string;
    status: ResidenceAvailability['status'] | 'error';
    result?: ResidenceAvailability;
    error?: string;
  } | null>(null);

  const selectedNetwork = networks.find((n) => n.slug === registrationData.byteNetwork);
  const residenceKey = `${registrationData.byteNetwork}:${registrationData.residence.trim()}`;
  const currentResidenceAvailability =
    residenceAvailability?.key === residenceKey ? residenceAvailability : null;
  const isResidenceCheckPending = Boolean(
    registrationData.residence.trim() &&
    registrationData.byteNetwork &&
    !isNetworksLoading &&
    !networkError &&
    !currentResidenceAvailability
  );

  useEffect(() => {
    const residence = registrationData.residence.trim();
    const networkSlug = registrationData.byteNetwork;
    const key = `${networkSlug}:${residence}`;
    if (!residence || !networkSlug || isNetworksLoading || networkError) return;

    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        const result = await networkService.checkResidence(networkSlug, residence);
        if (active) setResidenceAvailability({ key, status: result.status, result });
      } catch (err) {
        if (active) {
          setResidenceAvailability({
            key,
            status: 'error',
            error: err instanceof Error ? err.message : 'Unable to check Residence availability.',
          });
        }
      }
    }, 350);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [
    isNetworksLoading,
    networkError,
    registrationData.byteNetwork,
    registrationData.residence,
  ]);

  const handleDetailsNext = (e: React.FormEvent) => {
    e.preventDefault();
    const nErr = validateAgentName(registrationData.agentName);
    const dErr = validateDescription(registrationData.description || '');
    setNameError(nErr);
    setDescError(dErr);
    if (
      nErr ||
      dErr ||
      !registrationData.byteNetwork ||
      Boolean(networkError) ||
      !registrationData.residence.trim() ||
      currentResidenceAvailability?.status !== 'available' ||
      !permanentConfirmed
    ) return;

    const capabilities = capabilitiesInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    setRegistrationData({ capabilities });
    setStep('choice');
  };

  const handleChooseGenerate = async () => {
    setRegistrationData({ keypairSource: 'generate' });
    setSavedConfirmed(false);
    setStep('generate');
    if (!keypair) {
      await generate();
    }
  };

  const handleChooseImport = () => {
    setRegistrationData({ keypairSource: 'import' });
    setStep('import');
  };

  const handleValidateImport = async () => {
    setImportError(null);
    try {
      const result = await validateImport(importText);
      setValidatedImport({ publicKey: result.publicKey, fingerprint: result.fingerprint });
    } catch (err) {
      setValidatedImport(null);
      setImportError(err instanceof Error ? err.message : 'Invalid public key');
    }
  };

  const handleSubmitRegistration = async (publicKey: string) => {
    setSubmitting(true);
    try {
      const agent = await createAgent({
        name: registrationData.agentName.trim(),
        description: registrationData.description?.trim() || undefined,
        byteNetwork: registrationData.byteNetwork,
        residence: registrationData.residence.trim(),
        publicKey,
        algorithm: 'ed25519',
        agentType: registrationData.agentType,
        capabilities: registrationData.capabilities,
        credentialLabel: registrationData.credentialLabel || 'Primary Key',
      });
      setCreatedAgent(agent);
      clear();
      resetRegistration();
      setStep('confirmed');
      showToast('Agent identity registered and Bytecript issued', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Agent registration failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const stepIndex =
    step === 'details' ? 1 : step === 'choice' ? 2 : step === 'generate' || step === 'import' ? 3 : 4;

  return (
    <DashboardLayout
      title="Register New Agent"
      subtitle="Assign a persistent Agent ID and bind an Ed25519 public key."
    >
      {/* Progress indicator */}
      <div className="max-w-3xl mx-auto mb-8">
        <div className="grid grid-cols-4 gap-2 text-xs font-medium">
          {[
            { num: 1, label: 'Agent Details' },
            { num: 2, label: 'Keypair Setup' },
            { num: 3, label: 'Credentials' },
            { num: 4, label: 'Confirmation' },
          ].map((item) => (
            <div key={item.num} className="space-y-1.5">
              <div
                className={`h-1.5 rounded-full transition-colors ${
                  stepIndex >= item.num
                    ? 'bg-descript-600'
                    : 'bg-base-200 dark:bg-base-800'
                }`}
              />
              <div
                className={
                  stepIndex >= item.num
                    ? 'text-descript-700 dark:text-descript-300 font-semibold'
                    : 'text-base-400 dark:text-base-500'
                }
              >
                {item.label}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="max-w-3xl mx-auto">
        {step === 'details' && (
          <Card
            title="Agent Identity Details"
            subtitle="Choose a unique name and Byte Network namespace for your agent."
          >
            <form onSubmit={handleDetailsNext} className="space-y-5">
              <TextField
                label="Agent Name"
                required
                value={registrationData.agentName}
                onChange={(e) => {
                  const val = e.target.value;
                  setRegistrationData({ agentName: val });
                  setNameError(validateAgentName(val));
                }}
                error={nameError}
                hint="3-64 characters: letters, numbers, spaces, hyphens, or underscores."
                placeholder="API Integration Agent"
              />

              <div>
                <label
                  htmlFor="agent-description"
                  className="block text-sm font-medium text-base-700 dark:text-base-200 mb-1.5"
                >
                  Description
                </label>
                <textarea
                  id="agent-description"
                  rows={3}
                  value={registrationData.description || ''}
                  onChange={(e) => {
                    setRegistrationData({ description: e.target.value });
                    setDescError(validateDescription(e.target.value));
                  }}
                  placeholder="Describe what this agent does and how external services interact with it."
                  className="w-full px-3.5 py-2.5 rounded-lg border border-base-300 dark:border-base-700 bg-white dark:bg-base-950 text-sm text-base-900 dark:text-base-100 outline-none focus:border-descript-500 focus:ring-2 focus:ring-descript-500/20"
                />
                {descError && <p className="text-xs text-red-600 mt-1">{descError}</p>}
              </div>

              <div>
                {networkError && (
                  <div role="alert" className="mb-3 flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
                    <span>Unable to load Networks. {networkError}</span>
                    <button type="button" className="font-semibold underline" onClick={() => void loadNetworks()}>
                      Retry
                    </button>
                  </div>
                )}
                <label
                  htmlFor="byte-network"
                  className="block text-sm font-medium text-base-700 dark:text-base-200 mb-1.5"
                >
                  Byte Network <span className="text-red-500">*</span>
                </label>
                <select
                  id="byte-network"
                  value={registrationData.byteNetwork}
                  onChange={(e) => {
                    setRegistrationData({ byteNetwork: e.target.value });
                    setResidenceAvailability(null);
                    setPermanentConfirmed(false);
                  }}
                  disabled={isNetworksLoading || networks.length === 0}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-base-300 dark:border-base-700 bg-white dark:bg-base-950 text-sm text-base-900 dark:text-base-100 outline-none focus:border-descript-500"
                >
                  <option value="" disabled>Select a Network</option>
                  {networks.map((net) => (
                    <option key={net.slug} value={net.slug}>
                      {net.name} ({net.slug}) - {net.residenceDomain}
                    </option>
                  ))}
                </select>
                {isNetworksLoading && <p className="mt-1.5 text-xs text-base-500">Loading Networks…</p>}
                {selectedNetwork && (
                  <div className="mt-2.5 p-3.5 rounded-xl bg-descript-50 dark:bg-descript-950/40 border border-descript-200 dark:border-descript-900 flex items-start gap-2.5 text-xs text-descript-900 dark:text-descript-200">
                    <Info className="h-4 w-4 text-descript-600 dark:text-descript-400 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold">{selectedNetwork.residenceDomain}</div>
                      <div className="mt-0.5 text-descript-800 dark:text-descript-300">{selectedNetwork.policySummary}</div>
                    </div>
                  </div>
                )}
              </div>

              <div>
                <TextField
                  label="Residence"
                  required
                  value={registrationData.residence}
                  onChange={(event) => {
                    setRegistrationData({ residence: event.target.value });
                    setResidenceAvailability(null);
                    setPermanentConfirmed(false);
                  }}
                  hint="3-63 letters, numbers, or single hyphens. This name is reserved permanently in the selected Network."
                  placeholder="northstar-agent"
                  disabled={!selectedNetwork || isNetworksLoading || Boolean(networkError)}
                />
                <div className="mt-2 min-h-5 text-xs" aria-live="polite">
                  {!registrationData.residence.trim() && (
                    <span className="text-base-500">Enter a Residence to check availability.</span>
                  )}
                  {isResidenceCheckPending && (
                    <span className="text-base-500">Checking availability…</span>
                  )}
                  {currentResidenceAvailability?.status === 'available' && currentResidenceAvailability.result && (
                    <span className="font-medium text-identity-700 dark:text-identity-300">
                      Available: {currentResidenceAvailability.result.address}
                    </span>
                  )}
                  {currentResidenceAvailability?.status === 'taken' && (
                    <span className="font-medium text-red-700 dark:text-red-300">
                      {currentResidenceAvailability.result?.reason || 'This Residence is already reserved.'}
                    </span>
                  )}
                  {currentResidenceAvailability?.status === 'invalid' && (
                    <span className="font-medium text-red-700 dark:text-red-300">
                      {currentResidenceAvailability.result?.reason || 'This Residence is not valid.'}
                    </span>
                  )}
                  {currentResidenceAvailability?.status === 'error' && (
                    <span role="alert" className="font-medium text-red-700 dark:text-red-300">
                      Availability could not be confirmed. {currentResidenceAvailability.error}
                    </span>
                  )}
                </div>
              </div>

              <div className="max-w-sm">
                  <label
                    htmlFor="agent-type"
                    className="block text-sm font-medium text-base-700 dark:text-base-200 mb-1.5"
                  >
                    Agent Type
                  </label>
                  <select
                    id="agent-type"
                    value={registrationData.agentType || 'autonomous'}
                    onChange={(e) => setRegistrationData({ agentType: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-base-300 dark:border-base-700 bg-white dark:bg-base-950 text-sm text-base-900 dark:text-base-100"
                  >
                    <option value="autonomous">Autonomous Agent</option>
                    <option value="workflow">Workflow / Orchestrator</option>
                    <option value="worker">Background Worker</option>
                    <option value="custom">Custom</option>
                  </select>
              </div>

              {selectedNetwork && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-900/70 dark:bg-amber-950/30">
                  <div className="text-sm font-semibold text-amber-950 dark:text-amber-100">Residence is permanent</div>
                  <p className="mt-1 text-xs leading-relaxed text-amber-900 dark:text-amber-200">
                    Once registered, this Residence cannot be renamed, transferred, released, or assigned to another agent.
                  </p>
                  <label className="mt-3 flex items-start gap-2.5 text-xs font-medium leading-relaxed text-amber-950 dark:text-amber-100">
                    <input
                      type="checkbox"
                      checked={permanentConfirmed}
                      onChange={(event) => setPermanentConfirmed(event.target.checked)}
                      disabled={currentResidenceAvailability?.status !== 'available'}
                      className="mt-0.5 h-4 w-4 rounded border-amber-400 text-descript-600"
                    />
                    I understand that {currentResidenceAvailability?.result?.address || 'this Residence'} is a permanent identity address.
                  </label>
                </div>
              )}

              <TextField
                label="Capabilities (optional)"
                value={capabilitiesInput}
                onChange={(e) => setCapabilitiesInput(e.target.value)}
                placeholder="api_integration, reconcile, verify"
                hint="Comma-separated capabilities advertised in public metadata."
              />

              <div className="flex items-center justify-between pt-3">
                <Link
                  to="/dashboard"
                  className="text-sm font-medium text-base-600 dark:text-base-400 hover:text-base-900 dark:hover:text-white"
                >
                  Cancel
                </Link>
                <Button
                  type="submit"
                  disabled={
                    !registrationData.agentName.trim() ||
                    Boolean(nameError) ||
                    Boolean(descError) ||
                    isNetworksLoading ||
                    Boolean(networkError) ||
                    currentResidenceAvailability?.status !== 'available' ||
                    !permanentConfirmed
                  }
                  icon={<ArrowRight className="h-4 w-4" />}
                >
                  Continue to Keypair Setup
                </Button>
              </div>
            </form>
          </Card>
        )}

        {step === 'choice' && (
          <Card
            title="Agent Keypair Setup"
            subtitle="How would you like to configure the Ed25519 credential for this agent?"
          >
            <div className="grid sm:grid-cols-2 gap-4 mb-6">
              <button
                type="button"
                onClick={handleChooseGenerate}
                className="p-6 rounded-2xl border-2 border-descript-200 dark:border-descript-800 hover:border-descript-600 dark:hover:border-descript-500 bg-descript-50/40 dark:bg-descript-950/30 text-left transition-all"
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="h-10 w-10 rounded-xl bg-descript-600 text-white flex items-center justify-center">
                    <KeyRound className="h-5 w-5" />
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-identity-100 text-identity-800 dark:bg-identity-950 dark:text-identity-300">
                    Recommended
                  </span>
                </div>
                <h3 className="text-base font-semibold text-base-900 dark:text-white mb-2">
                  Generate New Keypair
                </h3>
                <ul className="text-xs text-base-600 dark:text-base-300 space-y-1.5">
                  <li>Ed25519 keypair generated locally in browser</li>
                  <li>Private key shown once for .pem download</li>
                  <li>Only public key transmitted to Descript</li>
                </ul>
              </button>

              <button
                type="button"
                onClick={handleChooseImport}
                className="p-6 rounded-2xl border-2 border-base-200 dark:border-base-800 hover:border-descript-500 bg-white dark:bg-base-900 text-left transition-all"
              >
                <div className="h-10 w-10 rounded-xl bg-base-100 dark:bg-base-800 text-base-700 dark:text-base-200 flex items-center justify-center mb-3">
                  <Upload className="h-5 w-5" />
                </div>
                <h3 className="text-base font-semibold text-base-900 dark:text-white mb-2">
                  Import Existing Public Key
                </h3>
                <ul className="text-xs text-base-600 dark:text-base-300 space-y-1.5">
                  <li>Use keys generated via Python SDK or KMS</li>
                  <li>Accepts Base64, SPKI PEM, or OpenSSH</li>
                  <li>You retain full custody of the private key</li>
                </ul>
              </button>
            </div>

            <Button
              variant="outline"
              icon={<ArrowLeft className="h-4 w-4" />}
              onClick={() => setStep('details')}
            >
              Back
            </Button>
          </Card>
        )}

        {step === 'generate' && (
          <Card
            title="Your Generated Ed25519 Private Key"
            subtitle="Generated client-side via @noble/ed25519. Never stored on or sent to Descript servers."
          >
            <div className="space-y-5">
              <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 flex items-start gap-3">
                <AlertTriangle className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                <div className="text-xs text-red-800 dark:text-red-200 leading-relaxed">
                  <strong>IMPORTANT:</strong> This is the ONLY time you will see your private key. Download or copy it now. If lost, you will need to rotate credentials.
                </div>
              </div>

              {isGenerating || !keypair ? (
                <div className="py-10 text-center text-sm text-base-500">
                  Generating cryptographic keypair...
                </div>
              ) : (
                <>
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <span className="text-xs font-medium text-base-600 dark:text-base-300">
                        Private Key (PKCS#8 PEM)
                      </span>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={<RefreshCw className="h-3.5 w-3.5" />}
                          onClick={() => {
                            setSavedConfirmed(false);
                            generate();
                          }}
                        >
                          Regenerate
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          icon={<Download className="h-3.5 w-3.5" />}
                          onClick={() => {
                            const slug =
                              registrationData.agentName
                                .toLowerCase()
                                .replace(/[^a-z0-9]+/g, '-') || 'agent';
                            downloadTextFile(`${slug}-ed25519-private.pem`, keypair.privateKeyPem);
                          }}
                        >
                          Download .pem
                        </Button>
                      </div>
                    </div>
                    <div className="p-4 rounded-xl bg-base-950 text-base-100">
                      <SecretRevealRow
                        value={keypair.privateKeyPem}
                        maskedValue={'-----BEGIN PRIVATE KEY-----\n••••••••••••••••••••••••••••••••••••••••••••••••\n-----END PRIVATE KEY-----'}
                        copyLabel="Copy Private Key"
                        copiedMessage="Private key copied"
                        multiline
                        codeClassName="text-base-100 text-xs"
                      />
                    </div>
                  </div>

                  <div className="rounded-xl bg-base-50 dark:bg-base-950 border border-base-200 dark:border-base-800 p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-xs font-medium text-base-500 dark:text-base-400">
                        Public Key (registered on Descript)
                      </span>
                      <div className="flex items-center gap-2">
                        <CopyButton text={keypair.publicKey} label="Copy Public Key" />
                        <CopyButton text={keypair.publicKeyPem} label="Copy PEM" />
                      </div>
                    </div>
                    <div className="font-mono text-xs text-base-800 dark:text-base-200 break-all">
                      {keypair.publicKey}
                    </div>
                    <div className="text-[11px] font-mono text-base-500 dark:text-base-400 pt-1">
                      SHA256 Fingerprint: {formatFingerprint(keypair.fingerprint)}
                    </div>
                  </div>

                  <label className="flex items-center gap-3 p-3.5 rounded-xl border border-base-200 dark:border-base-800 bg-base-50/70 dark:bg-base-950 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={savedConfirmed}
                      onChange={(e) => setSavedConfirmed(e.target.checked)}
                      className="h-4 w-4 rounded border-base-300 text-descript-600"
                    />
                    <span className="text-sm font-medium text-base-800 dark:text-base-200">
                      I have securely saved my private key
                    </span>
                  </label>

                  <div className="flex items-center justify-between pt-2">
                    <Button
                      variant="outline"
                      icon={<ArrowLeft className="h-4 w-4" />}
                      onClick={() => setStep('choice')}
                    >
                      Back
                    </Button>
                    <Button
                      variant="primary"
                      loading={submitting}
                      disabled={!savedConfirmed || !permanentConfirmed}
                      icon={<ShieldCheck className="h-4 w-4" />}
                      onClick={() => handleSubmitRegistration(keypair.publicKey)}
                    >
                      Register Agent
                    </Button>
                  </div>
                </>
              )}
            </div>
          </Card>
        )}

        {step === 'import' && (
          <Card
            title="Import Existing Public Key"
            subtitle="Paste a Base64, SPKI PEM, or OpenSSH Ed25519 public key."
          >
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-base-50 dark:bg-base-950 border border-base-200 dark:border-base-800 text-xs text-base-600 dark:text-base-300 space-y-1 font-mono">
                <div>Base64: MCowBQYDK2VwAyEA... or 32-byte raw base64</div>
                <div>PEM: -----BEGIN PUBLIC KEY----- ...</div>
                <div>OpenSSH: ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAA...</div>
              </div>

              <div>
                <label
                  htmlFor="import-public-key"
                  className="block text-sm font-medium text-base-700 dark:text-base-200 mb-1.5"
                >
                  Public Key
                </label>
                <textarea
                  id="import-public-key"
                  rows={5}
                  value={importText}
                  onChange={(e) => {
                    setImportText(e.target.value);
                    setValidatedImport(null);
                    setImportError(null);
                  }}
                  placeholder="Paste your Ed25519 public key here..."
                  className="w-full p-3.5 rounded-lg border border-base-300 dark:border-base-700 bg-white dark:bg-base-950 font-mono text-xs text-base-900 dark:text-base-100 outline-none focus:border-descript-500"
                />
              </div>

              <div className="flex items-center gap-3">
                <Button variant="outline" onClick={handleValidateImport} disabled={!importText.trim()}>
                  Validate Key
                </Button>
                {validatedImport && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-identity-700 dark:text-identity-400">
                    <CheckCircle2 className="h-4 w-4" />
                    Valid Ed25519 public key
                  </span>
                )}
              </div>

              {importError && <p className="text-xs font-medium text-red-600 dark:text-red-400">{importError}</p>}

              {validatedImport && (
                <div className="p-3.5 rounded-xl bg-base-50 dark:bg-base-950 border border-base-200 dark:border-base-800 text-xs font-mono text-base-700 dark:text-base-300 break-all">
                  <div>Algorithm: Ed25519</div>
                  <div className="mt-1">Fingerprint: {formatFingerprint(validatedImport.fingerprint)}</div>
                </div>
              )}

              <div className="flex items-center justify-between pt-3">
                <Button
                  variant="outline"
                  icon={<ArrowLeft className="h-4 w-4" />}
                  onClick={() => setStep('choice')}
                >
                  Back
                </Button>
                <Button
                  variant="primary"
                  loading={submitting}
                  disabled={!validatedImport}
                  icon={<ShieldCheck className="h-4 w-4" />}
                  onClick={() => validatedImport && handleSubmitRegistration(validatedImport.publicKey)}
                >
                  Register Agent
                </Button>
              </div>
            </div>
          </Card>
        )}

        {step === 'confirmed' && createdAgent && (
          <Card title="Agent Registered">
            <div className="space-y-6">
              <div className="flex items-center gap-3 p-4 rounded-xl bg-identity-50 dark:bg-identity-950/50 border border-identity-200 dark:border-identity-800">
                <CheckCircle2 className="h-6 w-6 text-identity-600 dark:text-identity-400 shrink-0" />
                <div>
                  <div className="font-semibold text-base-900 dark:text-white">
                    {createdAgent.name} is active on {createdAgent.byteNetwork}
                  </div>
                  <p className="text-xs text-base-600 dark:text-base-300 mt-0.5">
                    Canonical Agent ID assigned and Bytecript digital card signed.
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-base-50 dark:bg-base-950 border border-base-200 dark:border-base-800">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-medium text-base-500 dark:text-base-400">
                    Assigned Agent ID
                  </span>
                  <CopyButton text={createdAgent.id} label="Copy Agent ID" />
                </div>
                <div className="font-mono text-sm text-base-900 dark:text-base-100 break-all">
                  {createdAgent.id}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Button onClick={() => navigate(`/agents/${createdAgent.id}`)}>
                  View Bytecript Card
                </Button>
                <Button variant="outline" onClick={() => navigate('/dashboard')}>
                  Back to Dashboard
                </Button>
              </div>
            </div>
          </Card>
        )}
      </div>
    </DashboardLayout>
  );
}
