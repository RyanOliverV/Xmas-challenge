const KEY = 'shelf-life-best-scores'

const load = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY)) ?? {}
  } catch {
    return {}
  }
}

export const getBest = (levelIndex) => load()[levelIndex] ?? 0

// Returns true when the score beats the stored best
export function saveBest(levelIndex, score) {
  const scores = load()
  if (score <= (scores[levelIndex] ?? 0)) return false
  scores[levelIndex] = score
  try {
    localStorage.setItem(KEY, JSON.stringify(scores))
  } catch {
    // storage full or blocked: the best just isn't kept
  }
  return true
}
