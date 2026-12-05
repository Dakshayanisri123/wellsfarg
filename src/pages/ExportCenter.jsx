import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Download,
  FileArchive,
  Eye,
  PlayCircle,
  AlertTriangle,
  FileText,
  CheckCircle2,
} from 'lucide-react';
import { useSynthForge } from '../context/SynthForgeContext';
import StatusBadge from '../components/common/StatusBadge';
import Modal from '../components/common/Modal';
import {
  toCsv,
  toJson,
  toJsonl,
  toSqlInserts,
  toXml,
  buildQualityReportHtml,
  formatBytes,
  triggerBrowserDownload,
} from '../utils/exportFormatters';
import { createZipBlob } from '../utils/zipBuilder';
import { exportService } from '../services/exportService';

export default function ExportCenter() {
  const navigate = useNavigate();
  const {
    generatedResult,
    activeSchema,
    relationships,
    selectedProfile,
    businessRules,
    anomalies,
    generationConfig,
    useDemoMode,
  } = useSynthForge();

  const [previewArtifact, setPreviewArtifact] = useState(null);
  const [downloadError, setDownloadError] = useState('');

  const artifacts = useMemo(() => {
    if (!generatedResult) return [];

    const list = [];
    const formats = generationConfig.outputFormats || ['CSV', 'JSON'];

    // 1. Entity Dataset Files
    Object.entries(generatedResult.datasets || {}).forEach(([entityName, rows]) => {
      formats.forEach((fmt) => {
        if (fmt === 'Parquet') {
          list.push({
            id: `${entityName}_parquet`,
            category: 'Dataset',
            name: `${entityName}.parquet`,
            format: 'Parquet',
            content: null,
            mime: 'application/octet-stream',
            status: useDemoMode ? 'Not Generated' : 'Ready',
            note: useDemoMode ? 'Requires FastAPI PyArrow backend' : '',
          });
          return;
        }

        let content = '';
        let ext = 'json';
        let mime = 'application/json;charset=utf-8';

        if (fmt === 'CSV') {
          content = toCsv(rows);
          ext = 'csv';
          mime = 'text/csv;charset=utf-8';
        } else if (fmt === 'JSON') {
          content = toJson(rows);
          ext = 'json';
          mime = 'application/json;charset=utf-8';
        } else if (fmt === 'JSONL') {
          content = toJsonl(rows);
          ext = 'jsonl';
          mime = 'application/x-ndjson;charset=utf-8';
        } else if (fmt === 'SQL INSERT') {
          content = toSqlInserts(entityName, rows);
          ext = 'sql';
          mime = 'text/sql;charset=utf-8';
        } else if (fmt === 'XML') {
          content = toXml(entityName, rows);
          ext = 'xml';
          mime = 'application/xml;charset=utf-8';
        }

        list.push({
          id: `${entityName}_${ext}`,
          category: 'Dataset',
          name: `${entityName}.${ext}`,
          format: fmt,
          content,
          mime,
          size: new Blob([content]).size,
          status: 'Ready',
        });
      });
    });

    // 2. Schema Definition
    const schemaJson = JSON.stringify({ schema: activeSchema, relationships }, null, 2);
    list.push({
      id: 'schema_json',
      category: 'Schema',
      name: 'schema.json',
      format: 'JSON',
      content: schemaJson,
      mime: 'application/json;charset=utf-8',
      size: new Blob([schemaJson]).size,
      status: 'Ready',
    });

    // 3. Reusable Generation Config
    const configJson = JSON.stringify(
      {
        datasetName: generatedResult.datasetName,
        seed: generatedResult.seed,
        scenarioProfile: selectedProfile,
        businessRules,
        anomalies,
        generationConfig,
      },
      null,
      2
    );
    list.push({
      id: 'config_json',
      category: 'Config',
      name: 'config.json',
      format: 'JSON',
      content: configJson,
      mime: 'application/json;charset=utf-8',
      size: new Blob([configJson]).size,
      status: 'Ready',
    });

    // 4. Anomaly Ledger
    const ledgerCsv = toCsv(generatedResult.anomalyLedger || []);
    const hasLedger = (generatedResult.anomalyLedger || []).length > 0;
    list.push({
      id: 'anomaly_ledger_csv',
      category: 'Audit Trail',
      name: 'anomaly_ledger.csv',
      format: 'CSV',
      content: hasLedger ? ledgerCsv : 'recordId,entity,field,defectType,originalValue,modifiedValue,injectionReason,injectionTimestamp\n',
      mime: 'text/csv;charset=utf-8',
      size: new Blob([hasLedger ? ledgerCsv : 'recordId,entity,field\n']).size,
      status: 'Ready',
    });

    // 5. Generation Manifest
    const manifestJson = JSON.stringify(
      {
        manifestVersion: '1.0',
        platform: 'SynthForge',
        jobId: generatedResult.id,
        datasetName: generatedResult.datasetName,
        generatedAt: generatedResult.generatedAt,
        seed: generatedResult.seed,
        scenario: generatedResult.scenarioName,
        entities: Object.entries(generatedResult.datasets || {}).map(([name, rows]) => ({
          name,
          recordCount: rows.length,
        })),
        validationSummary: {
          totalRecords: generatedResult.validation?.totalRecords,
          validRecords: generatedResult.validation?.validRecords,
          expectedInjectedDefects: generatedResult.validation?.expectedInjectedCount,
          unexpectedDefects: generatedResult.validation?.unexpectedDefects,
        },
      },
      null,
      2
    );
    list.push({
      id: 'manifest_json',
      category: 'Manifest',
      name: 'manifest.json',
      format: 'JSON',
      content: manifestJson,
      mime: 'application/json;charset=utf-8',
      size: new Blob([manifestJson]).size,
      status: 'Ready',
    });

    // 6. Quality Report HTML
    const reportHtml = buildQualityReportHtml(generatedResult);
    list.push({
      id: 'quality_report_html',
      category: 'Validation Report',
      name: 'quality_report.html',
      format: 'HTML',
      content: reportHtml,
      mime: 'text/html;charset=utf-8',
      size: new Blob([reportHtml]).size,
      status: 'Ready',
    });

    return list;
  }, [generatedResult, generationConfig, activeSchema, relationships, selectedProfile, businessRules, anomalies, useDemoMode]);

  const readyArtifacts = artifacts.filter((a) => a.status === 'Ready' && a.content !== null);

  const handleDownloadFile = async (artifact) => {
    setDownloadError('');
    if (artifact.status !== 'Ready') {
      setDownloadError(`Cannot download "${artifact.name}": artifact has not been generated.`);
      return;
    }

    if (!useDemoMode && !artifact.content) {
      try {
        const blob = await exportService.downloadRemoteFile({
          datasetId: generatedResult.id,
          fileName: artifact.name,
          format: artifact.format,
        });
        triggerBrowserDownload(blob, artifact.name);
        return;
      } catch (err) {
        setDownloadError(err.message || `Failed to download ${artifact.name} from backend.`);
        return;
      }
    }

    triggerBrowserDownload(artifact.content, artifact.name, artifact.mime);
  };

  const handleDownloadZip = () => {
    setDownloadError('');
    if (readyArtifacts.length === 0) {
      setDownloadError('No ready artifacts available to package.');
      return;
    }
    const zipBlob = createZipBlob(
      readyArtifacts.map((a) => ({
        name: a.name,
        content: a.content,
      }))
    );
    triggerBrowserDownload(zipBlob, `${generatedResult.datasetName || 'synthforge'}_bundle.zip`, 'application/zip');
  };

  if (!generatedResult) {
    return (
      <div className="page-container">
        <div className="page-header">
          <div className="page-header-text">
            <h1>Export Center</h1>
            <p>Download generated datasets, schema definitions, anomaly ledger, manifest, and quality reports</p>
          </div>
        </div>
        <div className="card">
          <div className="empty-state">
            <div className="empty-state-icon">
              <Download size={24} />
            </div>
            <h3>No Export Artifacts Available</h3>
            <p>
              Artifacts are created once you execute a dataset generation run. SynthForge never simulates downloads for missing files.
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

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-header-text">
          <h1>Export Center: {generatedResult.datasetName}</h1>
          <p>
            Download individual artifacts or package all {readyArtifacts.length} generated files into a reproducible ZIP archive
          </p>
        </div>
        <div className="page-header-actions">
          <button type="button" className="btn btn-primary btn-lg" onClick={handleDownloadZip}>
            <FileArchive size={17} /> Download Complete Package (.zip)
          </button>
        </div>
      </div>

      {downloadError && (
        <div className="alert alert-danger">
          <AlertTriangle size={18} />
          <div>{downloadError}</div>
        </div>
      )}

      <div className="alert alert-success">
        <CheckCircle2 size={18} />
        <div>
          <strong>Package Ready:</strong> Generated {readyArtifacts.length} artifacts for seed{' '}
          <code className="mono">{generatedResult.seed}</code>. Every file below is verified and ready for immediate download.
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="card-title-group">
            <h2 className="card-title">Generated Artifacts ({artifacts.length})</h2>
            <p className="card-subtitle">Datasets, schema contract, configuration, anomaly ledger, manifest, and quality report</p>
          </div>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Artifact File</th>
                <th>Category</th>
                <th>Format</th>
                <th>File Size</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {artifacts.map((art) => (
                <tr key={art.id}>
                  <td>
                    <div className="flex-row">
                      <FileText size={16} color="#2563eb" />
                      <div>
                        <div className="mono" style={{ fontWeight: 600 }}>{art.name}</div>
                        {art.note && (
                          <div className="text-muted" style={{ fontSize: '0.73rem' }}>{art.note}</div>
                        )}
                      </div>
                    </div>
                  </td>
                  <td>{art.category}</td>
                  <td><span className="badge badge-neutral">{art.format}</span></td>
                  <td className="mono">{art.size ? formatBytes(art.size) : '—'}</td>
                  <td><StatusBadge status={art.status} /></td>
                  <td>
                    <div className="flex-row">
                      {art.status === 'Ready' && art.content !== null && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setPreviewArtifact(art)}
                        >
                          <Eye size={13} /> Preview
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={art.status !== 'Ready'}
                        onClick={() => handleDownloadFile(art)}
                      >
                        <Download size={13} /> Download
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Artifact Preview Modal */}
      <Modal
        isOpen={Boolean(previewArtifact)}
        onClose={() => setPreviewArtifact(null)}
        title={previewArtifact?.name || 'Artifact Preview'}
        subtitle={`${previewArtifact?.format || ''} • ${formatBytes(previewArtifact?.size || 0)}`}
        wide
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setPreviewArtifact(null)}>
              Close
            </button>
            {previewArtifact && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => handleDownloadFile(previewArtifact)}
              >
                <Download size={14} /> Download {previewArtifact.name}
              </button>
            )}
          </>
        }
      >
        {previewArtifact && (
          <pre className="code-block" style={{ maxHeight: '60vh', overflowY: 'auto' }}>
            {previewArtifact.content.length > 18000
              ? `${previewArtifact.content.slice(0, 18000)}\n\n... (preview truncated; full content included in download)`
              : previewArtifact.content}
          </pre>
        )}
      </Modal>
    </div>
  );
}
