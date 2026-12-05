import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FileCode2,
  Cpu,
  Bug,
  ShieldCheck,
  Download,
  ChevronRight,
  CheckCircle2,
} from 'lucide-react';
import { useSynthForge } from '../../context/SynthForgeContext';

export default function PipelineStepper() {
  const navigate = useNavigate();
  const { activeSchema, anomalies, generatedResult } = useSynthForge();

  const hasSchema = (activeSchema?.entities?.length || 0) > 0;
  const enabledAnomalies = anomalies.filter((a) => a.enabled).length;
  const hasGenerated = Boolean(generatedResult);

  const stages = [
    {
      label: 'Schema',
      meta: `${activeSchema?.entities?.length || 0} entities`,
      ready: hasSchema,
      path: '/schema-studio',
      icon: FileCode2,
    },
    {
      label: 'Defect Injection',
      meta: `${enabledAnomalies} active rules`,
      ready: true,
      path: '/scenario-lab',
      icon: Bug,
    },
    {
      label: 'Generation',
      meta: hasGenerated ? `${generatedResult.validation?.totalRecords || 0} rows` : 'Ready to run',
      ready: hasGenerated,
      path: '/generation',
      icon: Cpu,
    },
    {
      label: 'Validation',
      meta: hasGenerated ? `${generatedResult.validation?.validRate ?? 0}% valid` : 'Pending data',
      ready: hasGenerated,
      path: '/quality',
      icon: ShieldCheck,
    },
    {
      label: 'Export',
      meta: hasGenerated ? 'Artifacts ready' : 'Pending data',
      ready: hasGenerated,
      path: '/export',
      icon: Download,
    },
  ];

  return (
    <div className="card">
      <div className="card-header" style={{ padding: '12px 18px' }}>
        <div className="card-title-group">
          <div className="card-title" style={{ fontSize: '0.92rem' }}>
            Synthetic Data Lifecycle Pipeline
          </div>
          <div className="card-subtitle">
            Click any stage to jump directly into configuration or inspection
          </div>
        </div>
        <span className="badge badge-blue">Interactive Pipeline</span>
      </div>
      <div className="card-body" style={{ padding: '14px 18px' }}>
        <div className="pipeline-bar">
          {stages.map((stage, idx) => {
            const Icon = stage.icon;
            return (
              <React.Fragment key={stage.label}>
                <button
                  type="button"
                  className={`pipeline-node ${stage.ready ? 'ready' : ''}`}
                  onClick={() => navigate(stage.path)}
                >
                  <div
                    className={`stat-icon ${stage.ready ? 'green' : 'blue'}`}
                    style={{ width: 32, height: 32, flexShrink: 0 }}
                  >
                    <Icon size={16} />
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div
                      style={{
                        fontWeight: 600,
                        fontSize: '0.83rem',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 5,
                      }}
                    >
                      {stage.label}
                      {stage.ready && <CheckCircle2 size={13} color="#16a34a" />}
                    </div>
                    <div className="text-muted" style={{ fontSize: '0.73rem' }}>
                      {stage.meta}
                    </div>
                  </div>
                </button>
                {idx < stages.length - 1 && (
                  <ChevronRight size={16} color="#94a3b8" style={{ flexShrink: 0 }} />
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>
    </div>
  );
}
