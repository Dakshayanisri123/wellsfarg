import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { SynthForgeProvider } from './context/SynthForgeContext';
import AppLayout from './components/layout/AppLayout';
import Dashboard from './pages/Dashboard';
import SchemaStudio from './pages/SchemaStudio';
import RelationshipBuilder from './pages/RelationshipBuilder';
import ScenarioLab from './pages/ScenarioLab';
import GenerationStudio from './pages/GenerationStudio';
import DataPreview from './pages/DataPreview';
import QualityInspector from './pages/QualityInspector';
import ExportCenter from './pages/ExportCenter';

export default function App() {
  return (
    <SynthForgeProvider>
      <BrowserRouter>
        <AppLayout>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/schema-studio" element={<SchemaStudio />} />
            <Route path="/relationships" element={<RelationshipBuilder />} />
            <Route path="/scenario-lab" element={<ScenarioLab />} />
            <Route path="/generation" element={<GenerationStudio />} />
            <Route path="/preview" element={<DataPreview />} />
            <Route path="/quality" element={<QualityInspector />} />
            <Route path="/export" element={<ExportCenter />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AppLayout>
      </BrowserRouter>
    </SynthForgeProvider>
  );
}
