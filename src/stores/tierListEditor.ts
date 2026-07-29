import { create } from 'zustand'

export type EditorCharacter = { id: number; name: string; imageUrl: string | null }
export type EditorTier = { id: number; name: string; color: string; order: number }

export const UNRANKED = 'unranked'

interface TierListEditorState {
  tierListId: number
  status: 'in_progress' | 'validated'
  tiers: EditorTier[]
  // cle = 'unranked' ou String(tier.id), valeur = ids de persos ordonnes
  containers: Record<string, number[]>
  charactersById: Record<number, EditorCharacter>

  init: (data: {
    tierListId: number
    status: 'in_progress' | 'validated'
    tiers: EditorTier[]
    placements: { characterId: number; tierId: number; position: number }[]
    characters: EditorCharacter[]
  }) => void

  findContainer: (characterId: number) => string | undefined
  moveCharacter: (characterId: number, toContainer: string, toIndex: number) => void
  addTier: (tier: EditorTier) => void
  renameTier: (tierId: number, name: string) => void
  recolorTier: (tierId: number, color: string) => void
  removeTier: (tierId: number) => void
  reorderTiers: (tierIds: number[]) => void
  setStatus: (status: 'in_progress' | 'validated') => void
}

export const useTierListEditorStore = create<TierListEditorState>((set, get) => ({
  tierListId: 0,
  status: 'in_progress',
  tiers: [],
  containers: {},
  charactersById: {},

  init: ({ tierListId, status, tiers, placements, characters }) => {
    const containers: Record<string, number[]> = { [UNRANKED]: [] }
    for (const tier of tiers) containers[String(tier.id)] = []

    const placed = new Set<number>()
    for (const p of [...placements].sort((a, b) => a.position - b.position)) {
      containers[String(p.tierId)]?.push(p.characterId)
      placed.add(p.characterId)
    }
    for (const c of characters) {
      if (!placed.has(c.id)) containers[UNRANKED].push(c.id)
    }

    set({
      tierListId,
      status,
      tiers: [...tiers].sort((a, b) => a.order - b.order),
      containers,
      charactersById: Object.fromEntries(characters.map((c) => [c.id, c])),
    })
  },

  findContainer: (characterId) => {
    const { containers } = get()
    return Object.keys(containers).find((key) => containers[key].includes(characterId))
  },

  moveCharacter: (characterId, toContainer, toIndex) => {
    set((state) => {
      const fromContainer = Object.keys(state.containers).find((key) =>
        state.containers[key].includes(characterId),
      )
      if (!fromContainer) return state

      const containers = { ...state.containers }
      containers[fromContainer] = containers[fromContainer].filter((id) => id !== characterId)
      const destination = [...containers[toContainer]]
      destination.splice(toIndex, 0, characterId)
      containers[toContainer] = destination

      return { containers }
    })
  },

  addTier: (tier) =>
    set((state) => ({
      tiers: [...state.tiers, tier],
      containers: { ...state.containers, [String(tier.id)]: [] },
    })),

  renameTier: (tierId, name) =>
    set((state) => ({
      tiers: state.tiers.map((t) => (t.id === tierId ? { ...t, name } : t)),
    })),

  recolorTier: (tierId, color) =>
    set((state) => ({
      tiers: state.tiers.map((t) => (t.id === tierId ? { ...t, color } : t)),
    })),

  removeTier: (tierId) =>
    set((state) => {
      const key = String(tierId)
      const orphans = state.containers[key] ?? []
      const containers = { ...state.containers }
      delete containers[key]
      containers[UNRANKED] = [...containers[UNRANKED], ...orphans]

      return {
        tiers: state.tiers.filter((t) => t.id !== tierId),
        containers,
      }
    }),

  reorderTiers: (tierIds) =>
    set((state) => {
      const byId = new Map(state.tiers.map((t) => [t.id, t]))
      return {
        tiers: tierIds.map((id, order) => ({ ...byId.get(id)!, order })),
      }
    }),

  setStatus: (status) => set({ status }),
}))
