import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import './index.css'
import App from './App'

// 直接打开网址（地址里没有指定某一页）时，从开场引导开始：引导 → 选择身份 → 对应身份的主页。
// 用户点名的顺序。地址里带着具体页面时（比如在某一页上刷新）留在那一页。
if (window.location.hash === '' || window.location.hash === '#') window.history.replaceState(null, '', '#/welcome')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </StrictMode>,
)
