import { Routes, Route } from 'react-router-dom'
import Layout from './components/Layout'
import RequireAuth from './components/RequireAuth'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Pages from './pages/Pages'
import Personas from './pages/Personas'
import Scenarios from './pages/Scenarios'
import Speeches from './pages/Speeches'
import Outfits from './pages/Outfits'
import TechnicalSpecs from './pages/TechnicalSpecs'
import PromptGenerator from './pages/PromptGenerator'
import ImageStudio from './pages/ImageStudio'
import BulkGenerator from './pages/BulkGenerator'
import GeneratedPrompts from './pages/GeneratedPrompts'
import ProductionCalendar from './pages/ProductionCalendar'
import ProductionQueue from './pages/ProductionQueue'
import Slots from './pages/Slots'
import AIPrompts from './pages/AIPrompts'
import AIProviders from './pages/AIProviders'
import AIReviewer from './pages/AIReviewer'
import ExportTemplates from './pages/ExportTemplates'
import MinhaConta from './pages/MinhaConta'
import Usuarios from './pages/Usuarios'
import ApiKeys from './pages/ApiKeys'

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<RequireAuth />}>
        <Route element={<Layout />}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/generator" element={<PromptGenerator />} />
          <Route path="/imagens" element={<ImageStudio />} />
          <Route path="/bulk" element={<BulkGenerator />} />
          <Route path="/pages" element={<Pages />} />
          <Route path="/personas" element={<Personas />} />
          <Route path="/scenarios" element={<Scenarios />} />
          <Route path="/speeches" element={<Speeches />} />
          <Route path="/outfits" element={<Outfits />} />
          <Route path="/technical" element={<TechnicalSpecs />} />
          <Route path="/history" element={<GeneratedPrompts />} />
          <Route path="/calendar" element={<ProductionCalendar />} />
          <Route path="/queue" element={<ProductionQueue />} />
          <Route path="/slots" element={<Slots />} />
          <Route path="/ai-prompts" element={<AIPrompts />} />
          <Route path="/ai-providers" element={<AIProviders />} />
          <Route path="/ai-reviewer" element={<AIReviewer />} />
          <Route path="/export-templates" element={<ExportTemplates />} />
          <Route path="/minha-conta" element={<MinhaConta />} />
          <Route path="/usuarios" element={<Usuarios />} />
          <Route path="/api-keys" element={<ApiKeys />} />
        </Route>
      </Route>
    </Routes>
  )
}
