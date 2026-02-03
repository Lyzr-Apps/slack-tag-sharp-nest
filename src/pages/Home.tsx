import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Checkbox } from '@/components/ui/checkbox'
import { RefreshCw, Settings, Loader2, CheckCircle2, Clock, Hash, User, ExternalLink, Bell, BellOff } from 'lucide-react'
import { callAIAgent } from '@/utils/aiAgent'
import type { NormalizedAgentResponse } from '@/utils/aiAgent'

// TypeScript interfaces based on ACTUAL test response data
interface TaskSource {
  message_id: string
  sender: string
  channel: string
  timestamp: string
  permalink: string | null
}

interface Task {
  task_id: string
  title: string
  description: string
  category: 'Action Required' | 'FYI'
  priority: 'High' | 'Medium' | 'Low'
  source: TaskSource
  action_items: string[]
  deadline: string | null
  completed?: boolean
}

interface TaskGeneratorResult {
  tasks: Task[]
  summary: {
    total_tasks: number
    action_required_count: number
    fyi_count: number
    high_priority_count: number
  }
}

// Agent IDs from workflow.json
const SLACK_MONITOR_AGENT_ID = '6981b3f532554bdca2ee391a'
const TASK_GENERATOR_AGENT_ID = '6981b40d32554bdca2ee391b'

// Helper function to format timestamp
function formatTimestamp(timestamp: string): string {
  try {
    const date = new Date(timestamp)
    const now = new Date()
    const diffHours = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60))

    if (diffHours < 1) {
      const diffMins = Math.floor((now.getTime() - date.getTime()) / (1000 * 60))
      return `${diffMins}m ago`
    } else if (diffHours < 24) {
      return `${diffHours}h ago`
    } else {
      return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
    }
  } catch {
    return timestamp
  }
}

// Helper function to get priority color
function getPriorityColor(priority: string): string {
  switch (priority) {
    case 'High':
      return 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300'
    case 'Medium':
      return 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-300'
    case 'Low':
      return 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300'
    default:
      return 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300'
  }
}

// Helper function to get category badge styling
function getCategoryBadge(category: string) {
  if (category === 'Action Required') {
    return 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300'
  }
  return 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300'
}

// Task Card Component
function TaskCard({ task, onToggleComplete }: { task: Task; onToggleComplete: (taskId: string) => void }) {
  const [expanded, setExpanded] = useState(false)

  return (
    <Card className={`mb-3 transition-all ${task.completed ? 'opacity-60' : ''}`}>
      <CardContent className="p-4">
        <div className="flex items-start gap-3">
          <Checkbox
            checked={task.completed}
            onCheckedChange={() => onToggleComplete(task.task_id)}
            className="mt-1"
          />
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2 mb-2">
              <h3
                className={`font-semibold text-base cursor-pointer ${task.completed ? 'line-through text-gray-500' : 'text-gray-900 dark:text-gray-100'}`}
                onClick={() => setExpanded(!expanded)}
              >
                {task.title}
              </h3>
              <div className="flex gap-2 flex-shrink-0">
                <Badge className={getCategoryBadge(task.category)}>
                  {task.category}
                </Badge>
                <Badge className={getPriorityColor(task.priority)}>
                  {task.priority}
                </Badge>
              </div>
            </div>

            <p className="text-sm text-gray-600 dark:text-gray-400 mb-2">
              {task.description}
            </p>

            <div className="flex flex-wrap items-center gap-4 text-xs text-gray-500 dark:text-gray-400">
              <div className="flex items-center gap-1">
                <User className="w-3 h-3" />
                <span>{task.source.sender}</span>
              </div>
              <div className="flex items-center gap-1">
                <Hash className="w-3 h-3" />
                <span>{task.source.channel}</span>
              </div>
              <div className="flex items-center gap-1">
                <Clock className="w-3 h-3" />
                <span>{formatTimestamp(task.source.timestamp)}</span>
              </div>
              {task.source.permalink && (
                <a
                  href={task.source.permalink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 text-blue-600 hover:text-blue-800 dark:text-blue-400"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>View in Slack</span>
                </a>
              )}
            </div>

            {expanded && task.action_items.length > 0 && (
              <div className="mt-3 pt-3 border-t border-gray-200 dark:border-gray-700">
                <p className="text-xs font-semibold text-gray-700 dark:text-gray-300 mb-2">Action Items:</p>
                <ul className="list-disc list-inside space-y-1">
                  {task.action_items.map((item, idx) => (
                    <li key={idx} className="text-sm text-gray-600 dark:text-gray-400">{item}</li>
                  ))}
                </ul>
              </div>
            )}

            {expanded && task.deadline && (
              <div className="mt-2 text-xs text-orange-600 dark:text-orange-400 font-medium">
                Deadline: {new Date(task.deadline).toLocaleString('en-US', {
                  month: 'short',
                  day: 'numeric',
                  hour: 'numeric',
                  minute: '2-digit'
                })}
              </div>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

// Empty State Component
function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <CheckCircle2 className="w-16 h-16 text-green-400 mb-4" />
      <h3 className="text-xl font-semibold text-gray-700 dark:text-gray-300 mb-2">
        No new mentions - enjoy your morning!
      </h3>
      <p className="text-gray-500 dark:text-gray-400 max-w-md">
        You're all caught up. Click "Refresh Tasks" to check for new Slack mentions.
      </p>
    </div>
  )
}

// Settings Panel Component
function SettingsPanel() {
  const [notificationsEnabled, setNotificationsEnabled] = useState(false)
  const [morningStartTime, setMorningStartTime] = useState('06:00')
  const [morningEndTime, setMorningEndTime] = useState('09:00')

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-4">
          Slack Connection
        </h3>
        <div className="flex items-center gap-3 p-3 bg-green-50 dark:bg-green-900/20 rounded-lg border border-green-200 dark:border-green-800">
          <CheckCircle2 className="w-5 h-5 text-green-600 dark:text-green-400" />
          <div>
            <p className="font-medium text-green-900 dark:text-green-100">Connected</p>
            <p className="text-sm text-green-700 dark:text-green-300">Your Workspace</p>
          </div>
        </div>
      </div>

      <Separator />

      <div>
        <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-4">
          Morning Schedule
        </h3>
        <div className="space-y-4">
          <div>
            <Label htmlFor="start-time" className="text-sm font-medium">
              Start Time
            </Label>
            <Select value={morningStartTime} onValueChange={setMorningStartTime}>
              <SelectTrigger id="start-time" className="mt-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="05:00">5:00 AM</SelectItem>
                <SelectItem value="06:00">6:00 AM</SelectItem>
                <SelectItem value="07:00">7:00 AM</SelectItem>
                <SelectItem value="08:00">8:00 AM</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="end-time" className="text-sm font-medium">
              End Time
            </Label>
            <Select value={morningEndTime} onValueChange={setMorningEndTime}>
              <SelectTrigger id="end-time" className="mt-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="08:00">8:00 AM</SelectItem>
                <SelectItem value="09:00">9:00 AM</SelectItem>
                <SelectItem value="10:00">10:00 AM</SelectItem>
                <SelectItem value="11:00">11:00 AM</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      <Separator />

      <div>
        <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-4">
          Notifications
        </h3>
        <div className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-800 rounded-lg">
          <div className="flex items-center gap-3">
            {notificationsEnabled ? (
              <Bell className="w-5 h-5 text-gray-700 dark:text-gray-300" />
            ) : (
              <BellOff className="w-5 h-5 text-gray-500" />
            )}
            <div>
              <p className="font-medium text-gray-900 dark:text-gray-100">
                Browser Notifications
              </p>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                Get notified when new task list is ready
              </p>
            </div>
          </div>
          <Switch
            checked={notificationsEnabled}
            onCheckedChange={setNotificationsEnabled}
          />
        </div>
      </div>
    </div>
  )
}

// Main Home Component
export default function Home() {
  const [tasks, setTasks] = useState<Task[]>([])
  const [summary, setSummary] = useState<TaskGeneratorResult['summary'] | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [activeFilter, setActiveFilter] = useState<'all' | 'action' | 'fyi'>('all')
  const [debugInfo, setDebugInfo] = useState<string | null>(null)

  // Toggle task completion
  const handleToggleComplete = (taskId: string) => {
    setTasks(prev => prev.map(task =>
      task.task_id === taskId
        ? { ...task, completed: !task.completed }
        : task
    ))
  }

  // Load sample tasks for testing
  const handleLoadSampleTasks = async () => {
    setLoading(true)
    setError(null)
    setDebugInfo(null)

    try {
      // Sample Slack mentions for testing
      const sampleMentions = [
        {
          message: 'Can you review the Q4 budget proposal by end of day? We need your approval before presenting to the board.',
          sender: 'Sarah Chen',
          channel: 'finance-team',
          timestamp: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
          message_id: 'msg_001',
          permalink: 'https://slack.com/archives/C123/p1234567890'
        },
        {
          message: 'FYI - I updated the project timeline in the shared drive. No action needed, just keeping you in the loop.',
          sender: 'Mike Ross',
          channel: 'project-alpha',
          timestamp: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
          message_id: 'msg_002',
          permalink: 'https://slack.com/archives/C124/p1234567891'
        },
        {
          message: 'Please approve the new hire requisition for the engineering team. HR needs this by tomorrow.',
          sender: 'HR Team',
          channel: 'approvals',
          timestamp: new Date(Date.now() - 1 * 60 * 60 * 1000).toISOString(),
          message_id: 'msg_003',
          permalink: 'https://slack.com/archives/C125/p1234567892'
        },
        {
          message: 'Heads up - the client demo is rescheduled to Friday at 2pm. Calendar invite sent.',
          sender: 'James Wilson',
          channel: 'sales-ops',
          timestamp: new Date(Date.now() - 4 * 60 * 60 * 1000).toISOString(),
          message_id: 'msg_004',
          permalink: 'https://slack.com/archives/C126/p1234567893'
        },
        {
          message: 'Can you take a look at the API endpoint issue reported by customer XYZ? They are blocked on deployment.',
          sender: 'Support Team',
          channel: 'urgent-issues',
          timestamp: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
          message_id: 'msg_005',
          permalink: 'https://slack.com/archives/C127/p1234567894'
        }
      ]

      const taskMessage = `Analyze these Slack mentions and generate a prioritized task list with task_id, title, description, category (Action Required or FYI), priority (High/Medium/Low), source details, action_items array, and deadline if applicable. Here are the mentions: ${JSON.stringify(sampleMentions)}`

      const taskResult = await callAIAgent(
        taskMessage,
        TASK_GENERATOR_AGENT_ID
      )

      if (!taskResult.success || taskResult.response.status === 'error') {
        throw new Error(taskResult.error || taskResult.response.message || 'Failed to generate tasks')
      }

      const taskData = taskResult.response.result as TaskGeneratorResult

      setTasks(taskData.tasks || [])
      setSummary(taskData.summary || {
        total_tasks: taskData.tasks?.length || 0,
        action_required_count: taskData.tasks?.filter(t => t.category === 'Action Required').length || 0,
        fyi_count: taskData.tasks?.filter(t => t.category === 'FYI').length || 0,
        high_priority_count: taskData.tasks?.filter(t => t.priority === 'High').length || 0
      })

    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred while loading sample tasks')
      console.error('Error loading sample tasks:', err)
    } finally {
      setLoading(false)
    }
  }

  // Refresh tasks - calls both agents in sequence
  const handleRefreshTasks = async () => {
    setLoading(true)
    setError(null)
    setDebugInfo(null)

    try {
      // Step 1: Call Slack Monitor Agent to fetch mentions
      const slackResult = await callAIAgent(
        'Fetch all my Slack mentions from the past 24 hours including message content, sender, channel, and timestamp',
        SLACK_MONITOR_AGENT_ID
      )

      console.log('Slack Monitor Response:', slackResult)

      if (!slackResult.success || slackResult.response.status === 'error') {
        throw new Error(slackResult.error || slackResult.response.message || 'Failed to fetch Slack mentions')
      }

      const slackData = slackResult.response.result
      const mentions = slackData?.mentions || []

      // Set debug info
      setDebugInfo(`Found ${mentions.length} mentions from Slack`)

      // If no mentions found, show empty state
      if (!mentions || mentions.length === 0) {
        setTasks([])
        setSummary({
          total_tasks: 0,
          action_required_count: 0,
          fyi_count: 0,
          high_priority_count: 0
        })
        setLoading(false)
        return
      }

      // Step 2: Pass Slack mentions to Task Generator Agent
      const taskMessage = `Analyze these Slack mentions and generate a prioritized task list with task_id, title, description, category (Action Required or FYI), priority (High/Medium/Low), source details, action_items array, and deadline if applicable. Here are the mentions: ${JSON.stringify(mentions)}`

      const taskResult = await callAIAgent(
        taskMessage,
        TASK_GENERATOR_AGENT_ID
      )

      console.log('Task Generator Response:', taskResult)

      if (!taskResult.success || taskResult.response.status === 'error') {
        throw new Error(taskResult.error || taskResult.response.message || 'Failed to generate tasks')
      }

      const taskData = taskResult.response.result as TaskGeneratorResult

      // Update state with tasks
      setTasks(taskData.tasks || [])
      setSummary(taskData.summary || {
        total_tasks: taskData.tasks?.length || 0,
        action_required_count: taskData.tasks?.filter(t => t.category === 'Action Required').length || 0,
        fyi_count: taskData.tasks?.filter(t => t.category === 'FYI').length || 0,
        high_priority_count: taskData.tasks?.filter(t => t.priority === 'High').length || 0
      })

    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred while fetching tasks')
      console.error('Error fetching tasks:', err)
    } finally {
      setLoading(false)
    }
  }

  // Filter tasks based on active tab
  const filteredTasks = tasks.filter(task => {
    if (activeFilter === 'action') return task.category === 'Action Required'
    if (activeFilter === 'fyi') return task.category === 'FYI'
    return true
  })

  // Get current date
  const currentDate = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  })

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-purple-50 dark:from-gray-900 dark:via-gray-900 dark:to-purple-900/20">
      <div className="max-w-5xl mx-auto p-6">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-2">
            <div>
              <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100">
                Morning Tasks
              </h1>
              <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                {currentDate}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Button
                onClick={handleRefreshTasks}
                disabled={loading}
                variant="default"
                className="bg-blue-600 hover:bg-blue-700 text-white"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Loading...
                  </>
                ) : (
                  <>
                    <RefreshCw className="w-4 h-4 mr-2" />
                    Refresh Tasks
                  </>
                )}
              </Button>
              <Button
                onClick={handleLoadSampleTasks}
                disabled={loading}
                variant="outline"
                className="border-purple-300 text-purple-700 hover:bg-purple-50 dark:border-purple-700 dark:text-purple-300 dark:hover:bg-purple-900/20"
              >
                Load Sample Data
              </Button>
              <Sheet>
                <SheetTrigger asChild>
                  <Button variant="outline" size="icon">
                    <Settings className="w-4 h-4" />
                  </Button>
                </SheetTrigger>
                <SheetContent className="w-[400px]">
                  <SheetHeader>
                    <SheetTitle>Settings</SheetTitle>
                  </SheetHeader>
                  <div className="mt-6">
                    <SettingsPanel />
                  </div>
                </SheetContent>
              </Sheet>
            </div>
          </div>

          {/* Summary Stats */}
          {summary && (
            <div className="grid grid-cols-4 gap-4 mt-6">
              <Card>
                <CardContent className="p-4">
                  <p className="text-sm text-gray-600 dark:text-gray-400">Total Tasks</p>
                  <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">
                    {summary.total_tasks}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <p className="text-sm text-gray-600 dark:text-gray-400">Action Required</p>
                  <p className="text-2xl font-bold text-purple-600 dark:text-purple-400">
                    {summary.action_required_count}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <p className="text-sm text-gray-600 dark:text-gray-400">FYI Only</p>
                  <p className="text-2xl font-bold text-gray-600 dark:text-gray-400">
                    {summary.fyi_count}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <p className="text-sm text-gray-600 dark:text-gray-400">High Priority</p>
                  <p className="text-2xl font-bold text-red-600 dark:text-red-400">
                    {summary.high_priority_count}
                  </p>
                </CardContent>
              </Card>
            </div>
          )}
        </div>

        {/* Debug Info */}
        {debugInfo && (
          <Card className="mb-6 border-blue-200 bg-blue-50 dark:bg-blue-900/20 dark:border-blue-800">
            <CardContent className="p-4">
              <p className="text-blue-700 dark:text-blue-300 text-sm">{debugInfo}</p>
            </CardContent>
          </Card>
        )}

        {/* Error State */}
        {error && (
          <Card className="mb-6 border-red-200 bg-red-50 dark:bg-red-900/20 dark:border-red-800">
            <CardContent className="p-4">
              <p className="text-red-700 dark:text-red-300">{error}</p>
            </CardContent>
          </Card>
        )}

        {/* Filter Tabs */}
        <Tabs value={activeFilter} onValueChange={(val) => setActiveFilter(val as typeof activeFilter)}>
          <TabsList className="mb-6 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700">
            <TabsTrigger value="all" className="data-[state=active]:bg-blue-100 dark:data-[state=active]:bg-blue-900/40">
              All ({tasks.length})
            </TabsTrigger>
            <TabsTrigger value="action" className="data-[state=active]:bg-purple-100 dark:data-[state=active]:bg-purple-900/40">
              Action Required ({tasks.filter(t => t.category === 'Action Required').length})
            </TabsTrigger>
            <TabsTrigger value="fyi" className="data-[state=active]:bg-gray-100 dark:data-[state=active]:bg-gray-700">
              FYI Only ({tasks.filter(t => t.category === 'FYI').length})
            </TabsTrigger>
          </TabsList>

          {/* Task Lists */}
          <TabsContent value={activeFilter}>
            <ScrollArea className="h-[calc(100vh-400px)]">
              {loading ? (
                <div className="flex items-center justify-center py-16">
                  <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
                </div>
              ) : filteredTasks.length === 0 ? (
                <EmptyState />
              ) : (
                <div className="space-y-3">
                  {filteredTasks.map((task) => (
                    <TaskCard
                      key={task.task_id}
                      task={task}
                      onToggleComplete={handleToggleComplete}
                    />
                  ))}
                </div>
              )}
            </ScrollArea>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}
