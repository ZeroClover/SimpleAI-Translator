import { createRoot } from 'react-dom/client'
import { App } from './App'
import { emit, listen } from '@tauri-apps/api/event'
import { WebviewWindow } from '@tauri-apps/api/webviewWindow'
import { mutate } from 'swr'
import { MODEL_REFRESH_MINUTES, refreshTranslationModels } from '../common/model-refresh'

import '../common/i18n'

const root = createRoot(document.getElementById('root')!)

void listen('models-refreshed', () => void mutate('settings'))
if (WebviewWindow.getCurrent().label === 'translator') {
    const refresh = () => {
        void refreshTranslationModels()
            .then((success) => {
                if (success) {
                    return emit('models-refreshed')
                }
            })
            .catch(console.error)
    }
    refresh()
    window.setInterval(refresh, MODEL_REFRESH_MINUTES * 60_000)
}

root.render(<App />)
