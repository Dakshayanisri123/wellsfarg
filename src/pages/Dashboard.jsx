import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Database,
  Rows3,
  ShieldCheck,
  Bug,
  PlusCircle,
  Upload,
  PlayCircle,
  Compass,
  ArrowRight,
  GitFork,
  Activity,
  Webhook,
  ClipboardList,
  RotateCcw,
  Eye,
  Sparkles,
} from 'lucide-react';
import { useSynthForge } from '../context/SynthForgeContext';
import { DEMO_TEMPLATES } from '../data/templates';
import PipelineStepper from '../components/common/PipelineStepper';
import StatusBadge from '../components/common/StatusBadge';
import Modal from '../components/common/Modal';

const TEMPLATE_ICONS = {
  relational_etl: GitFork,
  streaming_events: Activity,
  api_payloads: Webhook,
  web_forms: ClipboardList,
};

export default function Dashboard() {
  const navigate = useNavigate();
  const {
    history,
    useDemoMode,
    loadTemplate,
    replayFromHistory,
    generatedResult,
  } = useSynthForge();

  const [detailJob, setDetailJob] = useState(null);

  const totalDatasets = history.length;
  const totalRecords = history.reduce((sum, item) => sum + (Number(item.recordCount) || 0), 0);
  const avgSuccessRate =
    history.length > 0
      ? (history.reduce((sum, item) => sum + (Number(item.validRate) || 0), 0) / history.length).toFixed(1)
      : '0.0';
  const totalDefectsInjected = history.reduce((sum, item) => sum + (Number(item.defectsInjected) || 0), 0);

  const handleStartTemplate = (templateId) => {
    loadTemplate(templateId);
    navigate('/schema-studio');
  };

  const handleReplay = (item) => {
    replayFromHistory(item);
    navigate('/generation');
  };

  return (
    <div className="page-container">
      {/* Welcome Banner */}
      <div className="card" style={{ background: 'linear-gradient(120deg, #0f172a 0%, #1e3a8a 100%)', color: '#ffffff', border: 'none' }}>
        <div className="card-body" style={{ padding: '26px 28px' }}>
          <div className="flex-between" style={{ gap: 20 }}>
            <div style={{ maxWidth: 680 }}>
              <div className="flex-row" style={{ marginBottom: 10 }}>
                <span
                  className="badge"
                  style={{
                    background: 'rgba(255,255,255,0.14)',
                    color: '#e0f2fe',
                    borderColor: 'rgba(255,255,255,0.2)',
                  }}
                >
                  <Sparkles size={12} />
                  {useDemoMode ? 'Demo Mode Active (Fictional Metrics)' : 'Connected to FastAPI Backend'}
                </span>
                <span
                  className="badge"
                  style={{
                    background: 'rgba(13,148,136,0.28)',
                    color: '#ccfbf1',
                    borderColor: 'rgba(153,246,228,0.35)',
                  }}
                >
                  Wells Fargo CodeITOn 2026
                </span>
              </div>
              <h1 style={{ fontSize: '1.75rem', fontWeight: 700, letterSpacing: '-0.02em', color: '#ffffff' }}>
                Welcome to SynthForge
              </h1>
              <p style={{ marginTop: 6, color: '#cbd5e1', fontSize: '0.96rem' }}>
                Your intelligent synthetic data generation workspace. Design schemas, wire entity relationships, inject traceable anomalies, and validate QA datasets without touching production data.
              </p>
            </div>

            <div className="flex-row" style={{ flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-primary"
                style={{ background: '#2563eb', borderColor: '#3b82f6' }}
                onClick={() => navigate('/generation')}
              >
                <PlayCircle size={16} />
                Generate Dataset
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ background: 'rgba(255,255,255,0.1)', color: '#ffffff', borderColor: 'rgba(255,255,255,0.25)' }}
                onClick={() => navigate('/schema-studio')}
              >
                <PlusCircle size={16} />
                Create New Schema
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Visual Pipeline Strip */}
      <PipelineStepper />

      {/* Statistics Cards */}
      <div className="grid-4">
        <div className="stat-card">
          <div className="stat-card-top">
            <span className="stat-label">Total Datasets Generated</span>
            <div className="stat-icon blue">
              <Database size={18} />
            </div>
          </div>
          <div className="stat-value">{totalDatasets}</div>
          <div className="stat-meta">
            {useDemoMode ? 'Demo workspace + session runs' : 'Live backend job history'}
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-card-top">
            <span className="stat-label">Total Records Generated</span>
            <div className="stat-icon teal">
              <Rows3 size={18} />
            </div>
          </div>
          <div className="stat-value">{totalRecords.toLocaleString()}</div>
          <div className="stat-meta">100% fictional synthetic entities</div>
        </div>

        <div className="stat-card">
          <div className="stat-card-top">
            <span className="stat-label">Validation Success Rate</span>
            <div className="stat-icon green">
              <ShieldCheck size={18} />
            </div>
          </div>
          <div className="stat-value">{avgSuccessRate}%</div>
          <div className="stat-meta">Average clean records across runs</div>
        </div>

        <div className="stat-card">
          <div className="stat-card-top">
            <span className="stat-label">Defects Injected</span>
            <div className="stat-icon purple">
              <Bug size={18} />
            </div>
          </div>
          <div className="stat-value">{totalDefectsInjected}</div>
          <div className="stat-meta">Traceable via Anomaly Ledger</div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="card">
        <div className="card-header">
          <div className="card-title-group">
            <h2 className="card-title">Quick Actions</h2>
            <p className="card-subtitle">Jump into common synthetic data engineering workflows</p>
          </div>
        </div>
        <div className="card-body">
          <div className="grid-4">
            <button
              type="button"
              className="btn btn-secondary btn-lg"
              style={{ justifyContent: 'space-between' }}
              onClick={() => navigate('/schema-studio?mode=manual')}
            >
              <span className="flex-row">
                <PlusCircle size={17} color="#2563eb" /> Create New Schema
              </span>
              <ArrowRight size={15} />
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-lg"
              style={{ justifyContent: 'space-between' }}
              onClick={() => navigate('/schema-studio?mode=import')}
            >
              <span className="flex-row">
                <Upload size={17} color="#7c3aed" /> Import Schema
              </span>
              <ArrowRight size={15} />
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-lg"
              style={{ justifyContent: 'space-between' }}
              onClick={() => navigate('/generation')}
            >
              <span className="flex-row">
                <PlayCircle size={17} color="#0d9488" /> Generate Dataset
              </span>
              <ArrowRight size={15} />
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-lg"
              style={{ justifyContent: 'space-between' }}
              onClick={() => {
                const el = document.getElementById('templates-section');
                if (el) el.scrollIntoView({ behavior: 'smooth' });
              }}
            >
              <span className="flex-row">
                <Compass size={17} color="#d97706" /> Explore Templates
              </span>
              <ArrowRight size={15} />
            </button>
          </div>
        </div>
      </div>

      {/* Quick-Start Templates */}
      <div id="templates-section" className="stack-md">
        <div className="flex-between">
          <div>
            <h2 style={{ fontSize: '1.15rem', fontWeight: 700 }}>Quick-Start Hackathon Scenarios</h2>
            <p className="text-muted" style={{ fontSize: '0.84rem' }}>
              One-click templates preloaded with schemas, relationships, distributions, and defect injection profiles
            </p>
          </div>
          {generatedResult && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => navigate('/preview')}
            >
              View Latest Generated Dataset
            </button>
          )}
        </div>

        <div className="grid-4">
          {DEMO_TEMPLATES.map((tpl) => {
            const Icon = TEMPLATE_ICONS[tpl.id] || Database;
            return (
              <div key={tpl.id} className="card" style={{ display: 'flex', flexDirection: 'column' }}>
                <div className="card-body" style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div className="flex-between">
                    <div className={`stat-icon ${tpl.accent}`}>
                      <Icon size={18} />
                    </div>
                    <span className={`badge badge-${tpl.accent}`}>{tpl.badge}</span>
                  </div>
                  <div>
                    <h3 style={{ fontSize: '1.02rem', fontWeight: 700 }}>{tpl.title}</h3>
                    <p className="text-muted" style={{ fontSize: '0.81rem', marginTop: 5 }}>
                      {tpl.description}
                    </p>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 'auto' }}>
                    {tpl.exampleTypes.map((type) => (
                      <span key={type} className="badge badge-neutral" style={{ fontSize: '0.7rem' }}>
                        {type}
                      </span>
                    ))}
                  </div>
                </div>
                <div style={{ padding: '12px 20px', borderTop: '1px solid var(--color-border)', background: 'var(--color-surface-muted)' }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ width: '100%' }}
                    onClick={() => handleStartTemplate(tpl.id)}
                  >
                    Start Template
                    <ArrowRight size={15} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Recent Activity / Generation History */}
      <div className="card">
        <div className="card-header">
          <div className="card-title-group">
            <h2 className="card-title">Recent Activity & Generation History</h2>
            <p className="card-subtitle">
              Track past synthetic runs, inspect metrics, or replay configurations with identical seeds
            </p>
          </div>
          {useDemoMode && <span className="badge badge-purple">Includes Demo History</span>}
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Dataset Name</th>
                <th>Scenario</th>
                <th>Record Count</th>
                <th>Generation Date</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {history.map((item) => (
                <tr key={item.id}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{item.datasetName}</div>
                    <div className="text-muted mono" style={{ fontSize: '0.73rem' }}>
                      Seed: {item.seed} {item.isDemoHistory ? '• Demo' : ''}
                    </div>
                  </td>
                  <td>
                    <span>{item.scenario}</span>
                    {item.profileName && (
                      <div className="text-muted" style={{ fontSize: '0.74rem' }}>
                        {item.profileName}
                      </div>
                    )}
                  </td>
                  <td className="mono">{Number(item.recordCount).toLocaleString()}</td>
                  <td className="text-muted">{item.createdAt}</td>
                  <td>
                    <StatusBadge status={item.status} />
                  </td>
                  <td>
                    <div className="flex-row">
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setDetailJob(item)}
                      >
                        <Eye size={13} /> Details
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => handleReplay(item)}
                        title="Replay this configuration and seed in Generation Studio"
                      >
                        <RotateCcw size={13} /> Replay
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Job Details Modal */}
      <Modal
        isOpen={Boolean(detailJob)}
        onClose={() => setDetailJob(null)}
        title={detailJob?.datasetName || 'Dataset Run Details'}
        subtitle={`Scenario: ${detailJob?.scenario || ''} • Seed: ${detailJob?.seed || ''}`}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setDetailJob(null)}>
              Close
            </button>
            {detailJob && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  const target = detailJob;
                  setDetailJob(null);
                  handleReplay(target);
                }}
              >
                <RotateCcw size={15} /> Replay in Generation Studio
              </button>
            )}
          </>
        }
      >
        {detailJob && (
          <div className="stack-md">
            <div className="grid-2">
              <div className="stat-card">
                <span className="stat-label">Total Records</span>
                <span className="stat-value" style={{ fontSize: '1.35rem' }}>
                  {detailJob.recordCount}
                </span>
              </div>
              <div className="stat-card">
                <span className="stat-label">Valid Rate</span>
                <span className="stat-value" style={{ fontSize: '1.35rem' }}>
                  {detailJob.validRate}%
                </span>
              </div>
            </div>
            <div className="alert alert-info">
              <Database size={16} />
              <div>
                Defects injected in this run: <strong>{detailJob.defectsInjected}</strong>. Click{' '}
                <strong>Replay in Generation Studio</strong> to reproduce the exact dataset using seed{' '}
                <code className="mono">{detailJob.seed}</code>.
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
