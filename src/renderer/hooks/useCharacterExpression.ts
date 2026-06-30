import { useMemo } from 'react'

const EXPRESSION_KEYWORDS: Record<string, string[]> = {
  happy: ['happy', 'smile', 'grin', 'laugh', 'joy', 'delight', 'glad', 'wonderful', 'great'],
  sad: ['sad', 'cry', 'tears', 'mourn', 'grief', 'sorry', 'apologize', 'regret', 'miss'],
  angry: ['angry', 'mad', 'furious', 'rage', 'annoy', 'irritate', 'frustrat', 'piss'],
  surprised: ['surprise', 'shock', 'astonish', 'amaze', 'wow', 'unexpect', 'sudden'],
  afraid: ['afraid', 'scared', 'fear', 'terrify', 'horror', 'dread', 'panic', 'nervous'],
  neutral: [],
}

const DEFAULT_EXPRESSION = 'neutral'

export function extractExpressionTag(text: string): string | null {
  const match = text.match(/<expression>(\w+)<\/expression>/)
  return match ? match[1] : null
}

export function guessExpression(text: string): string {
  const lower = text.toLowerCase()
  let bestMatch = DEFAULT_EXPRESSION
  let bestScore = 0

  for (const [expression, keywords] of Object.entries(EXPRESSION_KEYWORDS)) {
    if (keywords.length === 0) continue
    let score = 0
    for (const kw of keywords) {
      const regex = new RegExp(`\\b${kw}\\w*`, 'gi')
      const matches = lower.match(regex)
      if (matches) score += matches.length
    }
    if (score > bestScore) {
      bestScore = score
      bestMatch = expression
    }
  }

  return bestMatch
}

export function useCharacterExpression(
  messageText: string,
  availableExpressions: string[] | null,
): string | null {
  return useMemo(() => {
    if (!availableExpressions || availableExpressions.length === 0) return null

    const tagExpr = extractExpressionTag(messageText)
    if (tagExpr && availableExpressions.includes(tagExpr)) return tagExpr

    const guessed = guessExpression(messageText)
    if (availableExpressions.includes(guessed)) return guessed

    return availableExpressions[0]
  }, [messageText, availableExpressions])
}
