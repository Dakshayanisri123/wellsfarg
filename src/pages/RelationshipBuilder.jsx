import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  GitFork,
  Plus,
  Trash2,
  KeyRound,
  Link2,
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react';
import { useSynthForge } from '../context/SynthForgeContext';
import { relationshipService } from '../services/relationshipService';

export default function RelationshipBuilder() {
  const navigate = useNavigate();
  const {
    activeSchema,
    relationships,
    setRelationships,
    useDemoMode,
    addNotification,
  } = useSynthForge();

  const entities = activeSchema?.entities || [];

  const [sourceEntity, setSourceEntity] = useState(entities[0]?.name || '');
  const [sourceField, setSourceField] = useState(entities[0]?.fields?.[0]?.name || '');
  const [targetEntity, setTargetEntity] = useState(entities[1]?.name || entities[0]?.name || '');
  const [targetField, setTargetField] = useState(entities[1]?.fields?.[1]?.name || entities[1]?.fields?.[0]?.name || '');
  const [relType, setRelType] = useState('one-to-many');
  const [optional, setOptional] = useState(false);
  const [preserveIntegrity, setPreserveIntegrity] = useState(true);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const sourceEntityObj = entities.find((e) => e.name === sourceEntity) || entities[0];
  const targetEntityObj = entities.find((e) => e.name === targetEntity) || entities[0];

  const handleSourceEntityChange = (name) => {
    setSourceEntity(name);
    const ent = entities.find((e) => e.name === name);
    setSourceField(ent?.fields?.[0]?.name || '');
  };

  const handleTargetEntityChange = (name) => {
    setTargetEntity(name);
    const ent = entities.find((e) => e.name === name);
    setTargetField(ent?.fields?.[0]?.name || '');
  };

  const relationshipDiagnostics = useMemo(() => {
    return relationships.map((rel) => {
      const sEnt = entities.find((e) => e.name === rel.sourceEntity);
      const tEnt = entities.find((e) => e.name === rel.targetEntity);
      const sFld = sEnt?.fields.find((f) => f.name === rel.sourceField);
      const tFld = tEnt?.fields.find((f) => f.name === rel.targetField);

      const issues = [];
      const warnings = [];

      if (!sEnt || !tEnt || !sFld || !tFld) {
        issues.push('Referenced entity or field no longer exists in the active schema.');
      } else {
        if (sFld.dataType !== tFld.dataType) {
          issues.push(
            `Incompatible key types: ${rel.sourceEntity}.${rel.sourceField} (${sFld.dataType}) vs ${rel.targetEntity}.${rel.targetField} (${tFld.dataType}).`
          );
        }
        if (!sFld.primaryKey && !sFld.unique) {
          warnings.push(
            `Source key "${rel.sourceEntity}.${rel.sourceField}" is not marked as Primary Key or Unique.`
          );
        }
      }
      if (rel.optional || !rel.preserveIntegrity) {
        warnings.push('Optional or non-enforced relationship may produce orphan child records.');
      }
      return { id: rel.id, issues, warnings };
    });
  }, [relationships, entities]);

  const handleAddRelationship = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setStatusMsg('');

    if (!sourceEntity || !sourceField || !targetEntity || !targetField) {
      setErrorMsg('Please select source entity, source field, target entity, and target field.');
      return;
    }
    if (sourceEntity === targetEntity && sourceField === targetField) {
      setErrorMsg('Source and target fields cannot be identical.');
      return;
    }

    const sFld = sourceEntityObj?.fields.find((f) => f.name === sourceField);
    const tFld = targetEntityObj?.fields.find((f) => f.name === targetField);
    if (sFld && tFld && sFld.dataType !== tFld.dataType) {
      setErrorMsg(
        `Incompatible key types: ${sourceField} (${sFld.dataType}) cannot link to ${targetField} (${tFld.dataType}).`
      );
      return;
    }

    const newRel = {
      id: `rel_${Date.now()}`,
      sourceEntity,
      sourceField,
      targetEntity,
      targetField,
      type: relType,
      optional,
      preserveIntegrity,
    };

    const nextRels = [...relationships, newRel];
    try {
      await relationshipService.saveRelationships({
        schemaId: activeSchema.id,
        relationships: nextRels,
        useDemoMode,
      });
      setRelationships(nextRels);
      setStatusMsg(`Relationship ${sourceEntity}.${sourceField} → ${targetEntity}.${targetField} added.`);
      addNotification('Relationship Added', `${sourceEntity} → ${targetEntity} (${relType})`);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to save relationship.');
    }
  };

  const handleDeleteRelationship = (id) => {
    setRelationships((prev) => prev.filter((r) => r.id !== id));
  };

  const toggleIntegrity = (id) => {
    setRelationships((prev) =>
      prev.map((r) => (r.id === id ? { ...r, preserveIntegrity: !r.preserveIntegrity } : r))
    );
  };

  const cardinalityLabel = (t) => {
    if (t === 'one-to-one') return '1 : 1';
    if (t === 'many-to-many') return 'N : M';
    return '1 : N';
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-header-text">
          <h1>Relationship Builder</h1>
          <p>
            Define primary-to-foreign key links, cardinalities, and referential integrity rules across entities
          </p>
        </div>
        <div className="page-header-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => navigate('/scenario-lab')}
          >
            Next: Scenario Lab <ArrowRight size={15} />
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="alert alert-danger">
          <AlertTriangle size={18} />
          <div>{errorMsg}</div>
        </div>
      )}
      {statusMsg && (
        <div className="alert alert-success">
          <CheckCircle2 size={18} />
          <div>{statusMsg}</div>
        </div>
      )}

      {/* Visual Connected Entity Graph */}
      <div className="card">
        <div className="card-header">
          <div className="card-title-group">
            <h2 className="card-title">
              <GitFork size={17} /> Visual Entity-Relationship Diagram
            </h2>
            <p className="card-subtitle">
              Active schema: <strong>{activeSchema?.name}</strong> • Showing entity nodes and referential flow
            </p>
          </div>
          <div className="flex-row">
            {relationships.length > 0 && (
              <span className="badge badge-blue">
                {relationships.map((r) => r.sourceEntity).filter((v, i, a) => a.indexOf(v) === i).join(' → ')}
                {' → '}
                {relationships[relationships.length - 1]?.targetEntity}
              </span>
            )}
          </div>
        </div>
        <div className="card-body" style={{ background: '#f8fafc', overflowX: 'auto' }}>
          {entities.length === 0 ? (
            <div className="empty-state">
              <p>No entities in the active schema. Create or import entities in Schema Studio first.</p>
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 18, flexWrap: 'wrap' }}>
              {entities.map((ent, entIdx) => {
                const outgoing = relationships.filter((r) => r.sourceEntity === ent.name);
                const incoming = relationships.filter((r) => r.targetEntity === ent.name);
                return (
                  <React.Fragment key={ent.id}>
                    <div
                      style={{
                        minWidth: 245,
                        flex: '1 1 245px',
                        maxWidth: 320,
                        background: '#ffffff',
                        border: '1px solid var(--color-border-strong)',
                        borderRadius: 12,
                        boxShadow: 'var(--shadow-sm)',
                        overflow: 'hidden',
                      }}
                    >
                      <div
                        style={{
                          padding: '10px 14px',
                          background: 'var(--color-navy-900)',
                          color: '#ffffff',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                        }}
                      >
                        <strong className="mono" style={{ fontSize: '0.88rem' }}>
                          {ent.name.toUpperCase()}
                        </strong>
                        <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                          {ent.fields.length} cols
                        </span>
                      </div>
                      <div style={{ padding: '8px 12px' }}>
                        {ent.fields.map((fld) => (
                          <div
                            key={fld.id}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              padding: '5px 0',
                              borderBottom: '1px solid #f1f5f9',
                              fontSize: '0.8rem',
                            }}
                          >
                            <span className="flex-row" style={{ gap: 6 }}>
                              {fld.primaryKey && <KeyRound size={12} color="#7c3aed" />}
                              {fld.foreignKey && <Link2 size={12} color="#d97706" />}
                              <span className="mono">{fld.name}</span>
                            </span>
                            <span className="text-muted" style={{ fontSize: '0.72rem' }}>
                              {fld.primaryKey ? 'PK' : fld.foreignKey ? 'FK' : fld.dataType}
                            </span>
                          </div>
                        ))}
                      </div>
                      {(outgoing.length > 0 || incoming.length > 0) && (
                        <div
                          style={{
                            padding: '8px 12px',
                            background: '#f8fafc',
                            borderTop: '1px solid var(--color-border)',
                            fontSize: '0.74rem',
                            display: 'flex',
                            flexWrap: 'wrap',
                            gap: 4,
                          }}
                        >
                          {outgoing.map((r) => (
                            <span key={r.id} className="badge badge-blue">
                              {cardinalityLabel(r.type)} → {r.targetEntity}
                            </span>
                          ))}
                          {incoming.map((r) => (
                            <span key={r.id} className="badge badge-teal">
                              ← {r.sourceEntity}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {entIdx < entities.length - 1 && (
                      <div
                        style={{
                          alignSelf: 'center',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          gap: 4,
                          color: 'var(--color-primary)',
                        }}
                      >
                        <ArrowRight size={22} />
                        <span style={{ fontSize: '0.7rem', fontWeight: 600 }}>
                          {relationships.find(
                            (r) => r.sourceEntity === ent.name && r.targetEntity === entities[entIdx + 1]?.name
                          )
                            ? cardinalityLabel(
                                relationships.find(
                                  (r) =>
                                    r.sourceEntity === ent.name &&
                                    r.targetEntity === entities[entIdx + 1]?.name
                                ).type
                              )
                            : 'link'}
                        </span>
                      </div>
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="grid-sidebar-split">
        {/* Create Relationship Form */}
        <div className="card">
          <div className="card-header">
            <div className="card-title-group">
              <h2 className="card-title">Add Relationship</h2>
              <p className="card-subtitle">Connect parent primary key to child foreign key</p>
            </div>
          </div>
          <div className="card-body">
            <form onSubmit={handleAddRelationship} className="stack-md">
              <div className="form-group">
                <label className="form-label" htmlFor="rel-src-ent">Source Entity (Parent)</label>
                <select
                  id="rel-src-ent"
                  className="form-select"
                  value={sourceEntity}
                  onChange={(e) => handleSourceEntityChange(e.target.value)}
                >
                  {entities.map((e) => (
                    <option key={e.id} value={e.name}>{e.name}</option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="rel-src-fld">Source Field (PK / Unique)</label>
                <select
                  id="rel-src-fld"
                  className="form-select"
                  value={sourceField}
                  onChange={(e) => setSourceField(e.target.value)}
                >
                  {(sourceEntityObj?.fields || []).map((f) => (
                    <option key={f.id} value={f.name}>
                      {f.name} ({f.dataType}{f.primaryKey ? ' • PK' : ''})
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="rel-tgt-ent">Target Entity (Child)</label>
                <select
                  id="rel-tgt-ent"
                  className="form-select"
                  value={targetEntity}
                  onChange={(e) => handleTargetEntityChange(e.target.value)}
                >
                  {entities.map((e) => (
                    <option key={e.id} value={e.name}>{e.name}</option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="rel-tgt-fld">Target Field (Foreign Key)</label>
                <select
                  id="rel-tgt-fld"
                  className="form-select"
                  value={targetField}
                  onChange={(e) => setTargetField(e.target.value)}
                >
                  {(targetEntityObj?.fields || []).map((f) => (
                    <option key={f.id} value={f.name}>
                      {f.name} ({f.dataType})
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="rel-type">Relationship Type</label>
                <select
                  id="rel-type"
                  className="form-select"
                  value={relType}
                  onChange={(e) => setRelType(e.target.value)}
                >
                  <option value="one-to-one">One-to-One (1:1)</option>
                  <option value="one-to-many">One-to-Many (1:N)</option>
                  <option value="many-to-many">Many-to-Many (N:M – backend supported)</option>
                </select>
              </div>

              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={optional}
                  onChange={(e) => setOptional(e.target.checked)}
                />
                Optional relationship (nullable foreign key allowed)
              </label>

              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={preserveIntegrity}
                  onChange={(e) => setPreserveIntegrity(e.target.checked)}
                />
                Preserve referential integrity for valid records
              </label>

              {(optional || !preserveIntegrity) && (
                <div className="alert alert-warning">
                  <AlertTriangle size={16} style={{ flexShrink: 0 }} />
                  <span style={{ fontSize: '0.8rem' }}>
                    Warning: Optional or un-enforced relationships may produce orphan or null-parent child records.
                  </span>
                </div>
              )}

              <button type="submit" className="btn btn-primary">
                <Plus size={15} /> Add Relationship
              </button>
            </form>
          </div>
        </div>

        {/* Active Relationships & Validation Diagnostics */}
        <div className="card">
          <div className="card-header">
            <div className="card-title-group">
              <h2 className="card-title">Configured Relationships ({relationships.length})</h2>
              <p className="card-subtitle">Referential constraints and orphan-risk diagnostics</p>
            </div>
          </div>

          {relationships.length === 0 ? (
            <div className="empty-state">
              <GitFork size={28} color="#94a3b8" />
              <h3>No relationships configured</h3>
              <p>
                Single-entity schemas work without relationships, or add a link on the left to enforce multi-table PK/FK integrity.
              </p>
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Link</th>
                    <th>Cardinality</th>
                    <th>Integrity</th>
                    <th>Validation Diagnostics</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {relationships.map((rel) => {
                    const diag = relationshipDiagnostics.find((d) => d.id === rel.id);
                    return (
                      <tr key={rel.id}>
                        <td>
                          <div className="mono" style={{ fontWeight: 600 }}>
                            {rel.sourceEntity}.{rel.sourceField}
                          </div>
                          <div className="text-muted mono" style={{ fontSize: '0.78rem' }}>
                            → {rel.targetEntity}.{rel.targetField}
                          </div>
                        </td>
                        <td>
                          <span className="badge badge-blue">{cardinalityLabel(rel.type)}</span>
                          {rel.optional && (
                            <span className="badge badge-orange" style={{ marginLeft: 4 }}>
                              Optional
                            </span>
                          )}
                        </td>
                        <td>
                          <label className="switch" title="Preserve referential integrity">
                            <input
                              type="checkbox"
                              checked={rel.preserveIntegrity}
                              onChange={() => toggleIntegrity(rel.id)}
                            />
                            <span className="switch-slider" />
                          </label>
                        </td>
                        <td>
                          {diag?.issues.length > 0 ? (
                            <div className="text-danger" style={{ fontSize: '0.78rem' }}>
                              {diag.issues.map((m, i) => (
                                <div key={i}>• {m}</div>
                              ))}
                            </div>
                          ) : diag?.warnings.length > 0 ? (
                            <div className="text-warning" style={{ fontSize: '0.78rem' }}>
                              {diag.warnings.map((m, i) => (
                                <div key={i}>• {m}</div>
                              ))}
                            </div>
                          ) : (
                            <span className="badge badge-green">
                              <ShieldCheck size={12} /> Key Types Validated
                            </span>
                          )}
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-danger-outline btn-sm"
                            onClick={() => handleDeleteRelationship(rel.id)}
                            aria-label="Delete relationship"
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
