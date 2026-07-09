import npcData from '../mock/npc.json'
import scenarioData from '../mock/scenario.json'
import dialogueData from '../mock/dialogue.json'
import memoryData from '../mock/memory.json'

const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms))

const QWEN_API_KEY = 'sk-a3ea9ff14c2b4939bafa26f0792310a3'
const QWEN_API_URL = 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions'

export const api = {
  getNPCs: async () => {
    await delay(200)
    return npcData.agents
  },

  getNPCById: async (id) => {
    await delay(100)
    return npcData.agents.find(n => n.id === id)
  },

  getScenarios: async () => {
    await delay(200)
    return scenarioData.scenarios
  },

  getScenarioById: async (id) => {
    await delay(100)
    return scenarioData.scenarios.find(s => s.id === id)
  },

  getDialogues: async () => {
    await delay(200)
    return dialogueData.conversations
  },

  getDialogueByNPC: async (npcName) => {
    await delay(100)
    return dialogueData.conversations.find(c => c.npc === npcName)
  },

  getMemoryGraph: async () => {
    await delay(200)
    return memoryData
  },

  getMemoryNodes: async () => {
    await delay(150)
    return memoryData.nodes
  },

  getReplays: async () => {
    await delay(200)
    return dialogueData.replays
  },

  generateResponse: async (npcId, playerInput, context) => {
    const npcs = npcData.agents
    const npc = npcs.find(n => n.id === npcId)
    
    if (!npc) {
      return {
        response: 'NPC not found.',
        memoryUpdate: `Player said: "${playerInput}"`,
        beliefChange: 0,
        trustChange: 0,
        prompt: 'NPC not found',
        context,
      }
    }

    const scenario = scenarioData.scenarios[0]
    const scenarioContext = scenario ? {
      name: scenario.name,
      location: scenario.location,
      description: scenario.description,
      timeline: scenario.timeline?.slice(0, 3) || [],
    } : {}

    const prompt = `
You are ${npc.name}, a ${npc.role} in the fictional world of ${scenarioContext.location || 'Greyford'}.

Character Profile:
- Name: ${npc.name}
- Role: ${npc.role}
- Personality: ${npc.personality}
- Current Goal: ${npc.currentGoal || 'Unknown'}
- Hidden Motivation: ${npc.hiddenMotivation || 'None'}
- Background: ${npc.background || 'No background information'}

Beliefs:
${npc.beliefs?.map(b => `- ${b.topic}: ${b.description} (confidence: ${Math.round(b.confidence * 100)}%)`).join('\n') || 'No specific beliefs'}

Trust Network:
${npc.trustNetwork?.map(t => `- ${t.target}: ${Math.round(t.trust * 100)}%`).join('\n') || 'No trust relationships'}

Current Scenario:
${scenarioContext.description || 'No scenario context'}

Recent Events:
${context?.recentEvents?.slice(-3).map((e, i) => `${i+1}. ${e}`).join('\n') || 'No recent events'}

Dialogue History:
${context?.dialogueHistory?.slice(-5).map((d, i) => `${i+1}. ${d.speaker}: ${d.text}`).join('\n') || 'No dialogue history'}

Player says: "${playerInput || '[Player performs an action]'}"

Your task: Respond as ${npc.name} in character. Keep your response concise (1-3 sentences), natural, and consistent with your personality and beliefs. Your response should advance the narrative.
    `.trim()

    try {
      const response = await fetch(QWEN_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${QWEN_API_KEY}`,
        },
        body: JSON.stringify({
          model: 'qwen-turbo',
          messages: [
            { role: 'system', content: 'You are a character in an interactive narrative game. Respond in character, staying true to your personality and the context provided.' },
            { role: 'user', content: prompt },
          ],
          temperature: 0.7,
          max_tokens: 150,
        }),
      })

      if (!response.ok) {
        throw new Error(`API error: ${response.status}`)
      }

      const data = await response.json()
      const aiResponse = data.choices[0]?.message?.content?.trim() || `${npc.name} looks at you thoughtfully.`

      return {
        response: aiResponse,
        memoryUpdate: `Player said: "${playerInput}"`,
        beliefChange: Math.random() * 0.15 - 0.07,
        trustChange: Math.random() * 0.1 - 0.05,
        prompt,
        context,
      }
    } catch (error) {
      console.error('AI response generation failed:', error)
      return {
        response: `${npc.name} says: "I'm sorry, I didn't catch that. Could you repeat?"`,
        memoryUpdate: `Player said: "${playerInput}"`,
        beliefChange: 0,
        trustChange: 0,
        prompt,
        context,
      }
    }
  },

  generateNPCDialogue: async (npcId1, npcId2, context) => {
    const npcs = npcData.agents
    const npc1 = npcs.find(n => n.id === npcId1)
    const npc2 = npcs.find(n => n.id === npcId2)
    
    if (!npc1 || !npc2) {
      return {
        dialogue: [],
        beliefChanges: {},
        trustChanges: {},
      }
    }

    const scenario = scenarioData.scenarios[0]
    const scenarioContext = scenario ? {
      name: scenario.name,
      location: scenario.location,
      description: scenario.description,
    } : {}

    const prompt = `
You are a narrative AI generating a dialogue between two NPCs in a game world.

NPC 1: ${npc1.name} (${npc1.role})
- Personality: ${npc1.personality}
- Current Goal: ${npc1.currentGoal || 'Unknown'}
- Hidden Motivation: ${npc1.hiddenMotivation || 'None'}

NPC 2: ${npc2.name} (${npc2.role})
- Personality: ${npc2.personality}
- Current Goal: ${npc2.currentGoal || 'Unknown'}
- Hidden Motivation: ${npc2.hiddenMotivation || 'None'}

Current Scenario:
${scenarioContext.description || 'No scenario context'}

Recent Events:
${context?.recentEvents?.slice(-3).map((e, i) => `${i+1}. ${e}`).join('\n') || 'No recent events'}

Dialogue History:
${context?.dialogueHistory?.slice(-5).map((d, i) => `${i+1}. ${d.speaker}: ${d.text}`).join('\n') || 'No dialogue history'}

Generate a short dialogue between ${npc1.name} and ${npc2.name}. Each NPC should speak once or twice. Keep it natural and in character. The dialogue should reflect their relationship and current situation.

Format the output as JSON:
{
  "dialogue": [
    {"speaker": "${npc1.name}", "text": "..."}
  ],
  "beliefChanges": {
    "${npc1.id}": 0.05,
    "${npc2.id}": -0.03
  },
  "trustChanges": {
    "${npc1.id}->${npc2.id}": 0.02,
    "${npc2.id}->${npc1.id}": -0.01
  }
}
    `.trim()

    try {
      const response = await fetch(QWEN_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${QWEN_API_KEY}`,
        },
        body: JSON.stringify({
          model: 'qwen-turbo',
          messages: [
            { role: 'system', content: 'You are a narrative AI for interactive games. Generate engaging dialogue between characters.' },
            { role: 'user', content: prompt },
          ],
          temperature: 0.8,
          max_tokens: 300,
        }),
      })

      if (!response.ok) {
        throw new Error(`API error: ${response.status}`)
      }

      const data = await response.json()
      const aiResponse = data.choices[0]?.message?.content?.trim() || ''
      
      try {
        const jsonMatch = aiResponse.match(/\{[\s\S]*\}/)
        if (jsonMatch) {
          const result = JSON.parse(jsonMatch[0])
          return result
        }
      } catch (e) {
        console.error('Failed to parse NPC dialogue JSON:', e)
      }

      return {
        dialogue: [
          { speaker: npc1.name, text: `${npc1.name} looks at ${npc2.name} thoughtfully.` },
          { speaker: npc2.name, text: `${npc2.name} nods in response.` },
        ],
        beliefChanges: {},
        trustChanges: {},
      }
    } catch (error) {
      console.error('NPC dialogue generation failed:', error)
      return {
        dialogue: [
          { speaker: npc1.name, text: `${npc1.name} says: "Have you heard about the recent events?"` },
          { speaker: npc2.name, text: `${npc2.name} replies: "Yes, it's quite concerning."` },
        ],
        beliefChanges: {},
        trustChanges: {},
      }
    }
  },

  analyzeBackground: async (text) => {
    await delay(1000)
    return {
      origin: 'Greyford Village',
      career: 'Investigator',
      traits: ['Curious', 'Analytical', 'Persistent'],
      keywords: ['knight', 'fake', 'investigation', 'evidence'],
    }
  },

  generateDataset: async (params) => {
    await delay(500)
    return {
      id: `dataset-${Date.now()}`,
      scenario: params.scenario,
      npcCount: params.npcCount,
      conflictType: params.conflictType,
      initialMemory: params.initialMemory,
      playerActions: params.playerActions,
      expectedBeliefs: params.expectedBeliefs,
      generatedAt: new Date().toISOString(),
      data: [],
    }
  },
}

export default api
