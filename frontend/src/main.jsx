// src/main.jsx
// Entrada de la app: carga estilos, aplica el tema guardado y renderiza App
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/global.css'
import App from './app/app.jsx'
import { initTheme } from './shared/services/themeService'

// Aplica el tema: el que el usuario dejo guardado, o si no eligio, el de su celular o computador
initTheme()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
  
)
