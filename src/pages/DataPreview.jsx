import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Table2,
  Search,
  ArrowUpDown,
  PlayCircle,
  AlertCircle,
  AlertTriangle,
  Eye,
  GitCompare,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { useSynthForge } from '../context/SynthForgeContext';
import Modal from '../components/common/Modal';
import StatusBadge from '../components/common/StatusBadge';

export default function DataPreview() {
  const navigate = useNavigate();
  const { generatedResult, activeSchema } = useSynthForge();

  const entityNames = useMemo(
    () => (generatedResult ? Object.keys(generatedResult.datasets || {}) : []),
    [generatedResult]
  );

  const [selectedEntity, setSelectedEntity] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [validityFilter, setValidityFilter] = useState('all'); // all | valid | invalid
  const [anomalyFilter, setAnomalyFilter] = useState('all'); // all | anomalous | clean
  const [columnFilterName, setColumnFilterName] = useState('');
  const [columnFilterValue, setColumnFilterValue] = useState('');
  const [sortField, setSortField] = useState('');
  const [sortDir, setSortDir] = useState('asc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [compareMode, setCompareMode] = useState(false);

  const [selectedCellDefect, setSelectedCellDefect] = useState(null);
  const [selectedRecordModal, setSelectedRecordModal] = useState(null);

  const activeEntityName = entityNames.includes(selectedEntity)
    ? selectedEntity
    : entityNames[0] || '';

  const entitySchema = activeSchema?.entities?.find((e) => e.name === activeEntityName);

  const rawRows = useMemo(
    () => (generatedResult?.datasets?.[activeEntityName] || []).map((row, idx) => ({ row, idx })),
    [generatedResult, activeEntityName]
  );

  const columns = useMemo(() => {
    if (entitySchema?.fields?.length > 0) {
      const schemaCols = entitySchema.fields.map((f) => ({ name: f.name, dataType: f.dataType }));
      // Include drift column if present
      const hasDrift = rawRows.some(({ row }) => '__unexpected_drift_col' in row);
      if (hasDrift) schemaCols.push({ name: '__unexpected_drift_col', dataType: 'Drift' });
      return schemaCols;
    }
    if (rawRows.length > 0) {
      return Object.keys(rawRows[0].row).map((k) => ({ name: k, dataType: 'Auto' }));
    }
    return [];
  }, [entitySchema, rawRows]);

  const filteredRows = useMemo(() => {
    if (!generatedResult) return [];
    let list = rawRows.filter(({ row, idx }) => {
      const rowKey = `${activeEntityName}::${idx}`;
      const flags = generatedResult.rowFlags?.[rowKey] || { valid: true, hasAnomaly: false };

      if (validityFilter === 'valid' && !flags.valid) return false;
      if (validityFilter === 'invalid' && flags.valid) return false;
      if (anomalyFilter === 'anomalous' && !flags.hasAnomaly) return false;
      if (anomalyFilter === 'clean' && flags.hasAnomaly) return false;

      if (columnFilterName && columnFilterValue.trim()) {
        const cellStr = String(row[columnFilterName] ?? '').toLowerCase();
        if (!cellStr.includes(columnFilterValue.trim().toLowerCase())) return false;
      }

      if (searchTerm.trim()) {
        const q = searchTerm.trim().toLowerCase();
        const hit = Object.values(row).some((v) =>
          String(v ?? '').toLowerCase().includes(q)
        );
        if (!hit) return false;
      }
      return true;
    });

    if (sortField) {
      list = [...list].sort((a, b) => {
        const va = a.row[sortField];
        const vb = b.row[sortField];
        if (va === vb) return 0;
        if (va === null || va === undefined) return 1;
        if (vb === null || vb === undefined) return -1;
        if (typeof va === 'number' && typeof vb === 'number') {
          return sortDir === 'asc' ? va - vb : vb - va;
        }
        return sortDir === 'asc'
          ? String(va).localeCompare(String(vb))
          : String(vb).localeCompare(String(va));
      });
    }
    return list;
  }, [
    generatedResult,
    rawRows,
    activeEntityName,
    validityFilter,
    anomalyFilter,
    columnFilterName,
    columnFilterValue,
    searchTerm,
    sortField,
    sortDir,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedRows = filteredRows.slice((safePage - 1) * pageSize, safePage * pageSize);

  if (!generatedResult) {
    return (
      <div className="page-container">
        <div className="page-header">
          <div className="page-header-text">
            <h1>Data Preview</h1>
            <p>Interactive exploration of generated synthetic entities, defects, and clean baselines</p>
          </div>
        </div>
        <div className="card">
          <div className="empty-state">
            <div className="empty-state-icon">
              <Table2 size={24} />
            </div>
            <h3>No Synthetic Dataset Generated Yet</h3>
            <p>
              Run a generation job in Generation Studio first to preview records, inspect injected defects, and compare clean vs. modified datasets.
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

  const toggleSort = (colName) => {
    if (sortField === colName) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(colName);
      setSortDir('asc');
    }
  };

  const formatCellDisplay = (val) => {
    if (val === null) return <span className="text-muted mono">NULL</span>;
    if (val === undefined) return <span className="text-muted mono">undefined</span>;
    if (typeof val === 'string' && val.trim() === '') return <span className="text-muted mono">(blank)</span>;
    if (typeof val === 'object') return <span className="mono">{JSON.stringify(val)}</span>;
    const str = String(val);
    return str.length > 42 ? `${str.slice(0, 42)}…` : str;
  };

  const cleanRows = generatedResult.cleanDatasets?.[activeEntityName] || null;

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-header-text">
          <h1>Data Preview: {generatedResult.datasetName}</h1>
          <p>
            Seed <code className="mono">{generatedResult.seed}</code> • Scenario: {generatedResult.scenarioName} • Click any highlighted cell to inspect its Anomaly Ledger entry
          </p>
        </div>
        <div className="page-header-actions">
          {cleanRows && (
            <button
              type="button"
              className={`btn ${compareMode ? 'btn-purple' : 'btn-secondary'}`}
              onClick={() => setCompareMode((m) => !m)}
            >
              <GitCompare size={15} /> {compareMode ? 'Hide Before/After Diff' : 'Before & After Comparison'}
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => navigate('/quality')}
          >
            <ShieldCheck size={15} /> Open Quality Inspector
          </button>
        </div>
      </div>

      {/* Entity Tabs */}
      <div className="tabs-bar">
        {entityNames.map((name) => {
          const count = generatedResult.datasets[name]?.length || 0;
          return (
            <button
              key={name}
              type="button"
              className={`tab-btn ${activeEntityName === name ? 'active' : ''}`}
              onClick={() => {
                setSelectedEntity(name);
                setPage(1);
                setColumnFilterName('');
                setColumnFilterValue('');
              }}
            >
              <span className="mono">{name}</span>
              <span className="badge badge-neutral">{count}</span>
            </button>
          );
        })}
      </div>

      {/* Filter Toolbar */}
      <div className="card">
        <div className="card-body" style={{ padding: '14px 18px' }}>
          <div className="flex-between" style={{ gap: 12 }}>
            <div className="flex-row" style={{ flexWrap: 'wrap', flex: 1 }}>
              <div style={{ position: 'relative', minWidth: 220 }}>
                <Search
                  size={15}
                  style={{ position: 'absolute', left: 10, top: 10, color: '#64748b' }}
                />
                <input
                  className="form-input"
                  style={{ paddingLeft: 32 }}
                  placeholder="Search records..."
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setPage(1);
                  }}
                />
              </div>

              <select
                className="form-select"
                style={{ width: 155 }}
                value={validityFilter}
                onChange={(e) => {
                  setValidityFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="all">Validity: All</option>
                <option value="valid">Valid Only</option>
                <option value="invalid">Invalid Only</option>
              </select>

              <select
                className="form-select"
                style={{ width: 175 }}
                value={anomalyFilter}
                onChange={(e) => {
                  setAnomalyFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="all">Anomalies: All</option>
                <option value="anomalous">With Injected Defect</option>
                <option value="clean">Clean Baseline Only</option>
              </select>

              <select
                className="form-select"
                style={{ width: 155 }}
                value={columnFilterName}
                onChange={(e) => {
                  setColumnFilterName(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">Column Filter...</option>
                {columns.map((c) => (
                  <option key={c.name} value={c.name}>{c.name}</option>
                ))}
              </select>

              {columnFilterName && (
                <input
                  className="form-input"
                  style={{ width: 160 }}
                  placeholder={`Filter ${columnFilterName}...`}
                  value={columnFilterValue}
                  onChange={(e) => {
                    setColumnFilterValue(e.target.value);
                    setPage(1);
                  }}
                />
              )}
            </div>

            <div className="text-muted" style={{ fontSize: '0.82rem' }}>
              Showing <strong>{filteredRows.length}</strong> of {rawRows.length} records
            </div>
          </div>
        </div>
      </div>

      {/* Data Table */}
      <div className="card">
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Status</th>
                {columns.map((col) => (
                  <th key={col.name}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ padding: 0, fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase' }}
                      onClick={() => toggleSort(col.name)}
                    >
                      <span>{col.name}</span>
                      <span className="text-muted" style={{ fontWeight: 400, marginLeft: 3 }}>
                        ({col.dataType})
                      </span>
                      <ArrowUpDown size={12} />
                    </button>
                  </th>
                ))}
                <th>Inspect</th>
              </tr>
            </thead>
            <tbody>
              {paginatedRows.length === 0 ? (
                <tr>
                  <td colSpan={columns.length + 3} style={{ textAlign: 'center', padding: 32 }}>
                    No records match your current search or filter criteria.
                  </td>
                </tr>
              ) : (
                paginatedRows.map(({ row, idx }) => {
                  const rowKey = `${activeEntityName}::${idx}`;
                  const flags = generatedResult.rowFlags?.[rowKey] || { valid: true, hasAnomaly: false };
                  const cleanRow = cleanRows?.[idx];

                  return (
                    <tr key={idx}>
                      <td className="mono text-muted">{idx + 1}</td>
                      <td>
                        <StatusBadge
                          status={!flags.valid ? 'Invalid' : flags.hasAnomaly ? 'Anomaly' : 'Valid'}
                        />
                      </td>
                      {columns.map((col) => {
                        const cellKey = `${activeEntityName}::${idx}::${col.name}`;
                        const defect = generatedResult.cellAnomalies?.[cellKey];
                        const isChanged =
                          compareMode &&
                          cleanRow &&
                          JSON.stringify(cleanRow[col.name]) !== JSON.stringify(row[col.name]);

                        return (
                          <td key={col.name}>
                            {defect ? (
                              <div
                                className={`cell-clickable ${
                                  defect.category === 'anomaly' ? 'cell-anomaly' : 'cell-invalid'
                                }`}
                                onClick={() => setSelectedCellDefect(defect)}
                                title="Click to inspect defect & anomaly ledger entry"
                              >
                                <span>{formatCellDisplay(row[col.name])}</span>
                                {defect.category === 'anomaly' ? (
                                  <AlertTriangle size={13} />
                                ) : (
                                  <AlertCircle size={13} />
                                )}
                              </div>
                            ) : (
                              <div>
                                <div>{formatCellDisplay(row[col.name])}</div>
                                {isChanged && (
                                  <div className="text-muted mono" style={{ fontSize: '0.7rem' }}>
                                    was: {String(cleanRow[col.name])}
                                  </div>
                                )}
                              </div>
                            )}
                            {compareMode && defect && cleanRow && (
                              <div className="text-success mono" style={{ fontSize: '0.71rem', marginTop: 3 }}>
                                Clean: {String(cleanRow[col.name])}
                              </div>
                            )}
                          </td>
                        );
                      })}
                      <td>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() =>
                            setSelectedRecordModal({
                              entity: activeEntityName,
                              rowIndex: idx,
                              row,
                              cleanRow,
                              flags,
                            })
                          }
                        >
                          <Eye size={13} /> Row
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div
          className="card-header"
          style={{ borderTop: '1px solid var(--color-border)', borderBottom: 'none' }}
        >
          <div className="flex-row">
            <span className="text-muted" style={{ fontSize: '0.82rem' }}>Rows per page:</span>
            <select
              className="form-select"
              style={{ width: 80, padding: '4px 8px' }}
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
            >
              <option value={10}>10</option>
              <option value={15}>15</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
            </select>
          </div>

          <div className="flex-row">
            <span className="text-muted" style={{ fontSize: '0.82rem' }}>
              Page {safePage} of {totalPages}
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft size={14} /> Prev
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* Defective Cell Inspector Modal */}
      <Modal
        isOpen={Boolean(selectedCellDefect)}
        onClose={() => setSelectedCellDefect(null)}
        title="Defective Cell & Anomaly Ledger Inspector"
        subtitle={selectedCellDefect ? `${selectedCellDefect.entity}.${selectedCellDefect.field} • Row #${selectedCellDefect.rowIndex + 1}` : ''}
        footer={
          <button type="button" className="btn btn-primary" onClick={() => setSelectedCellDefect(null)}>
            Close
          </button>
        }
      >
        {selectedCellDefect && (
          <div className="stack-md">
            <div className="grid-2">
              <div className="stat-card">
                <span className="stat-label">Defect Type</span>
                <span style={{ fontWeight: 700, fontSize: '1rem' }}>
                  {selectedCellDefect.defectLabel}
                </span>
                <span className="mono text-muted" style={{ fontSize: '0.75rem' }}>
                  {selectedCellDefect.defectType}
                </span>
              </div>
              <div className="stat-card">
                <span className="stat-label">Field Name</span>
                <span className="mono" style={{ fontWeight: 700, fontSize: '1rem' }}>
                  {selectedCellDefect.field}
                </span>
                <span className="text-muted" style={{ fontSize: '0.75rem' }}>
                  Entity: {selectedCellDefect.entity}
                </span>
              </div>
            </div>

            <div className="alert alert-info">
              <div>
                <strong>Expected Rule:</strong> {selectedCellDefect.expectedRule}
              </div>
            </div>

            <div className="grid-2">
              <div style={{ padding: 12, borderRadius: 8, background: 'var(--color-success-soft)', border: '1px solid var(--color-success-border)' }}>
                <div className="stat-label">Original Baseline Value</div>
                <div className="mono" style={{ fontWeight: 600, marginTop: 4, wordBreak: 'break-all' }}>
                  {selectedCellDefect.originalValue}
                </div>
              </div>
              <div style={{ padding: 12, borderRadius: 8, background: 'var(--color-danger-soft)', border: '1px solid var(--color-danger-border)' }}>
                <div className="stat-label">Actual Injected Value</div>
                <div className="mono" style={{ fontWeight: 600, marginTop: 4, wordBreak: 'break-all' }}>
                  {selectedCellDefect.modifiedValue}
                </div>
              </div>
            </div>

            <div>
              <div className="form-label" style={{ marginBottom: 6 }}>Related Anomaly Ledger Entry</div>
              <pre className="code-block">{JSON.stringify(selectedCellDefect, null, 2)}</pre>
            </div>
          </div>
        )}
      </Modal>

      {/* Record Detail Modal */}
      <Modal
        isOpen={Boolean(selectedRecordModal)}
        onClose={() => setSelectedRecordModal(null)}
        title={`Record Detail – ${selectedRecordModal?.entity || ''} #${(selectedRecordModal?.rowIndex ?? 0) + 1}`}
        wide
        footer={
          <button type="button" className="btn btn-primary" onClick={() => setSelectedRecordModal(null)}>
            Close
          </button>
        }
      >
        {selectedRecordModal && (
          <div className="stack-md">
            <div className="flex-between">
              <StatusBadge
                status={
                  !selectedRecordModal.flags.valid
                    ? 'Invalid'
                    : selectedRecordModal.flags.hasAnomaly
                    ? 'Anomaly'
                    : 'Valid'
                }
              />
              <span className="text-muted" style={{ fontSize: '0.82rem' }}>
                {selectedRecordModal.flags.defects?.length || 0} injected anomaly entries on this record
              </span>
            </div>

            <div className={selectedRecordModal.cleanRow ? 'grid-2' : ''}>
              <div>
                <div className="form-label" style={{ marginBottom: 6 }}>Generated Record (JSON)</div>
                <pre className="code-block">{JSON.stringify(selectedRecordModal.row, null, 2)}</pre>
              </div>
              {selectedRecordModal.cleanRow && (
                <div>
                  <div className="form-label" style={{ marginBottom: 6 }}>Clean Baseline Before Injection</div>
                  <pre className="code-block">{JSON.stringify(selectedRecordModal.cleanRow, null, 2)}</pre>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
