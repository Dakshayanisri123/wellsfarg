/**
 * Formatters for CSV, JSON, JSONL, SQL INSERT, XML, HTML Quality Report, and Manifest.
 */

export function toCsv(rows) {
  if (!rows || rows.length === 0) return '';
  const headers = Array.from(
    rows.reduce((set, row) => {
      Object.keys(row).forEach((k) => set.add(k));
      return set;
    }, new Set())
  );
  const escapeCell = (val) => {
    if (val === null || val === undefined) return '';
    const str = typeof val === 'object' ? JSON.stringify(val) : String(val);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const lines = [headers.join(',')];
  rows.forEach((row) => {
    lines.push(headers.map((h) => escapeCell(row[h])).join(','));
  });
  return lines.join('\n');
}

export function toJson(rows) {
  return JSON.stringify(rows || [], null, 2);
}

export function toJsonl(rows) {
  return (rows || []).map((r) => JSON.stringify(r)).join('\n');
}

export function toSqlInserts(tableName, rows) {
  if (!rows || rows.length === 0) return `-- No rows generated for ${tableName}\n`;
  const lines = [`-- Synthetic SQL INSERT statements for ${tableName}`, ''];
  rows.forEach((row) => {
    const cols = Object.keys(row);
    const vals = cols.map((c) => formatSqlLiteral(row[c]));
    lines.push(`INSERT INTO ${tableName} (${cols.join(', ')}) VALUES (${vals.join(', ')});`);
  });
  return lines.join('\n');
}

function formatSqlLiteral(val) {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'number') return Number.isFinite(val) ? String(val) : 'NULL';
  if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE';
  const str = typeof val === 'object' ? JSON.stringify(val) : String(val);
  return `'${str.replace(/'/g, "''")}'`;
}

export function toXml(entityName, rows) {
  const esc = (s) =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  const lines = ['<?xml version="1.0" encoding="UTF-8"?>', `<${entityName}_dataset>`];
  (rows || []).forEach((row) => {
    lines.push(`  <record>`);
    Object.entries(row).forEach(([k, v]) => {
      const cleanKey = k.replace(/[^a-zA-Z0-9_-]/g, '_');
      const val = v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
      lines.push(`    <${cleanKey}>${esc(val)}</${cleanKey}>`);
    });
    lines.push(`  </record>`);
  });
  lines.push(`</${entityName}_dataset>`);
  return lines.join('\n');
}

export function buildQualityReportHtml(result) {
  if (!result || !result.validation) return '';
  const v = result.validation;
  const checkRows = v.checks
    .map(
      (c) => `
      <tr>
        <td><strong>${escapeHtml(c.name)}</strong><br><small>${escapeHtml(c.description)}</small></td>
        <td>${c.passed}</td>
        <td>${c.expected}</td>
        <td>${c.failed}</td>
        <td><span class="badge">${escapeHtml(c.status)}</span></td>
      </tr>`
    )
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>SynthForge Quality Report - ${escapeHtml(result.datasetName)}</title>
  <style>
    body { font-family: Arial, sans-serif; color: #0f172a; margin: 32px; background: #f8fafc; }
    .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 20px; margin-bottom: 20px; }
    .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; }
    .metric { background: #f1f5f9; padding: 12px; border-radius: 8px; }
    .metric h4 { margin: 0 0 6px; font-size: 12px; color: #475569; }
    .metric p { margin: 0; font-size: 22px; font-weight: bold; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; }
    th, td { border-bottom: 1px solid #e2e8f0; padding: 10px; text-align: left; font-size: 13px; }
    th { background: #f8fafc; }
    .badge { padding: 3px 8px; border-radius: 999px; background: #e2e8f0; font-size: 12px; }
  </style>
</head>
<body>
  <h1>SynthForge Dataset Quality Report</h1>
  <p>Dataset: <strong>${escapeHtml(result.datasetName)}</strong> | Scenario: ${escapeHtml(result.scenarioName)} | Seed: ${result.seed} | Generated: ${escapeHtml(result.generatedAt)}</p>
  <div class="card">
    <div class="grid">
      <div class="metric"><h4>Total Records</h4><p>${v.totalRecords}</p></div>
      <div class="metric"><h4>Valid Records</h4><p>${v.validRecords} (${v.validRate}%)</p></div>
      <div class="metric"><h4>Expected Injected Defects</h4><p>${v.expectedDefectsDetected}</p></div>
      <div class="metric"><h4>Unexpected Defects</h4><p>${v.unexpectedDefects}</p></div>
    </div>
  </div>
  <div class="card">
    <h2>Validation Checks</h2>
    <table>
      <thead><tr><th>Check</th><th>Passed</th><th>Expected Defects</th><th>Unexpected Failures</th><th>Status</th></tr></thead>
      <tbody>${checkRows}</tbody>
    </table>
  </div>
</body>
</html>`;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function triggerBrowserDownload(content, filename, mimeType = 'text/plain;charset=utf-8') {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
