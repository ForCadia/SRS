import { create } from 'zustand'
import { api } from '../services/api'

const initialState = {
  npcs: [],
  scenarios: [],
  currentScenario: null,
  currentDay: 1,
  currentTurn: 1,
  currentPage: 'dashboard',
  dialogueHistory: [],
  memoryNodes: [],
  memoryEdges: [],
  beliefs: [],
  trustNetwork: {},
  events: [],
  activityFeed: [],
  simulationRunning: false,
  thinkingNPC: null,
  pendingMemoryUpdates: [],
  propagationQueue: [],
  currentConsensus: 0,
  currentEmotion: {},
  currentGoal: {},
  evaluationData: {
    memoryAccuracy: 87,
    beliefConsistency: 92,
    conflictResolution: 78,
    narrativeQuality: 84,
    trustStability: 89,
    timelineConsistency: 86,
  },
}

export const useStore = create((set, get) => ({
  ...initialState,

  loadData: async (npcs, scenarios, memory) => {
    const trustNetwork = {}
    npcs.forEach(npc => {
      trustNetwork[npc.id] = npc.trustNetwork
    })
    set({
      npcs,
      scenarios,
      currentScenario: scenarios[0],
      memoryNodes: memory.nodes,
      memoryEdges: memory.edges,
      activityFeed: [
        { time: '15:30', message: 'Thomas updated belief', type: 'belief' },
        { time: '15:32', message: 'Player revealed evidence', type: 'player' },
        { time: '15:33', message: 'Propagation completed', type: 'system' },
      ],
    })
  },

  setCurrentScenario: (scenario) => set({ currentScenario: scenario }),

  setCurrentPage: (page) => set({ currentPage: page }),

  createScenario: () => {
    const newScenario = {
      id: `scenario-${Date.now()}`,
      name: 'New Scenario',
      location: 'Unknown Location',
      description: 'A new narrative scenario waiting to be developed.',
      participants: [],
      totalDays: 7,
      timeline: Array.from({ length: 7 }, (_, i) => ({
        id: `day-${i + 1}`,
        day: i + 1,
        title: `Day ${i + 1}`,
        description: 'Default day description',
        participants: [],
        informationReleased: [],
        memoryChange: 'No memory changes planned',
        trustEffect: {},
      })),
    }
    set(state => ({
      scenarios: [...state.scenarios, newScenario],
      currentScenario: newScenario,
    }))
    get().addActivity('New scenario created', 'system')
  },

  advanceTurn: () => {
    const { currentTurn, currentDay, currentScenario } = get()
    const newTurn = currentTurn + 1
    if (newTurn > 24) {
      set({ currentTurn: 1, currentDay: currentDay + 1 })
      setTimeout(() => get().triggerNPCDialogue(), 500)
    } else {
      set({ currentTurn: newTurn })
      if (newTurn % 6 === 0) {
        setTimeout(() => get().triggerNPCDialogue(), 500)
      }
    }
    get().addActivity('Turn advanced', 'system')
  },

  setDay: (day) => {
    set({ currentDay: day, currentTurn: 1 })
    setTimeout(() => get().triggerNPCDialogue(), 500)
    get().addActivity(`Day changed to ${day}`, 'system')
  },

  playerAction: async (actionType, npcId, text = '') => {
    const { npcs, currentScenario, dialogueHistory, addActivity, updateMemory, updateBelief, updateTrust, propagateEvent } = get()
    const npc = npcs.find(n => n.id === npcId)
    
    addActivity(`Player ${actionType} with ${npc?.name || 'unknown'}`, 'player')
    set({ thinkingNPC: npcId })

    const actionDescriptions = {
      Talk: 'You engage in conversation with',
      Inspect: 'You carefully examine',
      Question: 'You question',
      Accuse: 'You accuse',
      'Give Evidence': 'You present evidence to',
      Continue: 'You continue talking with',
    }

    const playerMessage = text || `${actionDescriptions[actionType] || 'You interact with'} ${npc?.name}.`

    const context = {
      recentEvents: [],
      dialogueHistory: dialogueHistory.slice(-5).map(d => ({ speaker: d.speaker, text: d.text })),
    }

    const aiResult = await api.generateResponse(npcId, playerMessage, context)

    const newDialogue = {
      id: Date.now(),
      speaker: npc?.name || 'NPC',
      text: aiResult.response,
      timestamp: new Date().toISOString(),
      playerAction: actionType,
      playerInput: text,
    }

    set(state => ({ dialogueHistory: [...state.dialogueHistory, newDialogue] }))

    updateBelief(npcId, aiResult.beliefChange)
    updateTrust(npcId, 'Player', aiResult.trustChange)

    updateMemory({
      id: `mem-${Date.now()}`,
      type: 'event',
      title: `${actionType} with ${npc?.name}`,
      description: playerMessage,
      timestamp: new Date().toISOString(),
      source: 'Player',
      confidence: 1.0,
      relatedNPCs: [npcId],
    })

    propagateEvent({
      id: `event-${Date.now()}`,
      type: 'interaction',
      description: `${actionType} with ${npc?.name}`,
      timestamp: new Date().toISOString(),
      participants: ['Player', npcId],
    })

    set({ thinkingNPC: null })
    get().advanceTurn()
  },

  updateMemory: (memoryNode) => {
    set(state => ({ 
      memoryNodes: [...state.memoryNodes, memoryNode],
      pendingMemoryUpdates: [...state.pendingMemoryUpdates, memoryNode]
    }))
    get().addActivity(`Memory updated: ${memoryNode.title}`, 'memory')
  },

  updateBelief: (npcId, change) => {
    set(state => ({
      npcs: state.npcs.map(npc => {
        if (npc.id === npcId && npc.beliefs.length > 0) {
          return {
            ...npc,
            beliefs: npc.beliefs.map(b => ({
              ...b,
              confidence: Math.max(0, Math.min(1, b.confidence + change))
            }))
          }
        }
        return npc
      })
    }))
    get().addActivity(`Belief updated for ${npcId}`, 'belief')
  },

  updateTrust: (sourceId, targetId, change) => {
    set(state => ({
      npcs: state.npcs.map(npc => {
        if (npc.id === sourceId) {
          return {
            ...npc,
            trustNetwork: npc.trustNetwork.map(t => {
              if (t.target === targetId) {
                return { ...t, trust: Math.max(0, Math.min(1, t.trust + change)) }
              }
              return t
            })
          }
        }
        return npc
      })
    }))
    get().addActivity(`Trust updated: ${sourceId} -> ${targetId}`, 'trust')
  },

  propagateEvent: (event) => {
    set(state => ({ 
      events: [...state.events, event],
      propagationQueue: [...state.propagationQueue, event]
    }))
    
    setTimeout(() => {
      set(state => ({
        propagationQueue: state.propagationQueue.filter(e => e.id !== event.id),
        currentConsensus: Math.random() * 0.3 + 0.6
      }))
    }, 2000)
  },

  triggerNPCDialogue: async () => {
    const { npcs, dialogueHistory, addActivity, updateBelief, updateTrust, updateMemory, propagateEvent } = get()
    
    if (npcs.length < 2) return

    const shuffled = [...npcs].sort(() => Math.random() - 0.5)
    const npc1 = shuffled[0]
    const npc2 = shuffled[1]

    addActivity(`${npc1.name} and ${npc2.name} are talking...`, 'system')
    set({ thinkingNPC: npc1.id })

    const context = {
      recentEvents: [],
      dialogueHistory: dialogueHistory.slice(-5).map(d => ({ speaker: d.speaker, text: d.text })),
    }

    const result = await api.generateNPCDialogue(npc1.id, npc2.id, context)

    result.dialogue.forEach((line, index) => {
      const npc = npcs.find(n => n.name === line.speaker)
      const newDialogue = {
        id: Date.now() + index,
        speaker: line.speaker,
        text: line.text,
        timestamp: new Date().toISOString(),
        type: 'npc-dialogue',
        participants: [npc1.id, npc2.id],
      }
      set(state => ({ dialogueHistory: [...state.dialogueHistory, newDialogue] }))
    })

    Object.entries(result.beliefChanges || {}).forEach(([npcId, change]) => {
      updateBelief(npcId, change)
    })

    Object.entries(result.trustChanges || {}).forEach(([pair, change]) => {
      const [sourceId, targetId] = pair.split('->')
      if (sourceId && targetId) {
        updateTrust(sourceId, targetId, change)
      }
    })

    updateMemory({
      id: `mem-${Date.now()}`,
      type: 'event',
      title: `Conversation between ${npc1.name} and ${npc2.name}`,
      description: `NPCs discussed recent events`,
      timestamp: new Date().toISOString(),
      source: 'NPC Interaction',
      confidence: 0.8,
      relatedNPCs: [npc1.id, npc2.id],
    })

    propagateEvent({
      id: `event-${Date.now()}`,
      type: 'npc-interaction',
      description: `${npc1.name} and ${npc2.name} had a conversation`,
      timestamp: new Date().toISOString(),
      participants: [npc1.id, npc2.id],
    })

    set({ thinkingNPC: null })
    addActivity(`NPC dialogue completed: ${npc1.name} ↔ ${npc2.name}`, 'system')
  },

  addActivity: (message, type = 'system') => {
    const now = new Date()
    const time = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`
    set(state => ({
      activityFeed: [{ time, message, type }, ...state.activityFeed].slice(0, 20)
    }))
  },

  setEvaluationData: (data) => set({ evaluationData: { ...get().evaluationData, ...data } }),

  resetSimulation: () => {
    const { scenarios } = get()
    set({
      ...initialState,
      scenarios,
      currentScenario: scenarios[0],
    })
  },
}))
