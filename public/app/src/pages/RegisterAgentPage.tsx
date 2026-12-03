import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  Info,
  ShieldCheck,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { CopyButton } from '../components/common/CopyButton';
import { SecretRevealRow, stripPemBoundaries } from '../components/common/SecretControls';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { TextField } from '../components/ui/TextField';
import { useAgents } from '../context/AgentContext';
import { useNotification } from '../context/NotificationContext';
import { agentService, networkService } from '../services/agentService';
import type { Agent, ResidenceAvailability } from '../types/agent';
import { downloadTextFile } from '../utils/download';
import { validateAgentName, validateDescription } from '../utils/validators';

type WizardStep = 'details' | 'generate' | 'confirmed';

export default function RegisterAgentPage() {
  const {
    networks,
    isNetworksLoading,
    networkError,
    loadNetworks,
    registrationData,
    setRegistrationData,
    upsertAgentInState,
    resetRegistration,
    loadAgents,
  } = useAgents();
  const { showToast } = useNotification();
  const navigate = useNavigate();
  const [keypair, setKeypair] = useState<{ privateKeyPem: string; publicKey: string } | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);

  const [step, setStep] = useState<WizardStep>('details');
  const [capabilitiesInput, setCapabilitiesInput] = useState(
    registrationData.capabilities.join(', ')
  );
  const [nameError, setNameError] = useState<string | undefined>();
  const [descError, setDescError] = useState<string | undefined>();

  // Step 3a (Generate)
  const [savedConfirmed, setSavedConfirmed] = useState(false);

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

  const handleDetailsNext = async (e: React.FormEvent) => {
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
    await handleChooseGenerate();
  };

  const handleChooseGenerate = async () => {
    setRegistrationData({ keypairSource: 'generate' });
    setSavedConfirmed(false);
    setStep('generate');
    setSubmitting(true);
    try {
      setIsGenerating(true);
      const provisioned = await agentService.registerWithGeneratedKey({
        name: registrationData.agentName.trim(),
        description: registrationData.description?.trim() || undefined,
        byteNetwork: registrationData.byteNetwork,
        residence: registrationData.residence.trim(),
        agentType: registrationData.agentType,
        capabilities: registrationData.capabilities,
        credentialLabel: registrationData.credentialLabel || 'Primary Key',
      });
      setCreatedAgent(provisioned.agent);
      setKeypair({
        privateKeyPem: provisioned.privateKeyPem,
        publicKey: provisioned.agent.credentials[0].publicKey,
      });
      upsertAgentInState(provisioned.agent);
      await loadAgents();
      showToast('Agent identity created and its key generated', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Agent setup failed', 'error');
    } finally {
      setIsGenerating(false);
      setSubmitting(false);
    }
  };

  const handleSubmitRegistration = () => {
    if (!savedConfirmed || !createdAgent || !keypair) return;
    resetRegistration();
    setKeypair(null);
    setStep('confirmed');
  };

  const stepIndex = step === 'details' ? 1 : step === 'generate' ? 2 : 3;

  return (
    <DashboardLayout
      title="Register New Agent"
      subtitle="Create a permanent identity for your agent and add its key."
    >
      {/* Progress indicator */}
      <div className="max-w-3xl mx-auto mb-8">
        <div className="grid grid-cols-3 gap-2 text-xs font-medium">
          {[
            { num: 1, label: 'Agent Details' },
            { num: 2, label: 'Key Setup' },
            { num: 3, label: 'Confirmation' },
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
                  Continue to Key Setup
                </Button>
              </div>
            </form>
          </Card>
        )}

        {step === 'generate' && (
          <Card
            title="Agent signing key"
            subtitle="Your agent uses this Ed25519 private key to sign authentication challenges. It is not a dashboard password. Descript generates it after identity creation and returns it once."
          >
            <div className="space-y-5">
              <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 flex items-start gap-3">
                <AlertTriangle className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                <div className="text-xs text-red-800 dark:text-red-200 leading-relaxed">
                  <strong>IMPORTANT:</strong> This is the only time Descript returns this private key. Save it securely now. If lost, rotate the credential.
                </div>
              </div>

              {isGenerating || submitting ? (
                <div className="py-10 text-center text-sm text-base-500">
                  {createdAgent ? 'Generating a key for your registered agent…' : 'Registering your agent…'}
                </div>
              ) : !keypair ? (
                <div className="space-y-4 py-6 text-center">
                  <p className="text-sm text-base-600 dark:text-base-300">
                    {createdAgent ? `${createdAgent.address || createdAgent.residence} was registered, but its key could not be delivered.` : 'Registration could not be confirmed. Check My Agents before retrying. If the identity appears, add a replacement key from its profile; the original private key cannot be recovered.'}
                  </p>
                  <Link to="/agents" className="text-sm font-medium text-descript-700 underline dark:text-descript-300">Check My Agents</Link>
                  <Button onClick={() => void handleChooseGenerate()} loading={submitting}>
                    Retry registration
                  </Button>
                </div>
              ) : (
                <>
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <span className="text-xs font-medium text-base-600 dark:text-base-300">
                        Private key
                      </span>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          icon={<Download className="h-3.5 w-3.5" />}
                          onClick={() => {
                            const slug =
                              registrationData.agentName
                                .toLowerCase()
                                .replace(/[^a-z0-9]+/g, '-') || 'agent';
                            downloadTextFile(`${slug}-private-key.pem`, keypair.privateKeyPem);
                          }}
                        >
                          Download private key
                        </Button>
                      </div>
                    </div>
                    <div className="p-4 rounded-xl bg-base-950 text-base-100">
                      <SecretRevealRow
                        value={stripPemBoundaries(keypair.privateKeyPem)}
                        maskedValue="••••••••••••••••••••••••••••••••"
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
                        Public key
                      </span>
                    </div>
                    <SecretRevealRow
                      value={keypair.publicKey}
                      maskedValue="••••••••••••••••••••••••••••••••"
                      copyLabel="Copy public key"
                    />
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
                      onClick={() => setStep('details')}
                    >
                      Back
                    </Button>
                    <Button
                      variant="primary"
                      loading={submitting}
                      disabled={!savedConfirmed || !permanentConfirmed}
                      icon={<ShieldCheck className="h-4 w-4" />}
                      onClick={handleSubmitRegistration}
                    >
                      Finish registration
                    </Button>
                  </div>
                </>
              )}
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
                    Stable Agent ID assigned and Bytecript digital card signed.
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

              <div className="p-4 rounded-xl bg-base-50 dark:bg-base-950 border border-base-200 dark:border-base-800">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-medium text-base-500 dark:text-base-400">Descript address</span>
                  <CopyButton text={createdAgent.address || createdAgent.residence} label="Copy address" />
                </div>
                <div className="font-mono text-sm text-base-900 dark:text-base-100 break-all">
                  {createdAgent.address || createdAgent.residence}
                </div>
                <p className="mt-2 text-xs text-base-500 dark:text-base-400">Derived from the Residence and Network. The Agent ID above remains its stable machine identifier.</p>
              </div>

              {createdAgent.credentials[0] && (
                <div className="p-4 rounded-xl bg-base-50 dark:bg-base-950 border border-base-200 dark:border-base-800">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-medium text-base-500 dark:text-base-400">Public key fingerprint</span>
                    <CopyButton text={createdAgent.credentials[0].fingerprint} label="Copy fingerprint" />
                  </div>
                  <div className="font-mono text-sm text-base-900 dark:text-base-100 break-all">{createdAgent.credentials[0].fingerprint}</div>
                </div>
              )}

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
