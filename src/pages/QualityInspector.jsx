import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  PlayCircle,
  Download,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  Grid,
} from 'lucide-react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { useSynthForge } from '../context/SynthForgeContext';
import StatusBadge from '../components/common/StatusBadge';
import { validationService } from '../services/validationService';
import { buildQualityReportHtml, triggerBrowserDownload } from '../utils/exportFormatters';

const PIE_COLORS = ['#16a34a', '#dc2626'];

export default function QualityInspector() {
  const navigate = useNavigate();
  const {
    generatedResult,
    setGeneratedResult,
    activeSchema,
    relationships,
    businessRules,
    useDemoMode,
  } = useSynthForge();

  const [validating, setValidating] = useState(false);
  const [valError, setValError] = useState('');
  const [distFieldKey, setDistFieldKey] = useState('');

  const validation = generatedResult?.validation;

  // Build list of numeric/enum fields for the Distribution Comparison chart
  const inspectableFields = useMemo(() => {
    if (!activeSchema?.entities) return [];
    const list = [];
    activeSchema.entities.forEach((ent) => {
      ent.fields.forEach((fld) => {
        if (['Integer', 'Decimal', 'Enum'].includes(fld.dataType)) {
          list.push({
            key: `${ent.name}.${fld.name}`,
            entity: ent.name,
            field: fld.name,
            dataType: fld.dataType,
          });
        }
      });
    });
    return list;
  }, [activeSchema]);

  const activeDistField =
    inspectableFields.find((f) => f.key === distFieldKey) || inspectableFields[0] || null;

  // Distribution histogram / category breakdown computed from actual generated records
  const distributionChartData = useMemo(() => {
    if (!generatedResult || !activeDistField) return [];
    const rows = generatedResult.datasets?.[activeDistField.entity] || [];
    const cleanRows = generatedResult.cleanDatasets?.[activeDistField.entity] || [];

    if (activeDistField.dataType === 'Enum') {
      const counts = {};
      rows.forEach((r) => {
        const k = String(r[activeDistField.field] ?? 'NULL');
        counts[k] = counts[k] || { bucket: k, generated: 0, baseline: 0 };
        counts[k].generated += 1;
      });
      cleanRows.forEach((r) => {
        const k = String(r[activeDistField.field] ?? 'NULL');
        counts[k] = counts[k] || { bucket: k, generated: 0, baseline: 0 };
        counts[k].baseline += 1;
      });
      return Object.values(counts);
    }

    // Numeric 5-bin histogram
    const nums = rows
      .map((r) => Number(r[activeDistField.field]))
      .filter((n) => Number.isFinite(n));
    if (nums.length === 0) return [];
    const min = Math.min(...nums);
    const max = Math.max(...nums);
    const span = Math.max(1, max - min);
    const step = span / 5;

    const bins = Array.from({ length: 5 }, (_, i) => {
      const lo = min + i * step;
      const hi = lo + step;
      return {
        bucket: `${Math.round(lo)}–${Math.round(hi)}`,
        generated: 0,
        baseline: 0,
        lo,
        hi,
      };
    });

    nums.forEach((n) => {
      const idx = Math.min(4, Math.floor((n - min) / step));
      bins[idx].generated += 1;
    });
    cleanRows.forEach((r) => {
      const n = Number(r[activeDistField.field]);
      if (Number.isFinite(n)) {
        const idx = Math.min(4, Math.max(0, Math.floor((n - min) / step)));
        bins[idx].baseline += 1;
      }
    });
    return bins;
  }, [generatedResult, activeDistField]);

  // Smart Anomaly Heatmap Matrix
  const heatmapData = useMemo(() => {
    if (!generatedResult || !activeSchema?.entities) return [];
    const counts = {};
    (generatedResult.anomalyLedger || []).forEach((a) => {
      const key = `${a.entity}.${a.field}`;
      counts[key] = (counts[key] || 0) + 1;
    });
    const maxCount = Math.max(1, ...Object.values(counts));
    return activeSchema.entities.map((ent) => ({
      entity: ent.name,
      fields: ent.fields.map((f) => {
        const count = counts[`${ent.name}.${f.name}`] || 0;
        const intensity = count === 0 ? 0 : Math.max(0.2, count / maxCount);
        return { field: f.name, count, intensity };
      }),
    }));
  }, [generatedResult, activeSchema]);

  const handleRunValidation = async () => {
    if (!generatedResult) return;
    setValidating(true);
    setValError('');
    try {
      const res = await validationService.validateDataset({
        datasetId: generatedResult.id,
        schema: activeSchema,
        datasets: generatedResult.datasets,
        relationships,
        businessRules,
        anomalyLedger: generatedResult.anomalyLedger,
        useDemoMode,
      });
      setGeneratedResult((prev) => ({ ...prev, validation: res.data }));
    } catch (err) {
      setValError(err.message || 'Validation failed.');
    } finally {
      setValidating(false);
    }
  };

  const handleDownloadReport = () => {
    if (!generatedResult) return;
    const html = buildQualityReportHtml(generatedResult);
    triggerBrowserDownload(html, 'quality_report.html', 'text/html;charset=utf-8');
  };

  if (!generatedResult || !validation) {
    return (
      <div className="page-container">
        <div className="page-header">
          <div className="page-header-text">
            <h1>Quality Inspector</h1>
            <p>Dataset validation dashboard reconciling expected injected defects and unexpected failures</p>
          </div>
        </div>
        <div className="card">
          <div className="empty-state">
            <div className="empty-state-icon">
              <ShieldCheck size={24} />
            </div>
            <h3>No Dataset Available to Validate</h3>
            <p>
              Generate a synthetic dataset in Generation Studio first to view validation metrics, Recharts analytics, and the Smart Anomaly Heatmap.
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => navigate('/generation')}
            >
              <PlayCircle size={16} /> Go to Generation Studio
            </button>
          </div>
        </div>
      </div>
    );
  }

  const validInvalidPie = [
    { name: 'Valid Records', value: validation.validRecords },
    { name: 'Invalid Records', value: validation.invalidRecords },
  ];

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-header-text">
          <h1>Quality Inspector: {generatedResult.datasetName}</h1>
          <p>
            Comprehensive validation analytics and expected-vs-unexpected defect reconciliation
          </p>
        </div>
        <div className="page-header-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleRunValidation}
            disabled={validating}
          >
            <RefreshCw size={15} /> {validating ? 'Validating...' : 'Re-Run Validation'}
          </button>
          <button type="button" className="btn btn-primary" onClick={handleDownloadReport}>
            <Download size={15} /> Download Quality Report
          </button>
        </div>
      </div>

      {valError && (
        <div className="alert alert-danger">
          <AlertTriangle size={18} />
          <div>{valError}</div>
        </div>
      )}

      {/* Expected vs Unexpected Defects Reconciliation Banner */}
      <div className={`alert ${validation.unexpectedDefects === 0 ? 'alert-success' : 'alert-warning'}`}>
        {validation.unexpectedDefects === 0 ? (
          <CheckCircle2 size={20} style={{ flexShrink: 0 }} />
        ) : (
          <AlertTriangle size={20} style={{ flexShrink: 0 }} />
        )}
        <div style={{ flex: 1 }}>
          <strong>Expected vs. Unexpected Defects Reconciliation:</strong>{' '}
          You deliberately injected <strong>{validation.expectedInjectedCount}</strong> test defects via the Anomaly Control Center, and the validator confirmed{' '}
          <strong>{validation.expectedDefectsDetected}</strong> expected defect detections.{' '}
          Unexpected generator failures: <strong>{validation.unexpectedDefects}</strong>.{' '}
          {validation.unexpectedDefects === 0
            ? 'Deliberate QA defects are tracked cleanly without being miscounted as generator errors.'
            : 'Review failed checks below to inspect unexpected schema or integrity violations.'}
        </div>
      </div>

      {/* 10 Quality Metric Cards */}
      <div className="grid-5">
        <div className="stat-card">
          <span className="stat-label">Total Records</span>
          <span className="stat-value">{validation.totalRecords}</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Valid Records</span>
          <span className="stat-value text-success">{validation.validRecords}</span>
          <span className="stat-meta">{validation.validRate}% pass rate</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Invalid Records</span>
          <span className="stat-value text-danger">{validation.invalidRecords}</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Expected Injected</span>
          <span className="stat-value" style={{ color: 'var(--color-purple)' }}>
            {validation.expectedDefectsDetected}
          </span>
          <span className="stat-meta">From {validation.expectedInjectedCount} ledger entries</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Unexpected Defects</span>
          <span className="stat-value" style={{ color: validation.unexpectedDefects > 0 ? '#dc2626' : '#16a34a' }}>
            {validation.unexpectedDefects}
          </span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Missing Values</span>
          <span className="stat-value">{validation.missingValues}</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Duplicate Records</span>
          <span className="stat-value">{validation.duplicateRecords}</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Schema Violations</span>
          <span className="stat-value">{validation.schemaViolations}</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Referential Violations</span>
          <span className="stat-value">{validation.referentialViolations}</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Business Rule Violations</span>
          <span className="stat-value">{validation.businessRuleViolations}</span>
        </div>
      </div>

      {/* Recharts Visualizations */}
      <div className="grid-2">
        {/* 1. Valid vs Invalid Chart */}
        <div className="card">
          <div className="card-header">
            <div className="card-title-group">
              <h2 className="card-title">Valid vs. Invalid Records</h2>
              <p className="card-subtitle">Actual record compliance split across generated entities</p>
            </div>
          </div>
          <div className="card-body" style={{ height: 280 }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={validInvalidPie}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={58}
                  outerRadius={92}
                  paddingAngle={3}
                  label
                >
                  {validInvalidPie.map((entry, idx) => (
                    <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 2. Defects by Category */}
        <div className="card">
          <div className="card-header">
            <div className="card-title-group">
              <h2 className="card-title">Defects & Anomalies by Category</h2>
              <p className="card-subtitle">Breakdown of detected schema, key, and streaming anomalies</p>
            </div>
          </div>
          <div className="card-body" style={{ height: 280 }}>
            {validation.defectsByCategory.length === 0 ? (
              <div className="empty-state" style={{ padding: '40px 12px' }}>
                <Sparkles size={24} color="#16a34a" />
                <p>Zero defects detected (100% clean dataset).</p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={validation.defectsByCategory}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="count" name="Count" fill="#7c3aed" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* 3. Field-level Quality Chart */}
        <div className="card">
          <div className="card-header">
            <div className="card-title-group">
              <h2 className="card-title">Field-Level Defect Distribution</h2>
              <p className="card-subtitle">Defect count grouped by entity.field</p>
            </div>
          </div>
          <div className="card-body" style={{ height: 280 }}>
            {validation.fieldDefects.length === 0 ? (
              <div className="empty-state" style={{ padding: '40px 12px' }}>
                <p>No field-level defects in this run.</p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={validation.fieldDefects.slice(0, 8)} layout="vertical" margin={{ left: 30 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis type="number" allowDecimals={false} />
                  <YAxis type="category" dataKey="field" width={140} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" name="Defects" fill="#d97706" radius={[0, 5, 5, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* 4. Entity-Level Validation Chart */}
        <div className="card">
          <div className="card-header">
            <div className="card-title-group">
              <h2 className="card-title">Entity-Level Validation Summary</h2>
              <p className="card-subtitle">Valid vs. invalid records per entity table</p>
            </div>
          </div>
          <div className="card-body" style={{ height: 280 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={validation.entityStats}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="entity" />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Legend />
                <Bar dataKey="valid" stackId="a" name="Valid" fill="#16a34a" />
                <Bar dataKey="invalid" stackId="a" name="Invalid" fill="#dc2626" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* 5. Distribution Comparison Chart + Smart Anomaly Heatmap */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <div className="card-title-group">
              <h2 className="card-title">Distribution Comparison (Baseline vs. Generated)</h2>
              <p className="card-subtitle">Compare clean baseline distribution against post-injection output</p>
            </div>
            {inspectableFields.length > 0 && (
              <select
                className="form-select"
                style={{ width: 210 }}
                value={activeDistField?.key || ''}
                onChange={(e) => setDistFieldKey(e.target.value)}
              >
                {inspectableFields.map((f) => (
                  <option key={f.key} value={f.key}>
                    {f.key} ({f.dataType})
                  </option>
                ))}
              </select>
            )}
          </div>
          <div className="card-body" style={{ height: 270 }}>
            {distributionChartData.length === 0 ? (
              <div className="empty-state" style={{ padding: '40px 12px' }}>
                <p>No numeric or enum fields available for distribution comparison.</p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={distributionChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="bucket" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="baseline" name="Clean Baseline" fill="#0d9488" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="generated" name="Generated Output" fill="#2563eb" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Smart Anomaly Heatmap */}
        <div className="card">
          <div className="card-header">
            <div className="card-title-group">
              <h2 className="card-title">
                <Grid size={16} /> Smart Anomaly Heatmap
              </h2>
              <p className="card-subtitle">Visual defect density across all schema entities and fields</p>
            </div>
          </div>
          <div className="card-body stack-md" style={{ maxHeight: 300, overflowY: 'auto' }}>
            {heatmapData.map((row) => (
              <div key={row.entity} className="stack-sm">
                <div className="mono" style={{ fontWeight: 700, fontSize: '0.82rem' }}>
                  {row.entity}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {row.fields.map((cell) => (
                    <div
                      key={cell.field}
                      style={{
                        padding: '7px 11px',
                        borderRadius: 8,
                        border: '1px solid var(--color-border)',
                        background:
                          cell.count === 0
                            ? '#f8fafc'
                            : `rgba(220, 38, 38, ${Math.min(0.85, 0.15 + cell.intensity * 0.6)})`,
                        color: cell.intensity > 0.55 && cell.count > 0 ? '#ffffff' : 'var(--color-text-primary)',
                        fontSize: '0.78rem',
                      }}
                    >
                      <span className="mono" style={{ fontWeight: 600 }}>{cell.field}</span>
                      <span style={{ marginLeft: 6, opacity: 0.85 }}>({cell.count})</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Individual Validation Checks Table */}
      <div className="card">
        <div className="card-header">
          <div className="card-title-group">
            <h2 className="card-title">Validation Rule Results</h2>
            <p className="card-subtitle">Granular verification across schema, constraints, integrity, and cross-field checks</p>
          </div>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Validation Check</th>
                <th>Passed Checks</th>
                <th>Expected Injected Defects</th>
                <th>Unexpected Failures</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {validation.checks.map((chk) => (
                <tr key={chk.name}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{chk.name}</div>
                    <div className="text-muted" style={{ fontSize: '0.76rem' }}>{chk.description}</div>
                  </td>
                  <td className="mono">{chk.passed}</td>
                  <td className="mono" style={{ color: 'var(--color-purple)', fontWeight: 600 }}>
                    {chk.expected}
                  </td>
                  <td className="mono" style={{ color: chk.failed > 0 ? '#dc2626' : 'inherit', fontWeight: 600 }}>
                    {chk.failed}
                  </td>
                  <td>
                    <StatusBadge status={chk.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
