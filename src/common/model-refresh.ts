import { dequal } from 'dequal'
import { getEngine } from './engines'
import type { ModelFetcher } from './engines/interfaces'
import { filterChatModels, sortModelIds } from './engines/model-filter'
import type { ProviderConfig } from './types'
import { getSettings, setSettings } from './utils'

export const MODEL_REFRESH_MINUTES = 24 * 60

export async function refreshTranslationModels(options: { provider?: ProviderConfig; fetcher?: ModelFetcher } = {}) {
    const targets = options.provider ? [options.provider] : (await getSettings()).providers
    const results = new Map<string, { provider: ProviderConfig; ids: string[] }>()
    await Promise.allSettled(
        targets.map(async (provider) => {
            if (!provider.apiKey.trim()) {
                return
            }
            const models = await getEngine(provider).listModels(options.fetcher)
            const ids = filterChatModels(models.map(({ id }) => id).filter((id) => id.trim()))
            if (ids.length) {
                results.set(provider.id, { provider, ids: sortModelIds(ids) })
            }
        })
    )
    if (!results.size) {
        return false
    }

    // Merge once against the latest selections and preferences. A response for an edited
    // or deleted Provider cannot tell us which of its current models are available.
    await setSettings((current) => {
        let { defaultModel } = current
        const available = new Map<string, Set<string>>()
        const providers = current.providers.map((provider) => {
            const result = results.get(provider.id)
            if (!result || !dequal(provider, result.provider)) {
                return provider
            }
            const { ids } = result
            const models = new Set(ids)
            available.set(provider.id, models)
            if (
                (defaultModel?.providerId ?? current.defaultProviderId) === provider.id &&
                (!defaultModel || !models.has(defaultModel.model))
            ) {
                defaultModel = { providerId: provider.id, model: ids[0] }
            }
            return { ...provider, modelOptions: ids, model: models.has(provider.model) ? provider.model : ids[0] }
        })
        const controls = current.providerModelOutputControls ?? []
        const retained = controls.filter(({ providerId, model }) => available.get(providerId)?.has(model) ?? true)
        return {
            ...(!dequal(providers, current.providers) ? { providers } : {}),
            ...(!dequal(defaultModel, current.defaultModel) ? { defaultModel } : {}),
            ...(retained.length !== controls.length ? { providerModelOutputControls: retained } : {}),
        }
    })
    return true
}
