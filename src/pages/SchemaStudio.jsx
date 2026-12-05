import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import {
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Save,
  Upload,
  FileCode2,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Edit3,
  Download,
  ArrowRight,
  Layers,
} from 'lucide-react';
import { useSynthForge } from '../context/SynthForgeContext';
import {
  SUPPORTED_DATA_TYPES,
  validateSchemaFile,
  parseSchemaContent,
  SAMPLE_JSON_SCHEMA,
  SAMPLE_SQL_DDL,
} from '../utils/schemaParser';
import { triggerBrowserDownload } from '../utils/exportFormatters';
import { schemaService } from '../services/schemaService';

const BLANK_FIELD = {
  id: '',
  name: '',
  dataType: 'String',
  required: false,
  unique: false,
  primaryKey: false,
  foreignKey: '',
  minValue: '',
  maxValue: '',
  minLength: '',
  maxLength: '',
  enumValues: '',
  defaultValue: '',
  pattern: '',
  description: '',
};

export default function SchemaStudio() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const {
    activeSchema,
    savedSchemas,
    saveSchemaToLibrary,
    selectSavedSchema,
    setRelationships,
    useDemoMode,
    addNotification,
  } = useSynthForge();

  const initialMode = searchParams.get('mode') === 'import' ? 'import' : 'manual';
  const [mode, setMode] = useState(initialMode);
  const [draftSchema, setDraftSchema] = useState(() => JSON.parse(JSON.stringify(activeSchema)));
  const [selectedEntityIdx, setSelectedEntityIdx] = useState(0);
  const [editingFieldIdx, setEditingFieldIdx] = useState(null);
  const [fieldForm, setFieldForm] = useState({ ...BLANK_FIELD });

  const [newEntityName, setNewEntityName] = useState('');
  const [saveMessage, setSaveMessage] = useState(null);
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);

  // Import state
  const [dragging, setDragging] = useState(false);
  const [importText, setImportText] = useState('');
  const [importFileName, setImportFileName] = useState('');
  const [importStatus, setImportStatus] = useState(null); // { ok, errors, warnings, schema, relationshipsDetected }
  const fileInputRef = useRef(null);

  useEffect(() => {
    setDraftSchema(JSON.parse(JSON.stringify(activeSchema)));
    setSelectedEntityIdx(0);
    setEditingFieldIdx(null);
    setFieldForm({ ...BLANK_FIELD });
  }, [activeSchema]);

  useEffect(() => {
    if (searchParams.get('mode') === 'import') setMode('import');
    if (searchParams.get('mode') === 'manual') setMode('manual');
  }, [searchParams]);

  const currentEntity = draftSchema.entities[selectedEntityIdx] || draftSchema.entities[0];

  const handleCreateBlankSchema = () => {
    const fresh = {
      id: `schema_${Date.now()}`,
      name: 'New Synthetic Schema',
      description: 'Custom synthetic dataset definition',
      sourceFormat: 'Manual',
      entities: [
        {
          id: `ent_${Date.now()}`,
          name: 'records',
          description: 'Primary synthetic entity',
          fields: [
            {
              ...BLANK_FIELD,
              id: `fld_${Date.now()}`,
              name: 'record_id',
              dataType: 'UUID',
              required: true,
              unique: true,
              primaryKey: true,
              description: 'Primary key identifier',
            },
          ],
        },
      ],
    };
    setDraftSchema(fresh);
    setSelectedEntityIdx(0);
    setEditingFieldIdx(null);
    setFieldForm({ ...BLANK_FIELD });
    setSaveMessage(null);
  };

  const handleAddEntity = () => {
    const cleaned = newEntityName.trim().replace(/\s+/g, '_').toLowerCase();
    if (!cleaned) return;
    if (draftSchema.entities.some((e) => e.name === cleaned)) {
      setSaveError(`Entity "${cleaned}" already exists in this schema.`);
      return;
    }
    setSaveError('');
    const nextEntities = [
      ...draftSchema.entities,
      {
        id: `ent_${Date.now()}`,
        name: cleaned,
        description: `Synthetic entity ${cleaned}`,
        fields: [
          {
            ...BLANK_FIELD,
            id: `fld_${Date.now()}`,
            name: `${cleaned}_id`,
            dataType: 'UUID',
            required: true,
            unique: true,
            primaryKey: true,
            description: `Primary key for ${cleaned}`,
          },
        ],
      },
    ];
    setDraftSchema({ ...draftSchema, entities: nextEntities });
    setSelectedEntityIdx(nextEntities.length - 1);
    setNewEntityName('');
  };

  const handleDeleteEntity = (idx) => {
    if (draftSchema.entities.length <= 1) {
      setSaveError('A schema must contain at least one entity.');
      return;
    }
    const nextEntities = draftSchema.entities.filter((_, i) => i !== idx);
    setDraftSchema({ ...draftSchema, entities: nextEntities });
    setSelectedEntityIdx(Math.max(0, idx - 1));
    setEditingFieldIdx(null);
  };

  const handleSaveField = (e) => {
    e.preventDefault();
    if (!currentEntity) return;
    const cleanName = fieldForm.name.trim().replace(/\s+/g, '_');
    if (!cleanName) {
      setSaveError('Field name is required.');
      return;
    }
    setSaveError('');

    const updatedField = {
      ...fieldForm,
      id: fieldForm.id || `fld_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      required: fieldForm.primaryKey ? true : fieldForm.required,
      unique: fieldForm.primaryKey ? true : fieldForm.unique,
    };

    const nextFields = [...currentEntity.fields];
    if (editingFieldIdx !== null) {
      nextFields[editingFieldIdx] = updatedField;
    } else {
      if (nextFields.some((f) => f.name === cleanName)) {
        setSaveError(`Field "${cleanName}" already exists in ${currentEntity.name}.`);
        return;
      }
      nextFields.push(updatedField);
    }

    const nextEntities = draftSchema.entities.map((ent, idx) =>
      idx === selectedEntityIdx ? { ...ent, fields: nextFields } : ent
    );
    setDraftSchema({ ...draftSchema, entities: nextEntities });
    setEditingFieldIdx(null);
    setFieldForm({ ...BLANK_FIELD });
  };

  const handleEditField = (idx) => {
    setEditingFieldIdx(idx);
    setFieldForm({ ...currentEntity.fields[idx] });
  };

  const handleDeleteField = (idx) => {
    const nextFields = currentEntity.fields.filter((_, i) => i !== idx);
    const nextEntities = draftSchema.entities.map((ent, i) =>
      i === selectedEntityIdx ? { ...ent, fields: nextFields } : ent
    );
    setDraftSchema({ ...draftSchema, entities: nextEntities });
    if (editingFieldIdx === idx) {
      setEditingFieldIdx(null);
      setFieldForm({ ...BLANK_FIELD });
    }
  };

  const handleMoveField = (idx, dir) => {
    const target = idx + dir;
    if (target < 0 || target >= currentEntity.fields.length) return;
    const nextFields = [...currentEntity.fields];
    [nextFields[idx], nextFields[target]] = [nextFields[target], nextFields[idx]];
    const nextEntities = draftSchema.entities.map((ent, i) =>
      i === selectedEntityIdx ? { ...ent, fields: nextFields } : ent
    );
    setDraftSchema({ ...draftSchema, entities: nextEntities });
  };

  const toggleFieldFlag = (idx, key) => {
    const nextFields = currentEntity.fields.map((f, i) => {
      if (i !== idx) return f;
      const nextVal = !f[key];
      return {
        ...f,
        [key]: nextVal,
        ...(key === 'primaryKey' && nextVal ? { required: true, unique: true } : {}),
      };
    });
    const nextEntities = draftSchema.entities.map((ent, i) =>
      i === selectedEntityIdx ? { ...ent, fields: nextFields } : ent
    );
    setDraftSchema({ ...draftSchema, entities: nextEntities });
  };

  const handleSaveSchema = async () => {
    if (!draftSchema.name.trim()) {
      setSaveError('Schema name cannot be empty.');
      return;
    }
    setSaving(true);
    setSaveError('');
    setSaveMessage(null);
    try {
      const res = await schemaService.saveSchema({ schema: draftSchema, useDemoMode });
      saveSchemaToLibrary(res.data || draftSchema);
      setSaveMessage(
        `Schema "${draftSchema.name}" saved (${res.source === 'api' ? 'FastAPI Backend' : 'Demo Workspace'}).`
      );
    } catch (err) {
      setSaveError(err.message || 'Failed to save schema.');
    } finally {
      setSaving(false);
    }
  };

  // File Import Handling
  const processImportedFile = async (file) => {
    const check = validateSchemaFile(file);
    if (!check.valid) {
      setImportStatus({ ok: false, errors: [check.error], warnings: [], schema: null });
      return;
    }
    const text = await file.text();
    setImportFileName(file.name);
    setImportText(text);

    if (useDemoMode) {
      const parsed = parseSchemaContent(text, file.name);
      setImportStatus(parsed);
    } else {
      try {
        const res = await schemaService.importSchema({ file, content: text, useDemoMode: false });
        setImportStatus({
          ok: true,
          errors: [],
          warnings: res.data?.warnings || [],
          schema: res.data?.schema || res.data,
          relationshipsDetected: res.data?.relationshipsDetected || [],
        });
      } catch (err) {
        setImportStatus({ ok: false, errors: [err.message], warnings: [], schema: null });
      }
    }
  };

  const handleParsePasted = () => {
    const name = importFileName || (importText.trim().startsWith('{') ? 'pasted_schema.json' : 'pasted_schema.sql');
    const parsed = parseSchemaContent(importText, name);
    setImportStatus(parsed);
  };

  const handleApplyImportedSchema = () => {
    if (!importStatus?.ok || !importStatus.schema) return;
    setDraftSchema(importStatus.schema);
    saveSchemaToLibrary(importStatus.schema);
    if (importStatus.relationshipsDetected?.length > 0) {
      setRelationships(
        importStatus.relationshipsDetected.map((r, i) => ({
          id: `rel_imp_${i}_${Date.now()}`,
          ...r,
          optional: false,
          preserveIntegrity: true,
        }))
      );
    }
    addNotification('Schema Imported', `Loaded "${importStatus.schema.name}" into Schema Studio.`);
    setMode('manual');
    setSelectedEntityIdx(0);
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-header-text">
          <h1>Schema Studio</h1>
          <p>
            Design synthetic entity schemas manually or import existing JSON Schema & SQL DDL definitions
          </p>
        </div>
        <div className="page-header-actions">
          <div className="pill-tabs">
            <button
              type="button"
              className={`pill-tab ${mode === 'manual' ? 'active' : ''}`}
              onClick={() => setMode('manual')}
            >
              <FileCode2 size={14} /> Create Schema Manually
            </button>
            <button
              type="button"
              className={`pill-tab ${mode === 'import' ? 'active' : ''}`}
              onClick={() => setMode('import')}
            >
              <Upload size={14} /> Import Existing Schema
            </button>
          </div>
          <button type="button" className="btn btn-secondary" onClick={handleCreateBlankSchema}>
            <Plus size={15} /> New Blank Schema
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleSaveSchema}
            disabled={saving}
          >
            <Save size={15} /> {saving ? 'Saving...' : 'Save Schema'}
          </button>
        </div>
      </div>

      {saveError && (
        <div className="alert alert-danger">
          <XCircle size={18} />
          <div>{saveError}</div>
        </div>
      )}
      {saveMessage && (
        <div className="alert alert-success">
          <CheckCircle2 size={18} />
          <div className="flex-between" style={{ flex: 1 }}>
            <span>{saveMessage}</span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => navigate('/relationships')}
            >
              Next: Relationship Builder <ArrowRight size={13} />
            </button>
          </div>
        </div>
      )}

      {mode === 'import' ? (
        <div className="stack-lg">
          <div className="alert alert-info">
            <AlertTriangle size={18} />
            <div>
              <strong>Safe Synthetic Modeling Only:</strong> Import schema metadata only (.json JSON Schema, .sql, or .ddl up to 2 MB). Never upload production data dumps or confidential records.
            </div>
          </div>

          <div className="grid-main-aside">
            <div className="card">
              <div className="card-header">
                <div className="card-title-group">
                  <h2 className="card-title">Upload or Paste Schema Definition</h2>
                  <p className="card-subtitle">Supports JSON Schema (draft-07/2020-12) and SQL CREATE TABLE DDL</p>
                </div>
                <div className="flex-row">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => triggerBrowserDownload(SAMPLE_JSON_SCHEMA, 'sample_banking_schema.json', 'application/json')}
                  >
                    <Download size={13} /> Sample JSON Schema
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => triggerBrowserDownload(SAMPLE_SQL_DDL, 'sample_banking_ddl.sql', 'text/sql')}
                  >
                    <Download size={13} /> Sample SQL DDL
                  </button>
                </div>
              </div>
              <div className="card-body stack-md">
                <div
                  className={`dropzone ${dragging ? 'dragging' : ''}`}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragging(false);
                    const file = e.dataTransfer.files?.[0];
                    if (file) processImportedFile(file);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,.sql,.ddl"
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) processImportedFile(file);
                    }}
                  />
                  <Upload size={28} color="#2563eb" style={{ marginBottom: 8 }} />
                  <div style={{ fontWeight: 600, fontSize: '0.95rem' }}>
                    Drag & drop a schema file here, or click to browse
                  </div>
                  <div className="text-muted" style={{ fontSize: '0.8rem', marginTop: 4 }}>
                    Accepted formats: .json, .sql, .ddl (Max 2 MB)
                    {importFileName && ` • Selected: ${importFileName}`}
                  </div>
                </div>

                <div className="form-group">
                  <div className="form-label">
                    <span>Or Paste JSON Schema / SQL DDL Directly</span>
                    <div className="flex-row">
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => {
                          setImportFileName('sample_banking_schema.json');
                          setImportText(SAMPLE_JSON_SCHEMA);
                        }}
                      >
                        Load Example JSON
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => {
                          setImportFileName('sample_banking_ddl.sql');
                          setImportText(SAMPLE_SQL_DDL);
                        }}
                      >
                        Load Example SQL
                      </button>
                    </div>
                  </div>
                  <textarea
                    className="form-textarea mono"
                    rows={10}
                    placeholder="Paste JSON Schema or CREATE TABLE DDL..."
                    value={importText}
                    onChange={(e) => setImportText(e.target.value)}
                  />
                </div>

                <div className="flex-row" style={{ justifyContent: 'flex-end' }}>
                  <button type="button" className="btn btn-primary" onClick={handleParsePasted}>
                    Parse Schema Definition
                  </button>
                </div>
              </div>
            </div>

            <div className="card">
              <div className="card-header">
                <div className="card-title-group">
                  <h2 className="card-title">Parser Output & Verification</h2>
                  <p className="card-subtitle">Real syntax inspection before loading into Studio</p>
                </div>
              </div>
              <div className="card-body stack-md">
                {!importStatus ? (
                  <div className="empty-state" style={{ padding: '24px 12px' }}>
                    <FileCode2 size={28} color="#94a3b8" />
                    <p>Upload a file or paste schema code and click Parse to inspect detected entities, keys, and warnings.</p>
                  </div>
                ) : !importStatus.ok ? (
                  <div className="alert alert-danger">
                    <XCircle size={18} style={{ flexShrink: 0 }} />
                    <div className="stack-sm">
                      <strong>Parsing Failed</strong>
                      {importStatus.errors.map((err, i) => (
                        <div key={i}>{err}</div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="stack-md">
                    <div className="alert alert-success">
                      <CheckCircle2 size={18} />
                      <div>
                        Detected <strong>{importStatus.schema.entities.length}</strong> entities from{' '}
                        <strong>{importStatus.schema.sourceFormat}</strong>.
                      </div>
                    </div>

                    {importStatus.warnings?.length > 0 && (
                      <div className="alert alert-warning">
                        <AlertTriangle size={18} style={{ flexShrink: 0 }} />
                        <div className="stack-sm">
                          <strong>Parser Warnings</strong>
                          {importStatus.warnings.map((w, i) => (
                            <div key={i} style={{ fontSize: '0.8rem' }}>{w}</div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="stack-sm">
                      {importStatus.schema.entities.map((ent) => (
                        <div
                          key={ent.id}
                          style={{
                            padding: '10px 12px',
                            border: '1px solid var(--color-border)',
                            borderRadius: 8,
                            background: 'var(--color-surface-muted)',
                          }}
                        >
                          <div className="flex-between">
                            <strong>{ent.name}</strong>
                            <span className="badge badge-blue">{ent.fields.length} fields</span>
                          </div>
                          <div style={{ marginTop: 6, display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                            {ent.fields.map((f) => (
                              <span key={f.id} className="badge badge-neutral" style={{ fontSize: '0.7rem' }}>
                                {f.name}: {f.dataType}
                                {f.primaryKey ? ' (PK)' : ''}
                                {f.foreignKey ? ' (FK)' : ''}
                              </span>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ width: '100%' }}
                      onClick={handleApplyImportedSchema}
                    >
                      Load & Edit Imported Schema
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="stack-lg">
          {/* Schema Metadata & Saved Library Selector */}
          <div className="card">
            <div className="card-header">
              <div className="card-title-group">
                <h2 className="card-title">Schema Configuration</h2>
                <p className="card-subtitle">Manage active schema metadata or switch between saved schemas</p>
              </div>
              <div className="flex-row">
                <label className="form-label" htmlFor="saved-schema-select" style={{ whiteSpace: 'nowrap' }}>
                  Switch Saved Schema:
                </label>
                <select
                  id="saved-schema-select"
                  className="form-select"
                  style={{ width: 240 }}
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
            </div>
            <div className="card-body">
              <div className="form-grid">
                <div className="form-group">
                  <label className="form-label" htmlFor="schema-name-input">
                    Schema Name
                  </label>
                  <input
                    id="schema-name-input"
                    className="form-input"
                    value={draftSchema.name}
                    onChange={(e) => setDraftSchema({ ...draftSchema, name: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="schema-desc-input">
                    Description
                  </label>
                  <input
                    id="schema-desc-input"
                    className="form-input"
                    value={draftSchema.description}
                    onChange={(e) => setDraftSchema({ ...draftSchema, description: e.target.value })}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="grid-sidebar-split">
            {/* Left Column: Entities & Field Editor Form */}
            <div className="stack-md">
              <div className="card">
                <div className="card-header">
                  <h2 className="card-title">
                    <Layers size={16} /> Entities / Tables ({draftSchema.entities.length})
                  </h2>
                </div>
                <div className="card-body stack-sm">
                  {draftSchema.entities.map((ent, idx) => (
                    <div
                      key={ent.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '9px 11px',
                        borderRadius: 8,
                        cursor: 'pointer',
                        border:
                          idx === selectedEntityIdx
                            ? '1px solid var(--color-primary)'
                            : '1px solid var(--color-border)',
                        background:
                          idx === selectedEntityIdx
                            ? 'var(--color-primary-soft)'
                            : 'var(--color-surface)',
                      }}
                      onClick={() => {
                        setSelectedEntityIdx(idx);
                        setEditingFieldIdx(null);
                        setFieldForm({ ...BLANK_FIELD });
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 600, fontSize: '0.88rem' }}>{ent.name}</div>
                        <div className="text-muted" style={{ fontSize: '0.74rem' }}>
                          {ent.fields.length} fields
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        aria-label={`Delete entity ${ent.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteEntity(idx);
                        }}
                      >
                        <Trash2 size={14} color="#dc2626" />
                      </button>
                    </div>
                  ))}

                  <div className="flex-row" style={{ marginTop: 6 }}>
                    <input
                      className="form-input"
                      placeholder="New entity name (e.g. loans)"
                      value={newEntityName}
                      onChange={(e) => setNewEntityName(e.target.value)}
                    />
                    <button type="button" className="btn btn-secondary" onClick={handleAddEntity}>
                      <Plus size={15} /> Add
                    </button>
                  </div>
                </div>
              </div>

              {/* Add / Edit Field Form */}
              <div className="card">
                <div className="card-header">
                  <div className="card-title-group">
                    <h2 className="card-title">
                      {editingFieldIdx !== null ? 'Edit Field' : 'Add Field'}
                    </h2>
                    <p className="card-subtitle">Target entity: {currentEntity?.name}</p>
                  </div>
                  {editingFieldIdx !== null && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => {
                        setEditingFieldIdx(null);
                        setFieldForm({ ...BLANK_FIELD });
                      }}
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>
                <div className="card-body">
                  <form onSubmit={handleSaveField} className="stack-sm">
                    <div className="form-group">
                      <label className="form-label" htmlFor="fld-name">Field Name</label>
                      <input
                        id="fld-name"
                        className="form-input"
                        placeholder="e.g. account_balance"
                        value={fieldForm.name}
                        onChange={(e) => setFieldForm({ ...fieldForm, name: e.target.value })}
                      />
                    </div>

                    <div className="form-group">
                      <label className="form-label" htmlFor="fld-type">Data Type</label>
                      <select
                        id="fld-type"
                        className="form-select"
                        value={fieldForm.dataType}
                        onChange={(e) => setFieldForm({ ...fieldForm, dataType: e.target.value })}
                      >
                        {SUPPORTED_DATA_TYPES.map((t) => (
                          <option key={t} value={t}>{t}</option>
                        ))}
                      </select>
                    </div>

                    <div className="flex-row" style={{ flexWrap: 'wrap', gap: 14, padding: '4px 0' }}>
                      <label className="checkbox-row">
                        <input
                          type="checkbox"
                          checked={fieldForm.required}
                          onChange={(e) => setFieldForm({ ...fieldForm, required: e.target.checked })}
                        />
                        Required
                      </label>
                      <label className="checkbox-row">
                        <input
                          type="checkbox"
                          checked={fieldForm.unique}
                          onChange={(e) => setFieldForm({ ...fieldForm, unique: e.target.checked })}
                        />
                        Unique
                      </label>
                      <label className="checkbox-row">
                        <input
                          type="checkbox"
                          checked={fieldForm.primaryKey}
                          onChange={(e) => setFieldForm({ ...fieldForm, primaryKey: e.target.checked })}
                        />
                        Primary Key
                      </label>
                    </div>

                    <div className="form-group">
                      <label className="form-label" htmlFor="fld-fk">Foreign Key (optional)</label>
                      <input
                        id="fld-fk"
                        className="form-input"
                        placeholder="e.g. customers.customer_id"
                        value={fieldForm.foreignKey}
                        onChange={(e) => setFieldForm({ ...fieldForm, foreignKey: e.target.value })}
                      />
                    </div>

                    <div className="form-grid">
                      <div className="form-group">
                        <label className="form-label">Min Value</label>
                        <input
                          className="form-input"
                          placeholder="e.g. 0"
                          value={fieldForm.minValue}
                          onChange={(e) => setFieldForm({ ...fieldForm, minValue: e.target.value })}
                        />
                      </div>
                      <div className="form-group">
                        <label className="form-label">Max Value</label>
                        <input
                          className="form-input"
                          placeholder="e.g. 10000"
                          value={fieldForm.maxValue}
                          onChange={(e) => setFieldForm({ ...fieldForm, maxValue: e.target.value })}
                        />
                      </div>
                      <div className="form-group">
                        <label className="form-label">Min Length</label>
                        <input
                          className="form-input"
                          placeholder="e.g. 2"
                          value={fieldForm.minLength}
                          onChange={(e) => setFieldForm({ ...fieldForm, minLength: e.target.value })}
                        />
                      </div>
                      <div className="form-group">
                        <label className="form-label">Max Length</label>
                        <input
                          className="form-input"
                          placeholder="e.g. 80"
                          value={fieldForm.maxLength}
                          onChange={(e) => setFieldForm({ ...fieldForm, maxLength: e.target.value })}
                        />
                      </div>
                    </div>

                    <div className="form-group">
                      <label className="form-label">Allowed Categories / Enums (comma-separated)</label>
                      <input
                        className="form-input"
                        placeholder="e.g. CHECKING, SAVINGS, CREDIT"
                        value={fieldForm.enumValues}
                        onChange={(e) => setFieldForm({ ...fieldForm, enumValues: e.target.value })}
                      />
                    </div>

                    <div className="form-grid">
                      <div className="form-group">
                        <label className="form-label">Default Value</label>
                        <input
                          className="form-input"
                          value={fieldForm.defaultValue}
                          onChange={(e) => setFieldForm({ ...fieldForm, defaultValue: e.target.value })}
                        />
                      </div>
                      <div className="form-group">
                        <label className="form-label">Pattern / Format</label>
                        <input
                          className="form-input"
                          placeholder="e.g. YYYY-MM-DD or regex"
                          value={fieldForm.pattern}
                          onChange={(e) => setFieldForm({ ...fieldForm, pattern: e.target.value })}
                        />
                      </div>
                    </div>

                    <div className="form-group">
                      <label className="form-label">Field Description</label>
                      <input
                        className="form-input"
                        value={fieldForm.description}
                        onChange={(e) => setFieldForm({ ...fieldForm, description: e.target.value })}
                      />
                    </div>

                    <button type="submit" className="btn btn-primary" style={{ marginTop: 6 }}>
                      {editingFieldIdx !== null ? 'Update Field' : 'Add Field'}
                    </button>
                  </form>
                </div>
              </div>
            </div>

            {/* Right Column: Active Entity Fields Table */}
            <div className="card">
              <div className="card-header">
                <div className="card-title-group">
                  <h2 className="card-title">
                    Entity Fields: <span className="mono">{currentEntity?.name}</span>
                  </h2>
                  <p className="card-subtitle">
                    Configure keys, constraints, validation bounds, and ordering
                  </p>
                </div>
                <span className="badge badge-blue">{currentEntity?.fields.length || 0} fields</span>
              </div>

              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Order</th>
                      <th>Field Name</th>
                      <th>Type</th>
                      <th>Constraints & Keys</th>
                      <th>Validation Rules</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(currentEntity?.fields || []).map((field, idx) => (
                      <tr key={field.id}>
                        <td>
                          <div className="flex-row" style={{ gap: 2 }}>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              disabled={idx === 0}
                              onClick={() => handleMoveField(idx, -1)}
                              aria-label="Move field up"
                            >
                              <ArrowUp size={13} />
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              disabled={idx === currentEntity.fields.length - 1}
                              onClick={() => handleMoveField(idx, 1)}
                              aria-label="Move field down"
                            >
                              <ArrowDown size={13} />
                            </button>
                          </div>
                        </td>
                        <td>
                          <div style={{ fontWeight: 600 }} className="mono">{field.name}</div>
                          {field.description && (
                            <div className="text-muted" style={{ fontSize: '0.73rem' }}>
                              {field.description}
                            </div>
                          )}
                        </td>
                        <td>
                          <span className="badge badge-neutral">{field.dataType}</span>
                        </td>
                        <td>
                          <div className="flex-row" style={{ flexWrap: 'wrap', gap: 4 }}>
                            <button
                              type="button"
                              className={`badge ${field.primaryKey ? 'badge-purple' : 'badge-neutral'}`}
                              style={{ cursor: 'pointer' }}
                              onClick={() => toggleFieldFlag(idx, 'primaryKey')}
                            >
                              PK
                            </button>
                            <button
                              type="button"
                              className={`badge ${field.required ? 'badge-blue' : 'badge-neutral'}`}
                              style={{ cursor: 'pointer' }}
                              onClick={() => toggleFieldFlag(idx, 'required')}
                            >
                              Req
                            </button>
                            <button
                              type="button"
                              className={`badge ${field.unique ? 'badge-teal' : 'badge-neutral'}`}
                              style={{ cursor: 'pointer' }}
                              onClick={() => toggleFieldFlag(idx, 'unique')}
                            >
                              Uniq
                            </button>
                            {field.foreignKey && (
                              <span className="badge badge-orange">FK → {field.foreignKey}</span>
                            )}
                          </div>
                        </td>
                        <td style={{ fontSize: '0.76rem' }}>
                          {field.minValue !== '' || field.maxValue !== '' ? (
                            <div>Range: [{field.minValue || '-∞'}, {field.maxValue || '+∞'}]</div>
                          ) : null}
                          {field.minLength !== '' || field.maxLength !== '' ? (
                            <div>Length: [{field.minLength || 0}, {field.maxLength || '∞'}]</div>
                          ) : null}
                          {field.enumValues && <div>Enum: {field.enumValues}</div>}
                          {field.pattern && <div>Format: {field.pattern}</div>}
                          {!field.minValue &&
                            !field.maxValue &&
                            !field.minLength &&
                            !field.maxLength &&
                            !field.enumValues &&
                            !field.pattern && <span className="text-muted">—</span>}
                        </td>
                        <td>
                          <div className="flex-row">
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => handleEditField(idx)}
                            >
                              <Edit3 size={13} /> Edit
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger-outline btn-sm"
                              onClick={() => handleDeleteField(idx)}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
