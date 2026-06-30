import storage from '@/storage'
import type { ExpressionMap } from './types'

interface ExpressionStoreData {
  expressions: Record<string, ExpressionMap> // characterId → expressionName → storageKey
}

export interface ExpressionStore {
  saveExpressions(
    characterId: string,
    expressions: Record<string, string>, // name → base64 PNG data
  ): Promise<ExpressionMap>
  getExpressions(characterId: string): Promise<ExpressionMap | null>
  deleteExpressions(characterId: string): Promise<void>
}

export function createExpressionStore(): ExpressionStore {
  const dataKey = 'expression_store'

  async function getData(): Promise<ExpressionStoreData> {
    return storage.getItem<ExpressionStoreData>(dataKey, { expressions: {} })
  }

  async function saveData(data: ExpressionStoreData): Promise<void> {
    await storage.setItemNow(dataKey, data)
  }

  return {
    async saveExpressions(characterId, expressions) {
      const data = await getData()
      const expressionMap: ExpressionMap = {}

      for (const [name, base64Data] of Object.entries(expressions)) {
        const storageKey = `char_expr:${characterId}:${name}`
        await storage.setBlob(storageKey, base64Data)
        expressionMap[name] = storageKey
      }

      data.expressions[characterId] = expressionMap
      await saveData(data)
      return expressionMap
    },

    async getExpressions(characterId) {
      const data = await getData()
      const map = data.expressions[characterId]
      if (!map || Object.keys(map).length === 0) return null
      return map
    },

    async deleteExpressions(characterId) {
      const data = await getData()
      const map = data.expressions[characterId]
      if (map) {
        for (const storageKey of Object.values(map)) {
          await storage.delBlob(storageKey)
        }
        delete data.expressions[characterId]
        await saveData(data)
      }
    },
  }
}

let _expressionStore: ExpressionStore | null = null

export function getExpressionStore(): ExpressionStore {
  if (!_expressionStore) {
    _expressionStore = createExpressionStore()
  }
  return _expressionStore
}
