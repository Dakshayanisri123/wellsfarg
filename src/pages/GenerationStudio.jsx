import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  PlayCircle,
  Dices,
  CheckCircle2,
  XCircle,
  Sparkles,
  Server,
  Table2,
  ShieldCheck,
  Download,
  RefreshCw,
  Info,
} from 'lucide-react';
import { useSynthForge } from '../context/SynthForgeContext';
import { GENERATION_PROFILES } from '../data/templates';
import { generationService } from '../services/generationService';

const OUTPUT_FORMATS = [
  { id: 'CSV', label: 'CSV', note: 'Tabular comma-separated' },
  { id: 'JSON', label: 'JSON', note: 'Structured API / nested objects' },
  { id: 'JSONL', label: 'JSONL', note: 'Streaming / line-delimited events' },
  { id: 'SQL INSERT', label: 'SQL INSERT', note: 'Relational seed script' },
  { id: 'XML', label: 'XML', note: 'Enterprise SOAP / legacy format' },
  { id: 'Parquet', label: 'Parquet (Backend Only)', note: 'Requires FastAPI PyArrow support', backendOnly: true },
];

export default function GenerationStudio() {
  const navigate = useNavigate();
  const {
    useDemoMode,
    savedSchemas,
    activeSchema,
    selectSavedSchema,
    relationships,
    selectedProfileId,
    selectedProfile,
    selectScenarioProfile,
    distributions,
    businessRules,
    anomalies,
    enableAnomalyLedger,
    generationConfig,
    setGenerationConfig,
    recordGenerationRun,
    generatedResult,
    history,
    replayFromHistory,
  } = useSynthForge();

  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [completionInfo, setCompletionInfo] = useState(null);

  const entities = activeSchema?.entities || [];

  const toggleFormat = (fmtId) => {
    setGenerationConfig((prev) => {
      const exists = prev.outputFormats.includes(fmtId);
      const next = exists
        ? prev.outputFormats.filter((f) => f !== fmtId)
        : [...prev.outputFormats, fmtId];
      return { ...prev, outputFormats: next };
    });
  };

  const handleGenerate = async (e) => {
    e.preventDefault();
    if (isGenerating) return;

    setErrorMsg('');
    setCompletionInfo(null);

    if (!generationConfig.datasetName.trim()) {
      setErrorMsg('Please enter a dataset name before generating.');
      return;
    }
    if (entities.length === 0) {
      setErrorMsg('Active schema has no entities. Add at least one entity in Schema Studio.');
      return;
    }
    if (generationConfig.outputFormats.length === 0) {
      setErrorMsg('Select at least one output format (e.g., CSV or JSON).');
      return;
    }

    setIsGenerating(true);
    try {
      const payload = {
        datasetName: generationConfig.datasetName.trim(),
        schema: activeSchema,
        relationships,
        distributions,
        businessRules,
        anomalies,
        scenarioProfile: selectedProfile,
        recordsPerEntity: Number(generationConfig.recordsPerEntity) || 40,
        entityRecordCounts: generationConfig.entityRecordCounts,
        seed: Number(generationConfig.seed) || 42,
        outputFormats: generationConfig.outputFormats,
        preserveIntegrity: generationConfig.preserveIntegrity,
        includeCleanBaseline: generationConfig.includeCleanBaseline,
        enableAnomalyLedger,
      };

      const res = await generationService.generateDataset({ payload, useDemoMode });
      recordGenerationRun(res.data);
      setCompletionInfo({
        source: res.source,
        totalRecords: res.data.validation?.totalRecords || 0,
        validRate: res.data.validation?.validRate ?? 100,
        defects: res.data.anomalyLedger?.length || 0,
      });
    } catch (err) {
      setErrorMsg(
        err.message || 'Dataset generation failed. Verify backend connectivity or switch to Demo Mode.'
      );
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-header-text">
          <h1>Generation Studio</h1>
          <p>
            Configure record volumes, deterministic random seeds, and export formats to synthesize your dataset
          </p>
        </div>
        <div className="page-header-actions">
          <span className={`mode-pill ${useDemoMode ? 'demo' : 'live'}`}>
            {useDemoMode ? <Sparkles size={13} /> : <Server size={13} />}
            {useDemoMode ? 'Demo Mode: Client-Side Engine' : 'Live FastAPI Generation'}
          </span>
        </div>
      </div>

      {useDemoMode && (
        <div className="alert alert-purple">
          <Sparkles size={18} style={{ flexShrink: 0 }} />
          <div>
            <strong>Demo Mode Enabled:</strong> Generation runs locally in-browser using SynthForge’s deterministic seeded PRNG engine. To dispatch jobs to the Python FastAPI service, switch to Live FastAPI in Workspace Settings.
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="alert alert-danger">
          <XCircle size={18} style={{ flexShrink: 0 }} />
          <div>
            <strong>Generation Error:</strong> {errorMsg}
          </div>
        </div>
      )}

      {completionInfo && generatedResult && (
        <div className="alert alert-success">
          <CheckCircle2 size={19} style={{ flexShrink: 0 }} />
          <div className="flex-between" style={{ flex: 1, gap: 12 }}>
            <div>
              <strong>Dataset "{generatedResult.datasetName}" Generated!</strong>{' '}
              ({completionInfo.totalRecords} total records • {completionInfo.validRate}% valid •{' '}
              {completionInfo.defects} traceable defects injected)
            </div>
            <div className="flex-row">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => navigate('/preview')}
              >
                <Table2 size={14} /> View Results in Data Preview
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => navigate('/quality')}
              >
                <ShieldCheck size={14} /> Quality Inspector
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => navigate('/export')}
              >
                <Download size={14} /> Export
              </button>
            </div>
          </div>
        </div>
      )}

      <form onSubmit={handleGenerate} className="grid-main-aside">
        <div className="stack-lg">
          {/* Core Configuration */}
          <div className="card">
            <div className="card-header">
              <div className="card-title-group">
                <h2 className="card-title">Dataset & Scenario Selection</h2>
                <p className="card-subtitle">Verify active schema, scenario profile, and record counts</p>
              </div>
            </div>
            <div className="card-body stack-md">
              <div className="form-grid">
                <div className="form-group">
                  <label className="form-label" htmlFor="gen-dataset-name">Dataset Name</label>
                  <input
                    id="gen-dataset-name"
                    className="form-input"
                    value={generationConfig.datasetName}
                    onChange={(e) =>
                      setGenerationConfig({ ...generationConfig, datasetName: e.target.value })
                    }
                  />
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="gen-schema-select">Selected Schema</label>
                  <select
                    id="gen-schema-select"
                    className="form-select"
                    value={activeSchema.id}
                    onChange={(e) => selectSavedSchema(e.target.value)}
                  >
                    {savedSchemas.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.entities.length} entities)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="gen-profile-select">Scenario Profile</label>
                  <select
                    id="gen-profile-select"
                    className="form-select"
                    value={selectedProfileId}
                    onChange={(e) => selectScenarioProfile(e.target.value)}
                  >
                    {GENERATION_PROFILES.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.validPct}% valid / {p.defectivePct}% defects)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="gen-records-default">Default Records per Entity</label>
                  <input
                    id="gen-records-default"
                    type="number"
                    min="1"
                    max="2000"
                    className="form-input"
                    value={generationConfig.recordsPerEntity}
                    onChange={(e) =>
                      setGenerationConfig({
                        ...generationConfig,
                        recordsPerEntity: Math.max(1, Number(e.target.value) || 1),
                      })
                    }
                  />
                </div>
              </div>

              {/* Per-Entity Record Overrides */}
              {entities.length > 1 && (
                <div className="stack-sm">
                  <div className="form-label">Per-Entity Record Volume Overrides (optional)</div>
                  <div className="grid-3">
                    {entities.map((ent) => (
                      <div key={ent.id} className="form-group">
                        <label className="form-hint mono">{ent.name}</label>
                        <input
                          type="number"
                          min="1"
                          max="2000"
                          className="form-input"
                          placeholder={String(generationConfig.recordsPerEntity)}
                          value={generationConfig.entityRecordCounts[ent.name] ?? ''}
                          onChange={(e) =>
                            setGenerationConfig({
                              ...generationConfig,
                              entityRecordCounts: {
                                ...generationConfig.entityRecordCounts,
                                [ent.name]: e.target.value === '' ? undefined : Number(e.target.value),
                              },
                            })
                          }
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Reproducibility & Seed */}
          <div className="card">
            <div className="card-header">
              <div className="card-title-group">
                <h2 className="card-title">Reproducibility & Random Seed</h2>
                <p className="card-subtitle">Deterministic generation for repeatable QA test suites</p>
              </div>
            </div>
            <div className="card-body stack-md">
              <div className="form-grid">
                <div className="form-group">
                  <label className="form-label" htmlFor="gen-seed">Random Seed</label>
                  <div className="flex-row">
                    <input
                      id="gen-seed"
                      type="number"
                      className="form-input mono"
                      value={generationConfig.seed}
                      onChange={(e) =>
                        setGenerationConfig({ ...generationConfig, seed: Number(e.target.value) || 0 })
                      }
                    />
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() =>
                        setGenerationConfig({
                          ...generationConfig,
                          seed: Math.floor(Math.random() * 90000) + 1000,
                        })
                      }
                    >
                      <Dices size={15} /> Randomize
                    </button>
                  </div>
                </div>

                <div className="stack-sm" style={{ justifyContent: 'center' }}>
                  <label className="checkbox-row">
                    <input
                      type="checkbox"
                      checked={generationConfig.preserveIntegrity}
                      onChange={(e) =>
                        setGenerationConfig({ ...generationConfig, preserveIntegrity: e.target.checked })
                      }
                    />
                    Preserve PK/FK referential integrity on valid rows
                  </label>
                  <label className="checkbox-row">
                    <input
                      type="checkbox"
                      checked={generationConfig.includeCleanBaseline}
                      onChange={(e) =>
                        setGenerationConfig({ ...generationConfig, includeCleanBaseline: e.target.checked })
                      }
                    />
                    Keep clean baseline for Before/After comparison
                  </label>
                </div>
              </div>

              <div className="alert alert-info">
                <Info size={17} style={{ flexShrink: 0 }} />
                <span>
                  Identical schema, scenario configuration, and random seed (<code className="mono">{generationConfig.seed}</code>) always produce bit-for-bit identical synthetic datasets.
                </span>
              </div>
            </div>
          </div>

          {/* Output Formats */}
          <div className="card">
            <div className="card-header">
              <div className="card-title-group">
                <h2 className="card-title">Output Formats</h2>
                <p className="card-subtitle">Select artifact formats generated in Export Center</p>
              </div>
            </div>
            <div className="card-body">
              <div className="grid-3">
                {OUTPUT_FORMATS.map((fmt) => {
                  const selected = generationConfig.outputFormats.includes(fmt.id);
                  const disabled = fmt.backendOnly && useDemoMode;
                  return (
                    <label
                      key={fmt.id}
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: 10,
                        padding: '11px 12px',
                        borderRadius: 9,
                        border: selected ? '1px solid var(--color-primary)' : '1px solid var(--color-border)',
                        background: selected ? 'var(--color-primary-soft)' : 'var(--color-surface)',
                        opacity: disabled ? 0.55 : 1,
                        cursor: disabled ? 'not-allowed' : 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={selected}
                        disabled={disabled}
                        onChange={() => toggleFormat(fmt.id)}
                        style={{ marginTop: 3 }}
                      />
                      <div>
                        <div style={{ fontWeight: 600, fontSize: '0.86rem' }}>{fmt.label}</div>
                        <div className="text-muted" style={{ fontSize: '0.75rem' }}>{fmt.note}</div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Right Summary & Execute Sidebar */}
        <div className="stack-md">
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Execution Summary</h2>
            </div>
            <div className="card-body stack-md">
              <div className="stack-sm" style={{ fontSize: '0.85rem' }}>
                <div className="flex-between">
                  <span className="text-muted">Active Schema</span>
                  <strong>{activeSchema.name}</strong>
                </div>
                <div className="flex-between">
                  <span className="text-muted">Entities</span>
                  <strong>{entities.length}</strong>
                </div>
                <div className="flex-between">
                  <span className="text-muted">Relationships</span>
                  <strong>{relationships.length}</strong>
                </div>
                <div className="flex-between">
                  <span className="text-muted">Scenario Profile</span>
                  <span className="badge badge-blue">{selectedProfile.name}</span>
                </div>
                <div className="flex-between">
                  <span className="text-muted">Enabled Anomaly Rules</span>
                  <strong>{anomalies.filter((a) => a.enabled).length}</strong>
                </div>
                <div className="flex-between">
                  <span className="text-muted">Random Seed</span>
                  <span className="mono">{generationConfig.seed}</span>
                </div>
              </div>

              <button
                type="submit"
                className="btn btn-primary btn-lg"
                style={{ width: '100%' }}
                disabled={isGenerating}
              >
                {isGenerating ? (
                  <>
                    <RefreshCw size={17} /> Generating Synthetic Dataset...
                  </>
                ) : (
                  <>
                    <PlayCircle size={18} /> Generate Dataset
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Replay Generation Panel */}
          <div className="card">
            <div className="card-header">
              <div className="card-title-group">
                <h3 className="card-title">Replay Generation</h3>
                <p className="card-subtitle">Restore schema + seed from a previous run</p>
              </div>
            </div>
            <div className="card-body stack-sm">
              {history.slice(0, 4).map((h) => (
                <div
                  key={h.id}
                  style={{
                    padding: '9px 10px',
                    borderRadius: 8,
                    border: '1px solid var(--color-border)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: '0.82rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {h.datasetName}
                    </div>
                    <div className="text-muted mono" style={{ fontSize: '0.72rem' }}>
                      Seed: {h.seed} • {h.recordCount} rows
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => replayFromHistory(h)}
                  >
                    Load
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
