import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  SlidersHorizontal,
  Bug,
  Plus,
  Trash2,
  ArrowRight,
  Info,
  ShieldAlert,
  BarChart3,
  ListChecks,
  Save,
  CheckCircle2,
} from 'lucide-react';
import { useSynthForge } from '../context/SynthForgeContext';
import {
  GENERATION_PROFILES,
  DISTRIBUTION_TYPES,
  DEFECT_CATALOG,
} from '../data/templates';
import { scenarioService } from '../services/relationshipService';

const LEDGER_SPEC_FIELDS = [
  { name: 'record_id', desc: 'Unique primary key or row index of the affected synthetic record' },
  { name: 'entity', desc: 'Entity / table name where the defect was injected' },
  { name: 'field', desc: 'Specific attribute / column modified' },
  { name: 'defect_type', desc: 'Standardized defect code (e.g. broken_foreign_keys, late_events)' },
  { name: 'original_value', desc: 'Clean baseline value prior to injection (when applicable)' },
  { name: 'modified_value', desc: 'Injected defective or anomalous value written to output' },
  { name: 'injection_reason', desc: 'Scenario profile and injection strategy responsible' },
  { name: 'injection_timestamp', desc: 'ISO-8601 UTC timestamp recorded at generation time' },
];

export default function ScenarioLab() {
  const navigate = useNavigate();
  const {
    activeSchema,
    selectedProfileId,
    selectScenarioProfile,
    validPercent,
    setValidPercent,
    distributions,
    setDistributions,
    businessRules,
    setBusinessRules,
    anomalies,
    setAnomalies,
    enableAnomalyLedger,
    setEnableAnomalyLedger,
    useDemoMode,
    addNotification,
  } = useSynthForge();

  const entities = activeSchema?.entities || [];
  const [activeTab, setActiveTab] = useState('anomalies'); // profiles | distributions | rules | anomalies | ledger
  const [saveNotice, setSaveNotice] = useState('');

  // Distribution editor selection
  const [distEntity, setDistEntity] = useState(entities[0]?.name || '');
  const distEntityObj = entities.find((e) => e.name === distEntity) || entities[0];

  // Cross-field rule creator
  const [ruleEntity, setRuleEntity] = useState(entities[0]?.name || '');
  const [ruleType, setRuleType] = useState('positive');
  const [ruleFieldA, setRuleFieldA] = useState(entities[0]?.fields?.[0]?.name || '');
  const [ruleFieldB, setRuleFieldB] = useState('');
  const [ruleName, setRuleName] = useState('');
  const ruleEntityObj = entities.find((e) => e.name === ruleEntity) || entities[0];

  // Anomaly creator
  const [newDefectEntity, setNewDefectEntity] = useState(entities[0]?.name || '');
  const newDefectEntityObj = entities.find((e) => e.name === newDefectEntity) || entities[0];
  const [newDefectField, setNewDefectField] = useState(entities[0]?.fields?.[0]?.name || '');
  const [newDefectType, setNewDefectType] = useState(DEFECT_CATALOG[0].id);
  const [newDefectMode, setNewDefectMode] = useState('percentage');
  const [newDefectValue, setNewDefectValue] = useState(5);
  const [newDefectMethod, setNewDefectMethod] = useState('random');
  const [newDefectFilter, setNewDefectFilter] = useState('');

  const handleDistributionChange = (entityName, fieldName, key, value) => {
    const mapKey = `${entityName}.${fieldName}`;
    setDistributions((prev) => ({
      ...prev,
      [mapKey]: {
        type: prev[mapKey]?.type || 'Uniform',
        mean: prev[mapKey]?.mean || '',
        stdDev: prev[mapKey]?.stdDev || '',
        step: prev[mapKey]?.step || 1,
        skew: prev[mapKey]?.skew || 2.2,
        weights: prev[mapKey]?.weights || '',
        [key]: value,
      },
    }));
  };

  const handleAddRule = (e) => {
    e.preventDefault();
    if (!ruleEntity || !ruleFieldA) return;
    const autoName =
      ruleName.trim() ||
      (ruleType === 'positive'
        ? `${ruleFieldA} must be positive`
        : ruleType === 'date_after'
        ? `${ruleFieldA} must be after ${ruleFieldB || 'start_date'}`
        : ruleType === 'computed_total'
        ? `${ruleFieldA} must equal quantity * unit_price`
        : `Status governs required ${ruleFieldA}`);

    setBusinessRules((prev) => [
      ...prev,
      {
        id: `rule_${Date.now()}`,
        entity: ruleEntity,
        name: autoName,
        ruleType,
        fieldA: ruleFieldA,
        fieldB: ruleFieldB,
        enabled: true,
      },
    ]);
    setRuleName('');
  };

  const handleAddAnomaly = (e) => {
    e.preventDefault();
    if (!newDefectEntity || !newDefectField) return;
    setAnomalies((prev) => [
      ...prev,
      {
        id: `anom_${Date.now()}`,
        enabled: true,
        entity: newDefectEntity,
        field: newDefectField,
        defectType: newDefectType,
        mode: newDefectMode,
        value: Number(newDefectValue) || 5,
        method: newDefectMethod,
        filter: newDefectFilter,
      },
    ]);
    if (selectedProfileId === 'all_valid') {
      selectScenarioProfile('custom');
    }
  };

  const updateAnomaly = (id, patch) => {
    setAnomalies((prev) => prev.map((a) => (a.id === id ? { ...a, ...patch } : a)));
  };

  const handleSaveScenario = async () => {
    try {
      await scenarioService.saveScenario({
        scenarioConfig: {
          profileId: selectedProfileId,
          validPercent,
          distributions,
          businessRules,
          anomalies,
          enableAnomalyLedger,
        },
        useDemoMode,
      });
      setSaveNotice('Scenario rules and Anomaly Control Center settings saved.');
      addNotification('Scenario Saved', `Profile "${selectedProfileId}" with ${anomalies.filter((a) => a.enabled).length} active anomaly rules.`);
    } catch (err) {
      setSaveNotice(err.message);
    }
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-header-text">
          <h1>Scenario Lab & Anomaly Control Center</h1>
          <p>
            Configure generation profiles, statistical distributions, cross-field business rules, and traceable defect injection
          </p>
        </div>
        <div className="page-header-actions">
          <button type="button" className="btn btn-secondary" onClick={handleSaveScenario}>
            <Save size={15} /> Save Scenario Config
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => navigate('/generation')}
          >
            Next: Generation Studio <ArrowRight size={15} />
          </button>
        </div>
      </div>

      {saveNotice && (
        <div className="alert alert-success">
          <CheckCircle2 size={18} />
          <div>{saveNotice}</div>
        </div>
      )}

      {/* A. Generation Profiles Bar */}
      <div className="card">
        <div className="card-header">
          <div className="card-title-group">
            <h2 className="card-title">
              <SlidersHorizontal size={17} /> Generation Profiles
            </h2>
            <p className="card-subtitle">
              Selecting a profile populates valid/defective quality ratios and default behavior
            </p>
          </div>
          <div className="flex-row">
            <span className="badge badge-green">{validPercent}% Valid</span>
            <span className="badge badge-red">{100 - validPercent}% Defective / Anomalous</span>
          </div>
        </div>
        <div className="card-body">
          <div className="grid-3">
            {GENERATION_PROFILES.map((prof) => {
              const active = prof.id === selectedProfileId;
              return (
                <button
                  key={prof.id}
                  type="button"
                  onClick={() => selectScenarioProfile(prof.id)}
                  style={{
                    textAlign: 'left',
                    padding: '12px 14px',
                    borderRadius: 10,
                    border: active ? '2px solid var(--color-primary)' : '1px solid var(--color-border)',
                    background: active ? 'var(--color-primary-soft)' : 'var(--color-surface)',
                    transition: 'all 150ms ease',
                  }}
                >
                  <div className="flex-between">
                    <strong style={{ fontSize: '0.9rem' }}>{prof.name}</strong>
                    <span className={`badge ${active ? 'badge-blue' : 'badge-neutral'}`}>
                      {prof.validPct}/{prof.defectivePct}
                    </span>
                  </div>
                  <p className="text-muted" style={{ fontSize: '0.77rem', marginTop: 4 }}>
                    {prof.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="tabs-bar">
        <button
          type="button"
          className={`tab-btn ${activeTab === 'anomalies' ? 'active' : ''}`}
          onClick={() => setActiveTab('anomalies')}
        >
          <Bug size={15} /> Anomaly Control Center ({anomalies.filter((a) => a.enabled).length})
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'distributions' ? 'active' : ''}`}
          onClick={() => setActiveTab('distributions')}
        >
          <BarChart3 size={15} /> Field Distributions
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'rules' ? 'active' : ''}`}
          onClick={() => setActiveTab('rules')}
        >
          <ListChecks size={15} /> Cross-Field Business Rules ({businessRules.length})
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'ledger' ? 'active' : ''}`}
          onClick={() => setActiveTab('ledger')}
        >
          <ShieldAlert size={15} /> Anomaly Ledger Config
        </button>
      </div>

      {/* D. Anomaly Control Center */}
      {activeTab === 'anomalies' && (
        <div className="stack-lg">
          <div className="grid-2">
            <div className="card">
              <div className="card-header">
                <h3 className="card-title">Valid vs. Intentionally Defective Split</h3>
              </div>
              <div className="card-body stack-md">
                <div className="flex-between">
                  <span style={{ fontWeight: 600 }}>Target Valid Records: {validPercent}%</span>
                  <span style={{ fontWeight: 600, color: 'var(--color-danger)' }}>
                    Defective / Anomalous: {100 - validPercent}%
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={validPercent}
                  onChange={(e) => {
                    setValidPercent(Number(e.target.value));
                    selectScenarioProfile('custom');
                  }}
                  style={{ width: '100%', accentColor: '#2563eb' }}
                />
                <div className="form-hint">
                  Example: 90% valid / 10% intentionally defective produces 10% traceable QA defects while keeping 90% clean baseline records.
                </div>
              </div>
            </div>

            <div className="alert alert-purple" style={{ alignItems: 'center' }}>
              <Info size={20} style={{ flexShrink: 0 }} />
              <div className="stack-sm">
                <strong>Invalid Data vs. Unusual but Valid Anomalies</strong>
                <div style={{ fontSize: '0.82rem' }}>
                  <strong>Invalid Data</strong> breaks schema or integrity constraints (e.g., null required fields, invalid emails, broken foreign keys) and fails strict validation.
                </div>
                <div style={{ fontSize: '0.82rem' }}>
                  <strong>Unusual but Valid Anomalies</strong> pass schema types yet test pipeline resilience (e.g., late-arriving watermark events, sudden volume spikes, or distribution shifts).
                </div>
              </div>
            </div>
          </div>

          <div className="grid-sidebar-split">
            {/* Add New Defect Injection Rule */}
            <div className="card">
              <div className="card-header">
                <div className="card-title-group">
                  <h3 className="card-title">Configure Defect Rule</h3>
                  <p className="card-subtitle">All 20 synthetic defect & anomaly modes supported</p>
                </div>
              </div>
              <div className="card-body">
                <form onSubmit={handleAddAnomaly} className="stack-sm">
                  <div className="form-group">
                    <label className="form-label">Defect / Anomaly Type</label>
                    <select
                      className="form-select"
                      value={newDefectType}
                      onChange={(e) => setNewDefectType(e.target.value)}
                    >
                      {DEFECT_CATALOG.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.label} ({d.category === 'anomaly' ? 'Unusual Valid' : 'Invalid'})
                        </option>
                      ))}
                    </select>
                    <span className="form-hint">
                      {DEFECT_CATALOG.find((d) => d.id === newDefectType)?.description}
                    </span>
                  </div>

                  <div className="form-group">
                    <label className="form-label">Target Entity</label>
                    <select
                      className="form-select"
                      value={newDefectEntity}
                      onChange={(e) => {
                        const entName = e.target.value;
                        setNewDefectEntity(entName);
                        const ent = entities.find((x) => x.name === entName);
                        setNewDefectField(ent?.fields?.[0]?.name || '');
                      }}
                    >
                      {entities.map((e) => (
                        <option key={e.id} value={e.name}>{e.name}</option>
                      ))}
                    </select>
                  </div>

                  <div className="form-group">
                    <label className="form-label">Target Field</label>
                    <select
                      className="form-select"
                      value={newDefectField}
                      onChange={(e) => setNewDefectField(e.target.value)}
                    >
                      {(newDefectEntityObj?.fields || []).map((f) => (
                        <option key={f.id} value={f.name}>
                          {f.name} ({f.dataType})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="form-grid">
                    <div className="form-group">
                      <label className="form-label">Amount Mode</label>
                      <select
                        className="form-select"
                        value={newDefectMode}
                        onChange={(e) => setNewDefectMode(e.target.value)}
                      >
                        <option value="percentage">Percentage (%)</option>
                        <option value="count">Exact Count</option>
                      </select>
                    </div>
                    <div className="form-group">
                      <label className="form-label">
                        {newDefectMode === 'percentage' ? 'Percentage (%)' : 'Record Count'}
                      </label>
                      <input
                        type="number"
                        min="1"
                        max={newDefectMode === 'percentage' ? 100 : 10000}
                        className="form-input"
                        value={newDefectValue}
                        onChange={(e) => setNewDefectValue(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="form-group">
                    <label className="form-label">Injection Method</label>
                    <select
                      className="form-select"
                      value={newDefectMethod}
                      onChange={(e) => setNewDefectMethod(e.target.value)}
                    >
                      <option value="random">Random Sampling</option>
                      <option value="boundary">Boundary / Head Slice</option>
                      <option value="burst">Burst Cluster</option>
                    </select>
                  </div>

                  <div className="form-group">
                    <label className="form-label">Optional Record Filter</label>
                    <input
                      className="form-input"
                      placeholder="e.g. segment == 'RETAIL'"
                      value={newDefectFilter}
                      onChange={(e) => setNewDefectFilter(e.target.value)}
                    />
                  </div>

                  <button type="submit" className="btn btn-primary" style={{ marginTop: 6 }}>
                    <Plus size={15} /> Add Defect Injection Rule
                  </button>
                </form>
              </div>
            </div>

            {/* Active Anomaly Rules Table */}
            <div className="card">
              <div className="card-header">
                <div className="card-title-group">
                  <h3 className="card-title">Configured Anomaly Rules ({anomalies.length})</h3>
                  <p className="card-subtitle">Toggle, tune percentages, or remove rules</p>
                </div>
              </div>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Enabled</th>
                      <th>Target</th>
                      <th>Defect Type</th>
                      <th>Rate / Count</th>
                      <th>Method</th>
                      <th>Delete</th>
                    </tr>
                  </thead>
                  <tbody>
                    {anomalies.map((rule) => {
                      const meta = DEFECT_CATALOG.find((d) => d.id === rule.defectType);
                      return (
                        <tr key={rule.id}>
                          <td>
                            <label className="switch">
                              <input
                                type="checkbox"
                                checked={rule.enabled}
                                onChange={(e) => updateAnomaly(rule.id, { enabled: e.target.checked })}
                              />
                              <span className="switch-slider" />
                            </label>
                          </td>
                          <td>
                            <div className="mono" style={{ fontWeight: 600 }}>{rule.entity}</div>
                            <div className="text-muted mono" style={{ fontSize: '0.76rem' }}>{rule.field}</div>
                          </td>
                          <td>
                            <span className={`badge ${meta?.category === 'anomaly' ? 'badge-orange' : 'badge-red'}`}>
                              {meta?.label || rule.defectType}
                            </span>
                          </td>
                          <td>
                            <div className="flex-row" style={{ gap: 6 }}>
                              <input
                                type="number"
                                min="1"
                                max="100"
                                className="form-input"
                                style={{ width: 68, padding: '4px 7px' }}
                                value={rule.value}
                                onChange={(e) => updateAnomaly(rule.id, { value: Number(e.target.value) || 1 })}
                              />
                              <span className="text-muted" style={{ fontSize: '0.76rem' }}>
                                {rule.mode === 'count' ? 'rows' : '%'}
                              </span>
                            </div>
                          </td>
                          <td>
                            <select
                              className="form-select"
                              style={{ padding: '4px 8px', fontSize: '0.78rem' }}
                              value={rule.method}
                              onChange={(e) => updateAnomaly(rule.id, { method: e.target.value })}
                            >
                              <option value="random">random</option>
                              <option value="boundary">boundary</option>
                              <option value="burst">burst</option>
                            </select>
                          </td>
                          <td>
                            <button
                              type="button"
                              className="btn btn-danger-outline btn-sm"
                              onClick={() => setAnomalies((prev) => prev.filter((a) => a.id !== rule.id))}
                            >
                              <Trash2 size={13} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* B. Field Distributions */}
      {activeTab === 'distributions' && (
        <div className="card">
          <div className="card-header">
            <div className="card-title-group">
              <h3 className="card-title">Statistical Distribution Configuration</h3>
              <p className="card-subtitle">
                Select Uniform, Normal, Weighted, Sequential, or Skewed generation per field
              </p>
            </div>
            <select
              className="form-select"
              style={{ width: 220 }}
              value={distEntity}
              onChange={(e) => setDistEntity(e.target.value)}
            >
              {entities.map((e) => (
                <option key={e.id} value={e.name}>{e.name}</option>
              ))}
            </select>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Field</th>
                  <th>Data Type</th>
                  <th>Distribution</th>
                  <th>Parameters (Mean / StdDev / Step / Weights)</th>
                </tr>
              </thead>
              <tbody>
                {(distEntityObj?.fields || []).map((field) => {
                  const cfg = distributions[`${distEntityObj.name}.${field.name}`] || {
                    type: 'Uniform',
                    mean: '',
                    stdDev: '',
                    step: 1,
                    skew: 2.2,
                    weights: '',
                  };
                  return (
                    <tr key={field.id}>
                      <td className="mono" style={{ fontWeight: 600 }}>{field.name}</td>
                      <td><span className="badge badge-neutral">{field.dataType}</span></td>
                      <td>
                        <select
                          className="form-select"
                          style={{ width: 160 }}
                          value={cfg.type}
                          onChange={(e) =>
                            handleDistributionChange(distEntityObj.name, field.name, 'type', e.target.value)
                          }
                        >
                          {DISTRIBUTION_TYPES.map((dt) => (
                            <option key={dt} value={dt}>{dt}</option>
                          ))}
                        </select>
                      </td>
                      <td>
                        {cfg.type === 'Normal' && (
                          <div className="flex-row">
                            <input
                              className="form-input"
                              style={{ width: 100 }}
                              placeholder="Mean"
                              value={cfg.mean}
                              onChange={(e) =>
                                handleDistributionChange(distEntityObj.name, field.name, 'mean', e.target.value)
                              }
                            />
                            <input
                              className="form-input"
                              style={{ width: 100 }}
                              placeholder="Std Dev"
                              value={cfg.stdDev}
                              onChange={(e) =>
                                handleDistributionChange(distEntityObj.name, field.name, 'stdDev', e.target.value)
                              }
                            />
                          </div>
                        )}
                        {cfg.type === 'Weighted' && (
                          <input
                            className="form-input"
                            placeholder="Weights e.g. 70, 20, 10"
                            value={cfg.weights}
                            onChange={(e) =>
                              handleDistributionChange(distEntityObj.name, field.name, 'weights', e.target.value)
                            }
                          />
                        )}
                        {cfg.type === 'Sequential' && (
                          <input
                            type="number"
                            className="form-input"
                            style={{ width: 120 }}
                            placeholder="Step (1)"
                            value={cfg.step}
                            onChange={(e) =>
                              handleDistributionChange(distEntityObj.name, field.name, 'step', e.target.value)
                            }
                          />
                        )}
                        {cfg.type === 'Skewed' && (
                          <input
                            type="number"
                            step="0.2"
                            className="form-input"
                            style={{ width: 120 }}
                            placeholder="Skew (2.2)"
                            value={cfg.skew}
                            onChange={(e) =>
                              handleDistributionChange(distEntityObj.name, field.name, 'skew', e.target.value)
                            }
                          />
                        )}
                        {cfg.type === 'Uniform' && (
                          <span className="text-muted" style={{ fontSize: '0.8rem' }}>
                            Equal probability across configured min/max bounds
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* C. Cross-field business rules */}
      {activeTab === 'rules' && (
        <div className="grid-sidebar-split">
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Add Cross-Field Business Rule</h3>
            </div>
            <div className="card-body">
              <form onSubmit={handleAddRule} className="stack-sm">
                <div className="form-group">
                  <label className="form-label">Entity</label>
                  <select
                    className="form-select"
                    value={ruleEntity}
                    onChange={(e) => {
                      const n = e.target.value;
                      setRuleEntity(n);
                      const ent = entities.find((x) => x.name === n);
                      setRuleFieldA(ent?.fields?.[0]?.name || '');
                    }}
                  >
                    {entities.map((e) => (
                      <option key={e.id} value={e.name}>{e.name}</option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">Rule Template</label>
                  <select
                    className="form-select"
                    value={ruleType}
                    onChange={(e) => setRuleType(e.target.value)}
                  >
                    <option value="positive">Amount / Value must be positive (&gt; 0)</option>
                    <option value="date_after">End date must be after start date</option>
                    <option value="computed_total">Total = Quantity × Unit Price</option>
                    <option value="conditional_required">Status makes field required</option>
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">Primary Field</label>
                  <select
                    className="form-select"
                    value={ruleFieldA}
                    onChange={(e) => setRuleFieldA(e.target.value)}
                  >
                    {(ruleEntityObj?.fields || []).map((f) => (
                      <option key={f.id} value={f.name}>{f.name}</option>
                    ))}
                  </select>
                </div>

                {ruleType !== 'positive' && (
                  <div className="form-group">
                    <label className="form-label">Dependent / Reference Field</label>
                    <select
                      className="form-select"
                      value={ruleFieldB}
                      onChange={(e) => setRuleFieldB(e.target.value)}
                    >
                      <option value="">Select field...</option>
                      {(ruleEntityObj?.fields || []).map((f) => (
                        <option key={f.id} value={f.name}>{f.name}</option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="form-group">
                  <label className="form-label">Rule Description</label>
                  <input
                    className="form-input"
                    placeholder="Optional custom label"
                    value={ruleName}
                    onChange={(e) => setRuleName(e.target.value)}
                  />
                </div>

                <button type="submit" className="btn btn-primary" style={{ marginTop: 6 }}>
                  <Plus size={15} /> Add Business Rule
                </button>
              </form>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Active Cross-Field Rules ({businessRules.length})</h3>
            </div>
            {businessRules.length === 0 ? (
              <div className="empty-state">
                <p>No cross-field business rules configured for this scenario.</p>
              </div>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Enabled</th>
                      <th>Entity</th>
                      <th>Rule</th>
                      <th>Fields</th>
                      <th>Remove</th>
                    </tr>
                  </thead>
                  <tbody>
                    {businessRules.map((br) => (
                      <tr key={br.id}>
                        <td>
                          <label className="switch">
                            <input
                              type="checkbox"
                              checked={br.enabled}
                              onChange={(e) =>
                                setBusinessRules((prev) =>
                                  prev.map((r) => (r.id === br.id ? { ...r, enabled: e.target.checked } : r))
                                )
                              }
                            />
                            <span className="switch-slider" />
                          </label>
                        </td>
                        <td className="mono">{br.entity}</td>
                        <td style={{ fontWeight: 600 }}>{br.name}</td>
                        <td className="mono">
                          {br.fieldA}
                          {br.fieldB ? ` ↔ ${br.fieldB}` : ''}
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-danger-outline btn-sm"
                            onClick={() => setBusinessRules((prev) => prev.filter((r) => r.id !== br.id))}
                          >
                            <Trash2 size={13} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* E. Anomaly Ledger Configuration */}
      {activeTab === 'ledger' && (
        <div className="card">
          <div className="card-header">
            <div className="card-title-group">
              <h3 className="card-title">Anomaly Ledger Traceability Configuration</h3>
              <p className="card-subtitle">
                Every deliberately injected defect is logged so Quality Inspector separates expected test defects from unexpected failures
              </p>
            </div>
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={enableAnomalyLedger}
                onChange={(e) => setEnableAnomalyLedger(e.target.checked)}
              />
              Enable Anomaly Ledger Audit Trail
            </label>
          </div>
          <div className="card-body stack-md">
            <div className="alert alert-info">
              <Info size={18} />
              <div>
                When enabled, SynthForge produces <code className="mono">anomaly_ledger.csv</code> alongside your datasets so QA pipelines can verify 100% defect detection recall.
              </div>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Recorded Ledger Field</th>
                    <th>Purpose & Traceability Role</th>
                  </tr>
                </thead>
                <tbody>
                  {LEDGER_SPEC_FIELDS.map((lf) => (
                    <tr key={lf.name}>
                      <td className="mono" style={{ fontWeight: 600 }}>{lf.name}</td>
                      <td>{lf.desc}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
