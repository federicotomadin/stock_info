import { useCallback, useEffect, useState } from 'react'
import { apiUrl, hasApiOriginConfigured } from '../services/servicesAPI'

interface MacroSignal {
  id: string
  label: string
  probPct: number
  source: string
  contribution: number
}

interface MacroRegimeResponse {
  enabled: boolean
  regime: 'risk_on' | 'neutral' | 'risk_off'
  score: number
  summary: string
  signals: MacroSignal[]
  at?: string
  error?: string
}

const regimeLabel: Record<MacroRegimeResponse['regime'], string> = {
  risk_on: 'Risk-on',
  neutral: 'Neutro',
  risk_off: 'Risk-off',
}

export function MacroRegimePanel() {
  const [data, setData] = useState<MacroRegimeResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    if (!hasApiOriginConfigured()) {
      setError('No hay URL de API en este build (VITE_API_ORIGIN).')
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      const response = await fetch(apiUrl('/api/agent/macro-regime'))
      const json = (await response.json()) as MacroRegimeResponse & { error?: string }
      if (!response.ok) {
        throw new Error(json.error ?? `HTTP ${response.status}`)
      }
      setData(json)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar el macro régimen.')
      setData(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  if (loading && !data) {
    return <p className="status loading">Cargando macro régimen del agente…</p>
  }

  if (error) {
    return (
      <div className="macro-regime-panel">
        <h2>Macro régimen</h2>
        <p className="status warning">{error}</p>
        <button type="button" className="secondary-button" onClick={() => void refresh()}>
          Reintentar
        </button>
      </div>
    )
  }

  if (!data?.enabled) {
    return (
      <div className="macro-regime-panel">
        <h2>Macro régimen</h2>
        <p className="fundamentals-footnote">
          Desactivado en el servidor (`AGENT_MACRO_REGIME=false`). Solo lectura; no opera contratos Kalshi.
        </p>
      </div>
    )
  }

  const regimeClass =
    data.regime === 'risk_on' ? 'status loading' : data.regime === 'risk_off' ? 'status warning' : ''

  return (
    <div className="macro-regime-panel">
      <h2>Macro régimen</h2>
      <p className="subtitle">
        Señales que el agente usa para rankear y vetar entradas por sector. Actualizá{' '}
        <code>MACRO_SIGNAL_*_PROB</code> en Render (0–100).
      </p>

      <p className={regimeClass || 'fundamentals-footnote'}>
        <strong>{regimeLabel[data.regime]}</strong> · score {data.score.toFixed(1)}
        {data.at ? ` · ${new Date(data.at).toLocaleString('es-AR')}` : ''}
      </p>
      <p className="fundamentals-footnote">{data.summary}</p>

      <table className="macro-signals-table">
        <thead>
          <tr>
            <th>Señal</th>
            <th>Yes %</th>
            <th>Fuente</th>
            <th>Contrib.</th>
          </tr>
        </thead>
        <tbody>
          {data.signals.map((signal) => (
            <tr key={signal.id}>
              <td>{signal.label}</td>
              <td className="numeric">{signal.probPct}%</td>
              <td>{signal.source}</td>
              <td className="numeric">
                {signal.contribution >= 0 ? '+' : ''}
                {signal.contribution.toFixed(1)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <p className="fundamentals-footnote" style={{ marginTop: '1rem' }}>
        En producción el agente corre en Render; este panel no inicia ni detiene trades.
      </p>

      <button type="button" className="secondary-button" onClick={() => void refresh()}>
        Actualizar
      </button>
    </div>
  )
}