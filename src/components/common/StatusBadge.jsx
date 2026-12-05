import React from 'react';
import { CheckCircle2, AlertTriangle, XCircle, Sparkles, Info } from 'lucide-react';

export default function StatusBadge({ status }) {
  const norm = String(status || '').toLowerCase();

  if (norm === 'passed' || norm === 'valid' || norm === 'validated' || norm === 'ready') {
    return (
      <span className="badge badge-green">
        <CheckCircle2 size={12} />
        {status}
      </span>
    );
  }
  if (norm === 'warning' || norm === 'attention' || norm === 'anomaly') {
    return (
      <span className="badge badge-orange">
        <AlertTriangle size={12} />
        {status}
      </span>
    );
  }
  if (norm === 'failed' || norm === 'invalid' || norm === 'error' || norm === 'not generated') {
    return (
      <span className="badge badge-red">
        <XCircle size={12} />
        {status}
      </span>
    );
  }
  if (norm.includes('expected')) {
    return (
      <span className="badge badge-purple">
        <Sparkles size={12} />
        {status}
      </span>
    );
  }
  return (
    <span className="badge badge-neutral">
      <Info size={12} />
      {status}
    </span>
  );
}
